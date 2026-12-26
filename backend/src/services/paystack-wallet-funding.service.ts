import { createHmac, timingSafeEqual } from "crypto";
import paystack from "../config/paystack";
import AppError from "../utils/AppError";
import { processWalletFunding } from "./wallet.funding.service";
import FinancialLedger from "../models/financialLedger.model";

type VerifiedFundingResult = {
  result: Awaited<ReturnType<typeof processWalletFunding>>;
  fundingAmount: number;
  paidAmount: number;
  feeKobo: number;
  reference: string;
};

/**
 * Validate a Paystack transaction against Paystack's verification API,
 * then credit only the original wallet funding amount.
 *
 * expectedUserId is supplied by the authenticated callback. Webhooks use
 * the userId embedded in the metadata returned by Paystack.
 */
export const verifyAndProcessPaystackWalletFunding = async (
  reference: string,
  expectedUserId?: string
): Promise<VerifiedFundingResult> => {
  const cleanReference = reference.trim();
  if (!cleanReference) {
    throw new AppError("Payment reference is required", 400);
  }

  const response = await paystack.get(
    `/transaction/verify/${encodeURIComponent(cleanReference)}`
  );
  const payload = response.data;

  if (!payload || payload.status !== true || !payload.data) {
    throw new AppError(
      payload?.message || "Unable to verify payment with Paystack",
      502
    );
  }

  const transaction = payload.data;
  if (transaction.status !== "success") {
    throw new AppError("Payment was not successful", 400);
  }
  if (transaction.reference !== cleanReference) {
    throw new AppError("Payment reference mismatch", 400);
  }
  if (transaction.currency !== "NGN") {
    throw new AppError("Invalid payment currency", 400);
  }

  const metadata = transaction.metadata || {};
  const userId = String(metadata.userId || "");
  if (!userId) {
    throw new AppError("Payment ownership could not be verified", 400);
  }
  if (expectedUserId && userId !== String(expectedUserId)) {
    throw new AppError("Invalid payment ownership", 403);
  }
  if (metadata.service !== "WALLET_FUNDING") {
    throw new AppError("Payment is not a wallet-funding transaction", 400);
  }

  const fundingAmount = Number(metadata.fundingAmount);
  const fundingAmountKobo = Number(metadata.fundingAmountKobo);
  const paidAmountKobo = Number(transaction.amount);

  if (
    !Number.isSafeInteger(fundingAmount) ||
    fundingAmount <= 0 ||
    !Number.isSafeInteger(fundingAmountKobo) ||
    fundingAmountKobo !== fundingAmount * 100
  ) {
    throw new AppError(
      "Original wallet funding amount could not be verified",
      400
    );
  }
  if (
    !Number.isSafeInteger(paidAmountKobo) ||
    paidAmountKobo <= 0
  ) {
    throw new AppError("Invalid payment amount", 400);
  }

  // Paystack may report the customer-paid total separately from the
  // original requested amount when fees are passed to the customer.
  // The actual amount paid must never be less than the wallet
  // funding amount. Paystack can report a larger `amount` when
  // transaction fees are passed to the customer.
  if (paidAmountKobo < fundingAmountKobo) {
    throw new AppError(
      "Amount paid is below the initialized wallet funding amount",
      400
    );
  }

  // Preserve the existing strict verification rule: when Paystack supplies
  // requested_amount, it must match the initialized amount. If it is absent,
  // the verified actual amount must match exactly (not merely exceed it).
  const hasRequestedAmount =
    transaction.requested_amount !== undefined &&
    transaction.requested_amount !== null;
  const requestedAmountKobo = Number(transaction.requested_amount);

  if (
    hasRequestedAmount &&
    (
      !Number.isSafeInteger(requestedAmountKobo) ||
      requestedAmountKobo !== fundingAmountKobo
    )
  ) {
    throw new AppError(
      "Payment requested amount does not match the initialized amount",
      400
    );
  }

  if (!hasRequestedAmount && paidAmountKobo !== fundingAmountKobo) {
    throw new AppError(
      "Verified payment amount does not match the initialized amount",
      400
    );
  }

  // Validate Paystack's fee before any wallet credit is attempted.
  // A malformed fee must never leave a credited wallet with an unrecordable fee.
  const feeWasSupplied =
    transaction.fees !== undefined && transaction.fees !== null;
  const feeKobo = feeWasSupplied ? Number(transaction.fees) : 0;

  if (
    feeWasSupplied &&
    (!Number.isSafeInteger(feeKobo) || feeKobo < 0 || feeKobo > paidAmountKobo)
  ) {
    throw new AppError("Paystack returned an invalid processing fee", 502);
  }

  const result = await processWalletFunding({
    userId,
    amount: fundingAmount,
    gateway: "PAYSTACK",
    gatewayReference: cleanReference,
    metadata: {
      paystackData: transaction,
      requestedFundingAmount: fundingAmount,
      paystackPaidAmount: paidAmountKobo / 100,
      paystackFees: feeKobo,
    },
  });

  if (feeKobo > 0) {
    const feeReference = `PAYSTACK_FEE:${cleanReference}`;
    try {
      await FinancialLedger.updateOne(
        { reference: feeReference },
        {
          $setOnInsert: {
            type: "EXPENSE",
            category: "PAYSTACK_FEE",
            amount: feeKobo / 100,
            user: userId,
            transaction: result.transaction._id,
            reference: feeReference,
            description: `Paystack processing fee for wallet funding ${cleanReference}`,
            metadata: {
              gateway: "PAYSTACK",
              gatewayReference: cleanReference,
              feeKobo,
              currency: "NGN",
            },
          },
        },
        { upsert: true }
      );
    } catch (error: any) {
      // A concurrent callback/webhook can race on the unique ledger reference.
      if (error?.code !== 11000) throw error;
    }

    // Validate both an existing row and a row created by this request.
    // $setOnInsert alone would otherwise silently accept a conflicting row.
    const existingFee = await FinancialLedger.findOne({
      reference: feeReference,
    });
    if (
      !existingFee ||
      existingFee.category !== "PAYSTACK_FEE" ||
      existingFee.type !== "EXPENSE" ||
      existingFee.metadata?.gateway !== "PAYSTACK" ||
      existingFee.metadata?.gatewayReference !== cleanReference ||
      String(existingFee.user) !== String(userId) ||
      String(existingFee.transaction) !== String(result.transaction._id) ||
      existingFee.amount !== feeKobo / 100
    ) {
      throw new AppError(
        "Paystack fee ledger entry requires reconciliation",
        500
      );
    }
  }

  return {
    result,
    fundingAmount,
    paidAmount: paidAmountKobo / 100,
    feeKobo: feeKobo > 0 ? feeKobo : 0,
    reference: cleanReference,
  };
};

/** Validate Paystack's HMAC-SHA512 signature against the exact raw body. */
export const isValidPaystackWebhookSignature = (
  rawBody: Buffer | undefined,
  signature: string | undefined
): boolean => {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!rawBody || !Buffer.isBuffer(rawBody) || !secret || !signature) {
    return false;
  }
  if (!/^[a-f0-9]{128}$/i.test(signature)) {
    return false;
  }

  const expected = createHmac("sha512", secret)
    .update(rawBody)
    .digest();
  const supplied = Buffer.from(signature, "hex");

  return supplied.length === expected.length &&
    timingSafeEqual(supplied, expected);
};
