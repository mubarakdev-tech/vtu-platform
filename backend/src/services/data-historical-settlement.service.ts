import mongoose from "mongoose";
import { validateDataRefundRecords } from "./data-refund-verification";
import Transaction from "../models/transaction.model";
import Wallet from "../models/wallet.model";
import FinancialLedger from "../models/financialLedger.model";
import { createTransaction } from "./transaction.service";
import { createFinancialLedgerEntry } from "./financial-ledger.service";

type ConfirmedOutcome = "SUCCESS" | "FAILED";

interface SettleHistoricalDataPurchaseParams {
  originalTransaction: any;
  userId: string;
  outcome: ConfirmedOutcome;
  providerResponse: any;
}

const validateHistoricalSettlementLedger = (
  entry: any,
  expected: {
    type: string;
    category: string;
    amount: number;
    userId: string;
    transactionId: unknown;
    reference: string;
    provider: string;
    service: string;
    isTest: boolean;
    customerAmount?: number;
    providerCost?: number;
    grossProfit?: number;
    originalTransactionReference?: string;
  }
) => {
  const entryUserId = String(entry?.user?._id || entry?.user || "");
  const entryTransactionId = String(
    entry?.transaction?._id || entry?.transaction || ""
  );

  const matches =
    Boolean(entry) &&
    String(entry.type || "").toUpperCase() === expected.type &&
    String(entry.category || "").toUpperCase() === expected.category &&
    Number(entry.amount) === expected.amount &&
    entryUserId === String(expected.userId) &&
    entryTransactionId === String(expected.transactionId) &&
    String(entry.reference || "") === expected.reference &&
    String(entry.provider || "").toLowerCase() ===
      expected.provider.toLowerCase() &&
    String(entry.service || "").toUpperCase() === expected.service &&
    entry.metadata?.isTest === expected.isTest &&
    (expected.customerAmount === undefined ||
      Number(entry.customerAmount) === expected.customerAmount) &&
    (expected.providerCost === undefined ||
      Number(entry.providerCost) === expected.providerCost) &&
    (expected.grossProfit === undefined ||
      Number(entry.grossProfit) === expected.grossProfit) &&
    (expected.originalTransactionReference === undefined ||
      String(entry.metadata?.originalTransaction || "") ===
        expected.originalTransactionReference);

  if (!matches) {
    throw new Error(
      `Historical settlement ledger validation failed for ${expected.reference}.`
    );
  }
};
export const settleHistoricalDataPurchase = async ({
  originalTransaction,
  userId,
  outcome,
  providerResponse,
}: SettleHistoricalDataPurchaseParams) => {
  const metadata = originalTransaction.metadata || {};
  const customerAmount = Number(originalTransaction.amount);

  if (!Number.isFinite(customerAmount) || customerAmount <= 0) {
    throw new Error("Original data purchase amount is invalid.");
  }

  const providerName = String(metadata.provider || "").toLowerCase();
  const network = String(metadata.network || "DATA").toLowerCase();
  const phone = String(metadata.phone || "");
  const plan = String(metadata.plan || "");
  const planName = String(metadata.planName || "");
  const providerPlanCode = metadata.providerPlanCode;
  const providerReference =
    providerResponse?.providerReference ||
    providerResponse?.data?.content?.transactions?.transactionId ||
    metadata.providerReference ||
    null;
  const providerTransactionId =
    providerResponse?.data?.content?.transactions?.transactionId ||
    metadata.providerTransactionId ||
    null;
  const providerRequestId =
    metadata.providerRequestId ||
    providerResponse?.request_id ||
    metadata.providerTransactionId ||
    providerResponse?.providerTransactionId ||
    null;
  const rawProviderCost = metadata.providerCost;
  const providerCost =
    rawProviderCost === null ||
    rawProviderCost === undefined ||
    (typeof rawProviderCost === "string" &&
      rawProviderCost.trim() === "")
      ? NaN
      : Number(rawProviderCost);
  if (typeof metadata.isTest !== "boolean") {
    throw new Error(
      "Historical data transaction has no reliable test/production classification. Automatic settlement stopped for reconciliation."
    );
  }

  const isTestTransaction = metadata.isTest;
  const batchReference = metadata.batchReference;

  const originalStatus = String(originalTransaction.status || "").toUpperCase();
  const originalType = String(originalTransaction.type || "").toUpperCase();
  const originalCategory = String(originalTransaction.category || "").toUpperCase();
  const originalUserId = String(
    originalTransaction.user?._id || originalTransaction.user || ""
  );

  if (!["vtpass", "vtuagent", "bigisub"].includes(providerName)) {
    throw new Error(
      "This provider is not approved for automatic historical data settlement."
    );
  }

  if (
    originalStatus !== "PENDING" ||
    originalType !== "DEBIT" ||
    originalCategory !== "DATA" ||
    originalUserId !== String(userId)
  ) {
    throw new Error(
      "Original transaction validation failed. Automatic settlement stopped."
    );
  }

  if (!plan || !network || !phone) {
    throw new Error(
      "Original data purchase metadata is incomplete. Automatic settlement stopped."
    );
  }

  if (outcome === "SUCCESS" &&
      (!Number.isFinite(providerCost) || providerCost < 0)) {
    throw new Error(
      "Original provider cost is missing or invalid. Automatic success settlement stopped."
    );
  }

  const providerMetadata = {
    provider: providerName,
    providerStatus: providerResponse?.providerStatus || outcome,
    providerRequestId,
    providerReference,
    providerTransactionId,
    providerResponse,
    providerError: null,
    providerMessage:
      providerResponse?.message ||
      `Provider confirmed data purchase ${outcome.toLowerCase()}.`,
    outcome,
    checkedAt: new Date(),
  };

  const session = await mongoose.startSession();

  let finalStatus: string = "PENDING";
  let finalTransaction: any = originalTransaction;
  let finalWalletBalance = Number(originalTransaction.balanceAfter || 0);

  try {
    await session.withTransaction(async () => {
      finalStatus = "PENDING";
      finalTransaction = originalTransaction;
      finalWalletBalance = Number(originalTransaction.balanceAfter || 0);

      const currentTransaction = await Transaction.findOne({
        _id: originalTransaction._id,
        user: userId,
        category: "DATA",
        type: "DEBIT",
        status: "PENDING",
      }).session(session);

      if (!currentTransaction) {
        const latest = await Transaction.findById(
          originalTransaction._id
        ).session(session);

        if (latest) {
          finalTransaction = latest;
          finalStatus = latest.status;
        }

        const wallet = await Wallet.findOne({ user: userId })
          .select("balance")
          .session(session);

        if (wallet) {
          finalWalletBalance = Number(wallet.balance);
        }

        return;
      }

      const existingMetadata =
        currentTransaction.metadata &&
        typeof currentTransaction.metadata === "object"
          ? currentTransaction.metadata
          : {};

      if (outcome === "SUCCESS") {
        const refundReference =
          `DATA-REFUND-${currentTransaction._id}`;

        const existingRefundTransaction = await Transaction.findOne({
          idempotencyKey: refundReference,
        }).session(session);

        const existingRefundLedger = await FinancialLedger.findOne({
          reference: refundReference,
        }).session(session);

        if (
          existingRefundTransaction ||
          existingRefundLedger ||
          existingMetadata.refundProcessed === true
        ) {
          throw new Error(
            "Existing refund detected for this data purchase. Automatic success settlement stopped for reconciliation."
          );
        }
        currentTransaction.status = "SUCCESS";
        currentTransaction.metadata = {
          ...existingMetadata,
          ...providerMetadata,
          isTest: isTestTransaction,
          purchaseStatus: "SUCCESS",
          refundProcessed: false,
        };

        await currentTransaction.save({ session });

        const saleLedgerEntry = await createFinancialLedgerEntry({
          type: "REVENUE",
          category: "DATA_SALE",
          amount: customerAmount,
          customerAmount,
          providerCost,
          grossProfit: customerAmount - providerCost,
          provider: providerName,
          service: "DATA",
          user: userId,
          transaction: currentTransaction._id,
          reference: `DATA-SALE-${currentTransaction._id}`,
          description: `${network.toUpperCase()} Data Sale`,
          metadata: {
            network,
            phone,
            dataPlan: plan,
            providerPlanCode,
            providerReference,
            providerTransactionId,
            providerCostKnown: true,
            isTest: isTestTransaction,
            batchReference,
          },
          session,
        });

        validateHistoricalSettlementLedger(saleLedgerEntry, {
          type: "REVENUE",
          category: "DATA_SALE",
          amount: customerAmount,
          customerAmount,
          providerCost,
          grossProfit: customerAmount - providerCost,
          userId: String(userId),
          transactionId: currentTransaction._id,
          reference: `DATA-SALE-${currentTransaction._id}`,
          provider: providerName,
          service: "DATA",
          isTest: isTestTransaction,
        });

        finalStatus = "SUCCESS";
        finalTransaction = currentTransaction;
      }

      if (outcome === "FAILED") {
        const refundReference =
          `DATA-REFUND-${currentTransaction._id}`;

        const refundTransaction = await Transaction.findOne({
          idempotencyKey: refundReference,
        }).session(session);

        const refundLedger = await FinancialLedger.findOne({
          reference: refundReference,
        }).session(session);

        const refundCheck = validateDataRefundRecords(
          currentTransaction,
          userId,
          refundTransaction,
          refundLedger
        );

        if (
          refundCheck.hasAny ||
          existingMetadata.refundProcessed === true
        ) {
          if (!refundCheck.valid) {
            throw new Error(
              "Existing data refund records are incomplete or inconsistent. Automatic refund stopped for reconciliation."
            );
          }

          const recordedRefundBalance = Number(
            refundTransaction!.balanceAfter
          );

          const recordedOriginalRefundBalance =
            existingMetadata.refundBalanceAfter;

          const refundDetailsMatch =
            String(
              refundTransaction!.metadata?.provider || ""
            ).toLowerCase() === providerName.toLowerCase() &&
            String(refundLedger!.provider || "").toLowerCase() ===
              providerName.toLowerCase() &&
            refundTransaction!.metadata?.isTest === isTestTransaction &&
            refundLedger!.metadata?.isTest === isTestTransaction &&
            Number.isFinite(recordedRefundBalance) &&
            recordedRefundBalance >= 0 &&
            (recordedOriginalRefundBalance === undefined ||
              recordedOriginalRefundBalance === null ||
              Number(recordedOriginalRefundBalance) ===
                recordedRefundBalance);

          if (!refundDetailsMatch) {
            throw new Error(
              "Existing data refund provider, test classification, or wallet balance does not match. Automatic settlement stopped for reconciliation."
            );
          }

          finalWalletBalance = recordedRefundBalance;

        } else {
          const walletAfterRefund = await Wallet.findOneAndUpdate(
            { user: userId },
            { $inc: { balance: customerAmount } },
            { new: true, session }
          );

          if (!walletAfterRefund) {
            throw new Error(
              "Wallet could not be found while processing the data refund."
            );
          }

          finalWalletBalance = Number(walletAfterRefund.balance);

          await createTransaction({
            userId,
            type: "CREDIT",
            category: "REFUND",
            amount: customerAmount,
            status: "SUCCESS",
            description:
              `${network.toUpperCase()} Data Purchase Refund`,
            idempotencyKey: refundReference,
            balanceBefore: finalWalletBalance - customerAmount,
            balanceAfter: finalWalletBalance,
            metadata: {
              network,
              phone,
              plan,
              planName,
              provider: providerName,
              originalTransaction: currentTransaction.reference,
              providerReference,
              providerTransactionId,
              refundProcessed: true,
              isTest: isTestTransaction,
              batchReference,
            },
            session,
          });

          const refundLedgerEntry = await createFinancialLedgerEntry({
            type: "EXPENSE",
            category: "REFUND",
            amount: customerAmount,
            provider: providerName,
            service: "DATA",
            user: userId,
            transaction: currentTransaction._id,
            reference: refundReference,
            description:
              `${network.toUpperCase()} Data Purchase Refund`,
            metadata: {
              originalTransaction: currentTransaction.reference,
              providerReference,
              providerTransactionId,
              refundProcessed: true,
              isTest: isTestTransaction,
              batchReference,
            },
            session,
          });

          validateHistoricalSettlementLedger(refundLedgerEntry, {
            type: "EXPENSE",
            category: "REFUND",
            amount: customerAmount,
            userId: String(userId),
            transactionId: currentTransaction._id,
            reference: refundReference,
            provider: providerName,
            service: "DATA",
            isTest: isTestTransaction,
            originalTransactionReference: String(
              currentTransaction.reference
            ),
          });
        }

        currentTransaction.status = "FAILED";
        currentTransaction.metadata = {
          ...existingMetadata,
          ...providerMetadata,
          isTest: isTestTransaction,
          purchaseStatus: "FAILED",
          refundProcessed: true,
          refundAmount: customerAmount,
          refundBalanceAfter: finalWalletBalance,
        };

        await currentTransaction.save({ session });

        finalStatus = "FAILED";
        finalTransaction = currentTransaction;
      }
    });

    const latestTransaction = await Transaction.findById(
      originalTransaction._id
    );

    if (latestTransaction) {
      finalTransaction = latestTransaction;
      finalStatus = latestTransaction.status;
    }

    const wallet = await Wallet.findOne({ user: userId }).select("balance");

    if (wallet) {
      finalWalletBalance = Number(wallet.balance);
    }

    return {
      status: finalStatus,
      transaction: finalTransaction,
      walletBalance: finalWalletBalance,
    };
  } finally {
    await session.endSession();
  }
};
