type RefundMetadata = {
  refundProcessed?: unknown;
  originalTransaction?: unknown;
} | null;

type RefundRecord = {
  type?: unknown;
  category?: unknown;
  status?: unknown;
  user?: unknown;
  amount?: unknown;
  balanceAfter?: unknown;
  service?: unknown;
  transaction?: unknown;
  metadata?: RefundMetadata;
} | null | undefined;

type OriginalTransaction = {
  _id?: unknown;
  amount?: unknown;
  reference?: unknown;
};

export const validateDataRefundRecords = (
  originalTransaction: OriginalTransaction,
  userId: string,
  refundTransaction: RefundRecord,
  refundLedger: RefundRecord
) => {
  const expectedAmount = Number(originalTransaction.amount);

  const hasAny = Boolean(refundTransaction || refundLedger);

  const transactionValid =
    Boolean(refundTransaction) &&
    refundTransaction!.type === "CREDIT" &&
    refundTransaction!.category === "REFUND" &&
    refundTransaction!.status === "SUCCESS" &&
    String(refundTransaction!.user) === String(userId) &&
    Number(refundTransaction!.amount) === expectedAmount &&
    refundTransaction!.metadata?.refundProcessed === true &&
    String(refundTransaction!.metadata?.originalTransaction || "") ===
      String(originalTransaction.reference);

  const ledgerValid =
    Boolean(refundLedger) &&
    refundLedger!.type === "EXPENSE" &&
    refundLedger!.category === "REFUND" &&
    refundLedger!.service === "DATA" &&
    String(refundLedger!.user || "") === String(userId) &&
    String(refundLedger!.transaction || "") ===
      String(originalTransaction._id) &&
    Number(refundLedger!.amount) === expectedAmount &&
    refundLedger!.metadata?.refundProcessed === true &&
    String(refundLedger!.metadata?.originalTransaction || "") ===
      String(originalTransaction.reference);

  return {
    hasAny,
    valid:
      Number.isFinite(expectedAmount) &&
      expectedAmount > 0 &&
      transactionValid &&
      ledgerValid,
    refundTransaction,
    refundLedger,
  };
};

