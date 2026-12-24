
import mongoose from "mongoose";
import { validateDataRefundRecords } from "./data-refund-verification";
import { settleHistoricalDataPurchase } from "./data-historical-settlement.service";
import { randomUUID } from "crypto";
import AppError from "../utils/AppError";
import { getProvider } from "../providers";
import DataPlan from "../models/dataPlan.model";
import Provider from "../models/provider.model";
import Wallet from "../models/wallet.model";
import Transaction from "../models/transaction.model";
import User from "../models/user.model";
import FinancialLedger from "../models/financialLedger.model";
import { createTransaction } from "./transaction.service";
import { createFinancialLedgerEntry } from "./financial-ledger.service";

type BuyDataInput = {
  userId: string;
  network: string;
  phone: string;
  plan: string;
  requestId: string;
  amount?: number;
  provider?: string;
  batchReference?: string;
};

type PurchaseOutcome = "SUCCESS" | "FAILED" | "PENDING";


const validateDataLedgerEntry = (
  entry: any,
  expected: {
    type: "REVENUE" | "EXPENSE";
    category: "DATA_SALE" | "REFUND";
    amount: number;
    userId: string;
    transactionId: unknown;
    reference: string;
    provider: string;
    isTest: boolean;
    customerAmount?: number;
    providerCost?: number;
    grossProfit?: number;
  }
) => {
  const matches =
    Boolean(entry) &&
    String(entry.type || "").toUpperCase() === expected.type &&
    String(entry.category || "").toUpperCase() === expected.category &&
    Number(entry.amount) === expected.amount &&
    String(entry.user?._id || entry.user || "") === expected.userId &&
    String(entry.transaction?._id || entry.transaction || "") ===
      String(expected.transactionId) &&
    String(entry.reference || "") === expected.reference &&
    String(entry.provider || "").toLowerCase() ===
      expected.provider.toLowerCase() &&
    entry.metadata?.isTest === expected.isTest &&
    (expected.customerAmount === undefined ||
      Number(entry.customerAmount) === expected.customerAmount) &&
    (expected.providerCost === undefined ||
      Number(entry.providerCost) === expected.providerCost) &&
    (expected.grossProfit === undefined ||
      Number(entry.grossProfit) === expected.grossProfit);

  if (!matches) {
    throw new Error(
      `Data ledger validation failed for ${expected.reference}.`
    );
  }
};

const isDuplicateKeyError = (error: any): boolean => {
  return (
    error?.code === 11000 ||
    error?.cause?.code === 11000 ||
    error?.originalError?.code === 11000
  );
};

const getLatestWalletBalance = async (
  userId: string,
  fallback: number
): Promise<number> => {
  try {
    const wallet = await Wallet.findOne({ user: userId })
      .select("balance")
      .lean();

    if (wallet && Number.isFinite(Number(wallet.balance))) {
      return Number(wallet.balance);
    }
  } catch (error: any) {
    console.error(
      "DATA PURCHASE WALLET BALANCE READ ERROR:",
      error?.message || error
    );
  }

  return fallback;
};

/**
 * Returns an existing transaction only when it belongs to the same
 * user and represents the same Data purchase request.
 */
const findExistingDataRequest = async (
  idempotencyKey: string,
  userId: string,
  normalizedNetwork: string,
  normalizedPhone: string,
  plan: string
) => {
  const existingTransaction: any = await Transaction.findOne({
    idempotencyKey,
  }).lean();

  if (!existingTransaction) {
    return null;
  }

  const metadata = existingTransaction.metadata || {};

  const sameRequest =
    String(existingTransaction.user) === String(userId) &&
    existingTransaction.category === "DATA" &&
    existingTransaction.type === "DEBIT" &&
    String(metadata.network || "").toLowerCase() === normalizedNetwork &&
    String(metadata.phone || "").trim() === normalizedPhone &&
    String(metadata.plan || "") === String(plan);

  if (!sameRequest) {
    throw new AppError(
      "This purchase request ID has already been used for a different transaction. Please start a new purchase.",
      409
    );
  }

  return existingTransaction;
};

/**
 * Loads both refund records and delegates validation to the pure validator.
 * Read-only: this helper never credits the wallet.
 */
const verifyDataRefundRecords = async (
  originalTransaction: any,
  userId: string,
  session?: mongoose.ClientSession
) => {
  const refundReference = `DATA-REFUND-${originalTransaction._id}`;

  const refundTransaction = await Transaction.findOne({
    idempotencyKey: refundReference,
  }).session(session || null);

  const refundLedger = await FinancialLedger.findOne({
    reference: refundReference,
  }).session(session || null);

  return validateDataRefundRecords(
    originalTransaction,
    userId,
    refundTransaction,
    refundLedger
  );
};
/**
 * Reuses the result of a previously initiated purchase.
 * It deliberately does not contact the provider or debit the wallet.
 */
const returnExistingDataRequest = async (
  existingTransaction: any,
  userId: string
) => {
  let currentTransaction = existingTransaction;
  let status = String(currentTransaction.status || "PENDING")
    .toUpperCase() as PurchaseOutcome;
  let reconciliationResponse: any = null;

  // Requery an existing pending transaction only when its original
  // provider reference was persisted. This path never submits another purchase.
  if (status === "PENDING") {
    const providerName = String(
      currentTransaction.metadata?.provider || ""
    ).toLowerCase().trim();
    const providerRequestId = String(
      providerName === "bigisub"
        ? currentTransaction.metadata?.providerTransactionId || ""
        : currentTransaction.metadata?.providerRequestId || ""
    ).trim();

    if (providerName && providerRequestId) {
      try {
        // BigiSub documents a minimum 30-second interval between requery
        // attempts. Claim the interval atomically so customer retries cannot
        // bypass the same throttle used by the background recovery worker.
        let mayRequery = true;
        if (providerName === "bigisub") {
          const requeryNow = new Date();
          const requeryCutoff = new Date(requeryNow.getTime() - 30_000);
          const requeryClaim = await Transaction.findOneAndUpdate(
            {
              _id: currentTransaction._id,
              status: "PENDING",
              $or: [
                { "metadata.lastRequeryAt": { $exists: false } },
                { "metadata.lastRequeryAt": { $lte: requeryCutoff } },
              ],
            },
            {
              $set: { "metadata.lastRequeryAt": requeryNow },
            },
            { new: true }
          );
          mayRequery = Boolean(requeryClaim);
        }

        const provider = getProvider(providerName);

        if (
          mayRequery &&
          provider &&
          provider.checkDataTransactionStatus
        ) {
          const providerResult =
            await provider.checkDataTransactionStatus(providerRequestId);

          if (
            providerResult.status === "SUCCESS" ||
            providerResult.status === "FAILED"
          ) {
            reconciliationResponse = providerResult;

            const settlement = await settleHistoricalDataPurchase({
              originalTransaction: currentTransaction,
              userId,
              outcome: providerResult.status,
              providerResponse: providerResult,
            });

            currentTransaction =
              settlement.transaction || currentTransaction;

            status = String(settlement.status || "PENDING")
              .toUpperCase() as PurchaseOutcome;
          }
        }
      } catch (error: any) {
        console.error(
          "HISTORICAL DATA RECONCILIATION ERROR:",
          error?.message || error
        );
      }
    }
  }

  const metadata = currentTransaction.metadata || {};

  const walletBalance = await getLatestWalletBalance(
    userId,
    Number(currentTransaction.balanceAfter || 0)
  );

  const balanceBefore = Number(currentTransaction.balanceBefore || 0);
  const amountPaid = Number(currentTransaction.amount || 0);

  const refundCheck =
    status === "FAILED"
      ? await verifyDataRefundRecords(currentTransaction, userId)
      : null;

  if (status === "FAILED" && !refundCheck?.valid) {
    throw new AppError(
      "This data purchase has failed, but its refund records require reconciliation. Please contact support.",
      409
    );
  }

  const balanceAfter =
    status === "FAILED" && refundCheck?.valid
      ? Number(
          refundCheck.refundTransaction!.balanceAfter ??
            metadata.refundBalanceAfter ??
            walletBalance
        )
      : Number(currentTransaction.balanceAfter ?? walletBalance);

  const message =
    reconciliationResponse?.message ||
    metadata.providerError ||
    metadata.providerMessage ||
    (status === "SUCCESS"
      ? "This data purchase has already been completed."
      : status === "FAILED"
        ? "This data purchase has failed and its refund has been verified."
        : "This data purchase is already being processed or is awaiting provider verification. Please do not repeat the purchase.");

  return {
    success: status === "SUCCESS",
    status,
    message,
    balanceBefore,
    amountPaid,
    balanceAfter,
    walletBalance,
    transaction: currentTransaction,
    providerResponse:
      reconciliationResponse?.data ||
      metadata.providerResponse ||
      null,
    alreadyProcessed: true,
  };
};

export const buyData = async ({
  userId,
  network,
  phone,
  plan,
  requestId,
  batchReference,
}: BuyDataInput) => {
  if (!userId) {
    throw new AppError("Unauthorized", 401);
  }

  if (!network || !phone || !plan) {
    throw new AppError("network, phone and plan are required", 400);
  }

  // The frontend generates UUIDs using crypto.randomUUID().
  if (
    !requestId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestId
    )
  ) {
    throw new AppError(
      "A valid purchase request ID is required.",
      400
    );
  }

  const normalizedNetwork = network.toLowerCase().trim();
  const normalizedPhone = phone.trim();
  const normalizedRequestId = requestId.toLowerCase();

  // Stable per-user idempotency key.
  const idempotencyKey = `DATA-${userId}-${normalizedRequestId}`;

  /*
   * CHECK 1:
   * Look for an existing request before checking the current provider
   * configuration or attempting another wallet debit.
   *
   * This allows a previously initiated PENDING request to be recognised
   * even if the provider configuration changes afterwards.
   */
  const existingRequest = await findExistingDataRequest(
    idempotencyKey,
    userId,
    normalizedNetwork,
    normalizedPhone,
    String(plan)
  );

  if (existingRequest) {
    return returnExistingDataRequest(existingRequest, userId);
  }

  const account = await User.findById(userId).select("isTest");

  if (!account) {
    throw new AppError("User account not found", 404);
  }

  const isTestTransaction = account.isTest === true;

  // Prevent a second debit for the same customer/product/recipient while an
  // earlier request is unresolved, even if the browser generated a new UUID.
  // This is deliberately fail-closed: a legitimate repeat purchase must wait
  // until the earlier transaction is confirmed or manually reconciled.
  const unresolvedSameProductRequest: any = await Transaction.findOne({
    user: userId,
    type: "DEBIT",
    category: "DATA",
    status: "PENDING",
    "metadata.network": normalizedNetwork,
    "metadata.phone": normalizedPhone,
    "metadata.plan": String(plan),
    "metadata.isTest": isTestTransaction,
  }).sort({ createdAt: -1 });

  if (unresolvedSameProductRequest) {
    return returnExistingDataRequest(
      unresolvedSameProductRequest,
      userId
    );
  }

  const activeDataProviders = await Provider.find({
    active: true,
    supportsData: true,
    activeForData: true,
  }).limit(2);

  if (activeDataProviders.length !== 1) {
    throw new AppError(
      "Data purchases are temporarily unavailable. Please try again later.",
      409
    );
  }

  const providerRecord: any = activeDataProviders[0];

  const savedDataPlan = await DataPlan.findOne({
    _id: plan,
    network: {
      $regex: "^" + normalizedNetwork + "$",
      $options: "i",
    },
    active: true,
  })
    .populate("provider")
    .populate("providerPlan")
    .populate("providerMappings.provider")
    .populate("providerMappings.providerPlan");

  if (!savedDataPlan) {
    throw new AppError(
      "This AbuPay data plan is not available.",
      409
    );
  }

  const activeProviderId = String(providerRecord._id);

  const providerMappings: any[] = Array.isArray(
    savedDataPlan.providerMappings
  )
    ? savedDataPlan.providerMappings
    : [];

  const selectedMapping = providerMappings.find((mapping: any) => {
    const mappedProviderId = String(
      mapping.provider?._id || mapping.provider || ""
    );

    return mappedProviderId === activeProviderId;
  });

  let providerPlan: any = selectedMapping?.providerPlan || null;

  // Backward compatibility for existing plans without a mapping entry.
  if (!providerPlan) {
    const legacyProviderId = String(
      (savedDataPlan.provider as any)?._id ||
      savedDataPlan.provider ||
      ""
    );

    if (legacyProviderId === activeProviderId) {
      providerPlan = savedDataPlan.providerPlan;
    }
  }

  if (!providerRecord.active) {
    throw new AppError(
      "The selected data provider is not available.",
      409
    );
  }

  if (!providerPlan || !providerPlan.active) {
    throw new AppError(
      "This data plan is temporarily unavailable through the selected provider.",
      409
    );
  }

  const mappedProviderId = String(
    providerPlan.provider?._id || providerPlan.provider || ""
  );

  if (mappedProviderId !== activeProviderId) {
    throw new AppError(
      "The provider mapping for this data plan is invalid.",
      409
    );
  }

  const customerAmount = Number(savedDataPlan.amount);
  let providerAmount = Number(providerPlan.providerCost);
  const providerPlanCode = String(
    providerPlan.providerPlanCode || ""
  ).trim();

  if (!Number.isFinite(customerAmount) || customerAmount <= 0) {
    throw new AppError(
      "The saved AbuPay selling price is invalid.",
      409
    );
  }

  const providerName = String(providerRecord.key || "")
    .toLowerCase()
    .trim();

  if (
    providerName !== "vtuagent" &&
    providerName !== "bigisub" &&
    (!Number.isFinite(providerAmount) || providerAmount < 0)
  ) {
    throw new AppError(
      "The saved provider buying cost is invalid.",
      409
    );
  }

  if (!providerPlanCode) {
    throw new AppError(
      "The mapped provider plan code is missing.",
      409
    );
  }

  const selectedProvider = getProvider(providerName);

  if (
    !selectedProvider ||
    typeof selectedProvider.buyData !== "function"
  ) {
    throw new AppError(
      "The mapped provider does not support data purchase.",
      409
    );
  }

  if (providerName === "vtuagent" || providerName === "bigisub") {
    if (typeof selectedProvider.getDataPlans !== "function") {
      throw new AppError(
        `${providerName} live data pricing is unavailable. No wallet debit was made.`,
        503
      );
    }

    const livePlans = await selectedProvider.getDataPlans(normalizedNetwork);
    const livePlan = livePlans.find(
      (item) => String(item.variation_code || "") === providerPlanCode
    );
    const liveProviderCost = Number(
      providerName === "vtuagent"
        ? livePlan?.amount
        : livePlan?.corporate_amount
    );

    if (
      !livePlan ||
      !Number.isFinite(liveProviderCost) ||
      liveProviderCost < 0
    ) {
      throw new AppError(
        `${providerName} could not verify the current buying cost for this data plan. No wallet debit was made.`,
        409
      );
    }

    // Keep saved provider cost aligned with the current provider API price.
    // AbuPay's customer selling price is never changed by provider sync.
    providerAmount = liveProviderCost;
    if (Number(providerPlan.providerCost) !== liveProviderCost) {
      providerPlan.providerCost = liveProviderCost;
      providerPlan.metadata = {
        ...(providerPlan.metadata || {}),
        catalogueSource: providerName,
        catalogueAmount:
          Number.isFinite(Number(livePlan.amount))
            ? Number(livePlan.amount)
            : liveProviderCost,
        catalogueCheckedAt: new Date(),
      };
      await providerPlan.save();
    }
  }

  if (customerAmount <= providerAmount) {
    throw new AppError(
      "This data plan is temporarily unavailable because its selling price must be higher than the verified provider cost. Please contact support.",
      409
    );
  }

  // Generate the provider reference before the wallet debit so it is
  // persisted in the same atomic transaction as the pending debit.
  // If the process stops immediately after the debit commits, recovery
  // still has the exact reference needed to query the provider.
  const providerRequestId = selectedProvider.createDataRequestId?.();

  if (
    (providerName === "vtpass" || providerName === "vtuagent") &&
    !providerRequestId
  ) {
    throw new AppError(
      `${providerName} request reference could not be generated. The purchase was not submitted.`,
      503
    );
  }

  let purchaseTransaction: any = null;
  let balanceBefore = 0;
  let balanceAfterDebit = 0;

  /*
   * STEP 1:
   * Debit the wallet and create a PENDING transaction atomically.
   *
   * The stable idempotency key is stored on the debit transaction.
   * The MongoDB unique index prevents two transactions with the same
   * key from being committed.
   */
  const debitSession = await mongoose.startSession();

  try {
    await debitSession.withTransaction(async () => {
      // Repeat the unresolved-purchase check inside the same transaction as
      // the wallet write. The wallet document is shared by all purchases for
      // this user, so concurrent attempts serialize on that write; a retried
      // transaction then observes the first committed PENDING transaction.
      // The earlier preflight check is only an optimization, not the guard.
      const pendingSameProduct: any = await Transaction.findOne({
        user: userId,
        type: "DEBIT",
        category: "DATA",
        status: "PENDING",
        "metadata.network": normalizedNetwork,
        "metadata.phone": normalizedPhone,
        "metadata.plan": String(plan),
        "metadata.isTest": isTestTransaction,
      })
        .sort({ createdAt: -1 })
        .session(debitSession);

      if (pendingSameProduct) {
        const pendingConflict: any = new Error(
          "An unresolved data purchase already exists for this customer and product."
        );
        pendingConflict.code = "DATA_PENDING_CONFLICT";
        throw pendingConflict;
      }

      const walletBefore = await Wallet.findOneAndUpdate(
        {
          user: userId,
          balance: { $gte: customerAmount },
        },
        {
          $inc: { balance: -customerAmount },
        },
        {
          new: false,
          session: debitSession,
        }
      );

      if (!walletBefore) {
        const existingWallet = await Wallet.findOne({
          user: userId,
        }).session(debitSession);

        if (!existingWallet) {
          throw new AppError("Wallet not found", 404);
        }

        throw new AppError("Insufficient wallet balance", 400);
      }

      balanceBefore = Number(walletBefore.balance);
      balanceAfterDebit = balanceBefore - customerAmount;

      purchaseTransaction = await createTransaction({
        userId,
        type: "DEBIT",
        category: "DATA",
        amount: customerAmount,
        status: "PENDING",
        description:
          `${normalizedNetwork.toUpperCase()} Data Purchase`,
        idempotencyKey,
        balanceBefore,
        balanceAfter: balanceAfterDebit,
        metadata: {
          network: normalizedNetwork,
          phone: normalizedPhone,
          plan: String(savedDataPlan._id),
          planName: savedDataPlan.name,
          provider: providerName,
          providerPlanCode,
          providerCost: providerAmount,
          batchReference,
          requestId: normalizedRequestId,
          providerRequestId: providerRequestId || null,
          purchaseStatus: "PENDING",
          refundProcessed: false,
          isTest: isTestTransaction,
        },
        session: debitSession,
      });
    });
  } catch (error: any) {
    // A concurrent request for the same customer/product may have won the
    // wallet-write race. The aborted transaction has not committed a debit.
    // Return the winning pending transaction rather than starting another.
    if (error?.code === "DATA_PENDING_CONFLICT") {
      const pendingTransaction: any = await Transaction.findOne({
        user: userId,
        type: "DEBIT",
        category: "DATA",
        status: "PENDING",
        "metadata.network": normalizedNetwork,
        "metadata.phone": normalizedPhone,
        "metadata.plan": String(plan),
        "metadata.isTest": isTestTransaction,
      }).sort({ createdAt: -1 });

      if (pendingTransaction) {
        return returnExistingDataRequest(pendingTransaction, userId);
      }

      throw new AppError(
        "A data purchase is already being processed. Please check your transaction history before trying again.",
        409
      );
    }

    /*
     * A concurrent identical request may have committed first.
     * The losing transaction is aborted, including its wallet debit.
     * Retrieve the winning transaction and return its current status.
     */
    if (isDuplicateKeyError(error)) {
      const existingRequest = await findExistingDataRequest(
        idempotencyKey,
        userId,
        normalizedNetwork,
        normalizedPhone,
        String(plan)
      );

      if (existingRequest) {
        return returnExistingDataRequest(existingRequest, userId);
      }
    }

    if (error instanceof AppError) {
      throw error;
    }

    console.error("DATA WALLET DEBIT ERROR:", error?.message || error);

    throw new AppError(
      error?.message || "Unable to initiate data purchase",
      500
    );
  } finally {
    await debitSession.endSession();
  }

  /*
   * STEP 2:
   * Call the provider once, outside MongoDB's transaction callback.
   *
   * An exception is treated as uncertain because the provider may
   * have received and processed the request before the connection failed.
   */
  let providerResult: any = null;
  let providerCallError: string | null = null;

  console.log("\n======================================");
  console.log("DATA PROVIDER REQUEST");
  console.log("Network:", normalizedNetwork);
  console.log("AbuPay Plan:", savedDataPlan.name);
  console.log("Selling Price:", customerAmount);
  console.log("Provider:", providerName);
  console.log("Provider Plan:", providerPlanCode);
  console.log("Provider Cost:", providerAmount);
  console.log("Internal Reference:", purchaseTransaction.reference);
  console.log("======================================\n");

  try {
    const submissionMarkedTransaction = await Transaction.findOneAndUpdate(
      {
        _id: purchaseTransaction._id,
        status: "PENDING",
      },
      {
        $set: {
          "metadata.providerSubmissionStartedAt": new Date(),
        },
      },
      { new: true }
    );

    if (!submissionMarkedTransaction) {
      throw new Error(
        "The pending purchase could not be marked before provider submission. The provider was not contacted."
      );
    }

    purchaseTransaction = submissionMarkedTransaction;

    providerResult = await selectedProvider.buyData({
      network: normalizedNetwork,
      phone: normalizedPhone,
      plan: providerPlanCode,
      amount: providerAmount,
      requestId: providerRequestId,
    });
  } catch (error: any) {
    providerCallError =
      error?.message || "Provider request could not be confirmed";

    console.error(
      "DATA PROVIDER REQUEST UNCERTAIN:",
      providerCallError
    );
  }

  /*
   * STEP 3:
   * Classify the actual purchase outcome.
   *
   * Explicit provider status takes precedence over the top-level
   * success flag. BigiSub must provide an explicit successful status.
   * For other existing providers, success:true without an explicit
   * status retains the established success behaviour.
   */
  const rawProviderStatus = String(
    providerResult?.data?.data?.status ??
      providerResult?.data?.status ??
      ""
  )
    .trim()
    .toUpperCase();

  const normalizedProviderStatus = String(
    providerResult?.status ?? ""
  )
    .trim()
    .toUpperCase();

  const explicitProviderStatus =
    rawProviderStatus || normalizedProviderStatus;

  const successfulProviderStatuses = [
    "SUCCESS",
    "SUCCESSFUL",
    "COMPLETED",
  ];

  const failedProviderStatuses = [
    "FAILED",
    "FAILURE",
    "REJECTED",
    "DECLINED",
  ];

  let outcome: PurchaseOutcome = "PENDING";

  if (successfulProviderStatuses.includes(explicitProviderStatus)) {
    outcome = "SUCCESS";
  } else if (failedProviderStatuses.includes(explicitProviderStatus)) {
    outcome = "FAILED";
  } else if (
    !explicitProviderStatus &&
    providerName !== "bigisub" &&
    providerResult?.success === true
  ) {
    outcome = "SUCCESS";
  }

  if (providerCallError) {
    outcome = "PENDING";
  }

  // Keep the exact reference generated and persisted before the debit.
  // A provider response must not replace the reference used for requery.
  const resolvedProviderRequestId =
    providerRequestId ||
    providerResult?.request_id ||
    providerResult?.data?.request_id ||
    providerResult?.data?.data?.request_id ||
    purchaseTransaction?.metadata?.providerRequestId ||
    null;

  const providerReference =
    providerResult?.providerReference ||
    providerResult?.data?.data?.reference ||
    providerResult?.data?.reference ||
    null;

  const providerTransactionId =
    providerResult?.data?.data?.transaction_id ||
    providerResult?.data?.transaction_id ||
    null;

  const providerMessage =
    providerCallError ||
    providerResult?.message ||
    "The provider has not confirmed the purchase outcome.";

  const providerMetadata = {
    provider: providerName,
    providerStatus: explicitProviderStatus || "UNKNOWN",
    providerRequestId: resolvedProviderRequestId,
    providerReference,
    providerTransactionId,
    providerResponse: providerResult,
    providerError: providerCallError,
    providerMessage,
    outcome,
    checkedAt: new Date(),
  };

  /*
   * STEP 4:
   * Finalise the existing transaction.
   *
   * SUCCESS: mark debit successful and create DATA_SALE ledger.
   * FAILED: mark debit failed, refund once and record the refund.
   * PENDING: retain debit as pending; do not refund or create revenue.
   */
  const finalSession = await mongoose.startSession();

  let finalStatus: PurchaseOutcome = "PENDING";
  let finalWalletBalance = balanceAfterDebit;
  let finalTransaction: any = purchaseTransaction;
  let finalizationError: string | null = null;

  try {
    await finalSession.withTransaction(async () => {
      // Reset local results in case MongoDB retries this callback.
      finalStatus = "PENDING";
      finalWalletBalance = balanceAfterDebit;
      finalTransaction = purchaseTransaction;

      const currentTransaction = await Transaction.findOne({
        _id: purchaseTransaction._id,
        status: "PENDING",
      }).session(finalSession);

      if (!currentTransaction) {
        const latestTransaction = await Transaction.findById(
          purchaseTransaction._id
        ).session(finalSession);

        if (latestTransaction) {
          finalTransaction = latestTransaction;
          finalStatus = latestTransaction.status;
          finalWalletBalance = balanceAfterDebit;
        }

        return;
      }

      const existingMetadata =
        currentTransaction.metadata &&
        typeof currentTransaction.metadata === "object"
          ? currentTransaction.metadata
          : {};

      if (outcome === "SUCCESS") {
        currentTransaction.status = "SUCCESS";
        currentTransaction.metadata = {
          ...existingMetadata,
          ...providerMetadata,
          isTest: isTestTransaction,
          purchaseStatus: "SUCCESS",
          refundProcessed: false,
        };

        await currentTransaction.save({
          session: finalSession,
        });

        const grossProfit = customerAmount - providerAmount;

        const saleLedgerEntry = await createFinancialLedgerEntry({
          type: "REVENUE",
          category: "DATA_SALE",
          amount: customerAmount,
          customerAmount,
          providerCost: providerAmount,
          grossProfit,
          provider: providerName,
          service: "DATA",
          user: userId,
          transaction: currentTransaction._id,
          reference: `DATA-SALE-${currentTransaction._id}`,
          description:
            `${normalizedNetwork.toUpperCase()} Data Sale`,
          metadata: {
            network: normalizedNetwork,
            phone: normalizedPhone,
            dataPlan: String(savedDataPlan._id),
            providerPlanCode,
            providerReference,
            providerTransactionId,
            providerCostKnown: true,
            isTest: isTestTransaction,
            batchReference,
          },
          session: finalSession,
        });

        validateDataLedgerEntry(saleLedgerEntry, {
          type: "REVENUE",
          category: "DATA_SALE",
          amount: customerAmount,
          customerAmount,
          providerCost: providerAmount,
          grossProfit,
          userId: String(userId),
          transactionId: currentTransaction._id,
          reference: `DATA-SALE-${currentTransaction._id}`,
          provider: providerName,
          isTest: isTestTransaction,
        });

        finalStatus = "SUCCESS";
        finalTransaction = currentTransaction;
        finalWalletBalance = balanceAfterDebit;
        return;
      }

      if (outcome === "FAILED") {
        const refundCheck = await verifyDataRefundRecords(
          currentTransaction,
          userId,
          finalSession
        );

        if (refundCheck.hasAny || existingMetadata.refundProcessed === true) {
          if (!refundCheck.valid) {
            throw new Error(
              "Existing data refund records are incomplete or inconsistent. Automatic refund stopped for reconciliation."
            );
          }

          const recordedRefundBalance =
            refundCheck.refundTransaction!.balanceAfter ??
            existingMetadata.refundBalanceAfter;
          const verifiedRefundBalance = Number(recordedRefundBalance);

          if (
            (typeof recordedRefundBalance !== "number" &&
              typeof recordedRefundBalance !== "string") ||
            (typeof recordedRefundBalance === "string" &&
              recordedRefundBalance.trim() === "") ||
            !Number.isFinite(verifiedRefundBalance) ||
            verifiedRefundBalance < 0
          ) {
            throw new Error(
              "Existing data refund has no verifiable wallet balance. Automatic finalization stopped for reconciliation."
            );
          }

          currentTransaction.status = "FAILED";
          currentTransaction.metadata = {
            ...existingMetadata,
            ...providerMetadata,
            isTest: isTestTransaction,
            purchaseStatus: "FAILED",
            refundProcessed: true,
            refundAmount: customerAmount,
            refundBalanceAfter: verifiedRefundBalance,
          };

          await currentTransaction.save({
            session: finalSession,
          });

          finalStatus = "FAILED";
          finalTransaction = currentTransaction;
          finalWalletBalance = verifiedRefundBalance;
          return;
        }

        const walletAfterRefund = await Wallet.findOneAndUpdate(
          { user: userId },
          {
            $inc: { balance: customerAmount },
          },
          {
            new: true,
            session: finalSession,
          }
        );

        if (!walletAfterRefund) {
          throw new Error(
            "Wallet could not be found while processing the data refund"
          );
        }

        finalWalletBalance = Number(walletAfterRefund.balance);

        currentTransaction.status = "FAILED";
        currentTransaction.metadata = {
          ...existingMetadata,
          ...providerMetadata,
          isTest: isTestTransaction,
          purchaseStatus: "FAILED",
          refundProcessed: true,
          refundAmount: customerAmount,
          refundedAt: new Date(),
          refundBalanceAfter: finalWalletBalance,
        };

        await currentTransaction.save({
          session: finalSession,
        });

        const refundTransaction = await createTransaction({
          userId,
          type: "CREDIT",
          category: "REFUND",
          amount: customerAmount,
          status: "SUCCESS",
          description:
            `${normalizedNetwork.toUpperCase()} Data Purchase Refund`,
          idempotencyKey: `DATA-REFUND-${currentTransaction._id}`,
          balanceBefore: finalWalletBalance - customerAmount,
          balanceAfter: finalWalletBalance,
          metadata: {
            network: normalizedNetwork,
            phone: normalizedPhone,
            plan: String(savedDataPlan._id),
            planName: savedDataPlan.name,
            provider: providerName,
            originalTransaction: currentTransaction.reference,
            providerReference,
            providerTransactionId,
            refundProcessed: true,
            isTest: isTestTransaction,
            batchReference,
          },
          session: finalSession,
        });

        const refundLedgerEntry = await createFinancialLedgerEntry({
          type: "EXPENSE",
          category: "REFUND",
          amount: customerAmount,
          provider: providerName,
          service: "DATA",
          user: userId,
          transaction: currentTransaction._id,
          reference: `DATA-REFUND-${currentTransaction._id}`,
          description:
            `${normalizedNetwork.toUpperCase()} Data Purchase Refund`,
          metadata: {
            originalTransaction: currentTransaction.reference,
            providerReference,
            providerTransactionId,
            refundProcessed: true,
            isTest: isTestTransaction,
            batchReference,
          },
          session: finalSession,
        });

        validateDataLedgerEntry(refundLedgerEntry, {
          type: "EXPENSE",
          category: "REFUND",
          amount: customerAmount,
          userId: String(userId),
          transactionId: currentTransaction._id,
          reference: `DATA-REFUND-${currentTransaction._id}`,
          provider: providerName,
          isTest: isTestTransaction,
        });

        const createdRefundCheck = validateDataRefundRecords(
          currentTransaction,
          String(userId),
          refundTransaction,
          refundLedgerEntry
        );

        if (!createdRefundCheck.valid) {
          throw new Error(
            "New data refund records failed verification. The refund transaction was rolled back."
          );
        }

        finalStatus = "FAILED";
        finalTransaction = currentTransaction;
        return;
      }

      currentTransaction.status = "PENDING";
      currentTransaction.metadata = {
        ...existingMetadata,
        ...providerMetadata,
        isTest: isTestTransaction,
        purchaseStatus: "PENDING",
        refundProcessed: false,
      };

      await currentTransaction.save({
        session: finalSession,
      });

      finalStatus = "PENDING";
      finalTransaction = currentTransaction;
      finalWalletBalance = balanceAfterDebit;
    });
  } catch (error: any) {
    finalizationError =
      error?.message || "Purchase outcome could not be saved";

    console.error(
      "DATA PURCHASE FINALIZATION ERROR:",
      finalizationError
    );

    /*
     * The provider may already have processed the request.
     * Keep the original debit pending rather than risk an incorrect refund.
     */
    finalStatus = "PENDING";
    finalWalletBalance = balanceAfterDebit;
    finalTransaction = purchaseTransaction;
  } finally {
    await finalSession.endSession();
  }

  const responseWalletBalance = await getLatestWalletBalance(
    userId,
    finalWalletBalance
  );

  if (String(finalStatus) === "SUCCESS") {
    return {
      success: true,
      status: "SUCCESS",
      message: providerMessage,
      balanceBefore,
      amountPaid: customerAmount,
      balanceAfter: balanceAfterDebit,
      walletBalance: responseWalletBalance,
      transaction: finalTransaction,
      providerResponse: providerResult?.data || providerResult,
    };
  }

  if (String(finalStatus) === "FAILED") {
    return {
      success: false,
      status: "FAILED",
      message: providerMessage,
      balanceBefore,
      amountPaid: customerAmount,
      balanceAfter: finalWalletBalance,
      walletBalance: responseWalletBalance,
      transaction: finalTransaction,
      providerResponse: providerResult?.data || providerResult,
    };
  }

  return {
    success: false,
    status: "PENDING",
    message: finalizationError
      ? "The provider outcome could not be safely confirmed or saved. Your transaction is pending verification. Please do not make another purchase for the same request."
      : "Your data purchase is awaiting provider confirmation. Your wallet debit has been retained pending verification. Please do not repeat the purchase.",
    balanceBefore,
    amountPaid: customerAmount,
    balanceAfter: balanceAfterDebit,
    walletBalance: responseWalletBalance,
    transaction: finalTransaction,
    providerResponse: providerResult?.data || providerResult,
  };
};
