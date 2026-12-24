
import { randomUUID } from "crypto";
import { ClientSession } from "mongoose";
import Transaction from "../models/transaction.model";

interface CreateTransactionParams {
  userId: string;

  type: "CREDIT" | "DEBIT";

  category:
    | "WALLET_FUNDING"
    | "TRANSFER"
    | "AIRTIME"
    | "DATA"
    | "CABLE"
    | "ELECTRICITY"
    | "REFUND";

  amount: number;

  status?: "PENDING" | "SUCCESS" | "FAILED";

  description?: string;

  metadata?: Record<string, any>;

  balanceBefore?: number;
  balanceAfter?: number;

  gateway?: "PAYSTACK" | "OTHER";
  gatewayReference?: string;

  // Optional: existing callers do not need to supply this.
  idempotencyKey?: string;

  session?: ClientSession;
}

export const createTransaction = async ({
  userId,
  type,
  category,
  amount,
  status = "SUCCESS",
  description = "",
  metadata = {},
  balanceBefore,
  balanceAfter,
  gateway,
  gatewayReference,
  idempotencyKey,
  session,
}: CreateTransactionParams) => {
  if (!userId) {
    throw new Error("User ID is required");
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Transaction amount must be greater than zero");
  }

  const reference = `${category}-${randomUUID()
    .replace(/-/g, "")
    .toUpperCase()}`;

  const transactionData = {
    user: userId,
    type,
    category,
    amount,
    status,
    reference,
    description,
    balanceBefore,
    balanceAfter,
    gateway,
    gatewayReference,
    ...(idempotencyKey
      ? { idempotencyKey: idempotencyKey.trim() }
      : {}),
    metadata,
  };


  const [transaction] = await Transaction.create(
    [transactionData],
    session ? { session } : {}
  );

  console.log("Transaction saved successfully");

  return transaction;
};

/**
 * Find a transaction by its idempotency key.
 */
export const findTransactionByIdempotencyKey = async (
  idempotencyKey: string,
  session?: ClientSession
) => {
  return Transaction.findOne({
    idempotencyKey: idempotencyKey.trim(),
  }).session(session || null);
};

/**
 * Find a transaction by payment gateway reference.
 */
export const findTransactionByGatewayReference = async (
  gateway: "PAYSTACK" | "OTHER",
  gatewayReference: string,
  session?: ClientSession
) => {
  return Transaction.findOne({
    gateway,
    gatewayReference,
  }).session(session || null);
};
