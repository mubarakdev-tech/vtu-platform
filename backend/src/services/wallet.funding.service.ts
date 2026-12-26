import mongoose from "mongoose";
import Wallet from "../models/wallet.model";
import {
  createTransaction,
  findTransactionByGatewayReference,
} from "./transaction.service";
import AppError from "../utils/AppError";

interface ProcessWalletFundingParams {
  userId: string;
  amount: number;
  gateway: "PAYSTACK" | "OTHER";
  gatewayReference: string;
  metadata?: Record<string, any>;
}

const assertSameFundingTransaction = (
  transaction: any,
  userId: string,
  amount: number
): void => {
  const matches =
    String(transaction.user) === String(userId) &&
    transaction.amount === amount &&
    transaction.type === "CREDIT" &&
    transaction.category === "WALLET_FUNDING" &&
    transaction.status === "SUCCESS";

  if (!matches) {
    throw new AppError(
      "Payment reference is already associated with a different transaction",
      409
    );
  }
};

/**
 * Process a successful wallet funding transaction atomically.
 * The gateway/reference unique index is the final concurrency guard.
 */
export const processWalletFunding = async ({
  userId,
  amount,
  gateway,
  gatewayReference,
  metadata = {},
}: ProcessWalletFundingParams) => {
  if (!userId) {
    throw new AppError("User ID is required", 400);
  }

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new AppError("Invalid funding amount", 400);
  }

  if (typeof gatewayReference !== "string" || !gatewayReference.trim()) {
    throw new AppError("Gateway reference is required", 400);
  }

  const cleanGatewayReference = gatewayReference.trim();
  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {

    const existingTransaction =
      await findTransactionByGatewayReference(
        gateway,
        cleanGatewayReference,
        session
      );

    if (existingTransaction) {
      assertSameFundingTransaction(existingTransaction, userId, amount);
      return {
        alreadyProcessed: true,
        transaction: existingTransaction,
        balance: existingTransaction.balanceAfter,
      };
    }

    let wallet = await Wallet.findOne({
      user: userId,
    }).session(session);

    if (!wallet) {
      const wallets = await Wallet.create(
        [
          {
            user: userId,
            balance: 0,
          },
        ],
        { session }
      );

      wallet = wallets[0];
    }

    const balanceBefore = wallet.balance;
    wallet.balance += amount;
    const balanceAfter = wallet.balance;

    await wallet.save({ session });

    const transaction = await createTransaction({
      userId,
      type: "CREDIT",
      category: "WALLET_FUNDING",
      amount,
      status: "SUCCESS",
      description: `Wallet Funding via ${gateway}`,
      balanceBefore,
      balanceAfter,
      gateway,
      gatewayReference: cleanGatewayReference,
      metadata,
      session,
    });

    // withTransaction commits after the callback succeeds.

    return {
      alreadyProcessed: false,
      wallet,
      transaction,
      balance: balanceAfter,
    };
    });

    if (!result) {
      throw new Error("Wallet funding transaction returned no result");
    }

    return result;
  } catch (error: any) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    // Another callback/webhook may have committed the same gateway
    // reference. Reconcile only if the committed record is the same
    // wallet-funding payment; never treat a conflicting record as success.
    if (error?.code === 11000) {
      const committedTransaction =
        await findTransactionByGatewayReference(
          gateway,
          cleanGatewayReference
        );

      if (committedTransaction) {
        assertSameFundingTransaction(
          committedTransaction,
          userId,
          amount
        );

        return {
          alreadyProcessed: true,
          transaction: committedTransaction,
          balance: committedTransaction.balanceAfter,
        };
      }
    }

    throw error;
  } finally {
    await session.endSession();
  }
};
