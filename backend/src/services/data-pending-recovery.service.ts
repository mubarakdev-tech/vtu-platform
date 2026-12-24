import { randomUUID } from "crypto";
import Transaction from "../models/transaction.model";
import { getProvider } from "../providers";
import { settleHistoricalDataPurchase } from "./data-historical-settlement.service";

const RECOVERY_INTERVAL_MS = 30_000;
const RECOVERY_LEASE_MS = 90_000;
const MAX_TRANSACTIONS_PER_CYCLE = 10;
const MAX_BACKOFF_MS = 5 * 60_000;

let cycleRunning = false;

const releaseRecoveryLease = async (
  transactionId: unknown,
  leaseToken: string,
  attempts: number
) => {
  const exponent = Math.min(Math.max(attempts - 1, 0), 4);
  const delay = Math.min(30_000 * 2 ** exponent, MAX_BACKOFF_MS);
  const now = new Date();

  await Transaction.updateOne(
    {
      _id: transactionId,
      status: "PENDING",
      "metadata.recoveryLeaseToken": leaseToken,
    },
    {
      $set: {
        "metadata.lastRequeryAt": now,
        "metadata.nextRequeryAt": new Date(now.getTime() + delay),
      },
      $unset: {
        "metadata.recoveryLeaseToken": 1,
        "metadata.recoveryLeaseUntil": 1,
      },
    }
  );
};

const runRecoveryCycle = async () => {
  if (cycleRunning) return;
  cycleRunning = true;

  try {
    for (let index = 0; index < MAX_TRANSACTIONS_PER_CYCLE; index += 1) {
      const now = new Date();
      const leaseToken = randomUUID();

      // Atomic claim. The lease prevents multiple AbuPay instances from
      // querying and settling the same pending purchase simultaneously.
      const transaction: any = await Transaction.findOneAndUpdate(
        {
          status: "PENDING",
          type: "DEBIT",
          category: "DATA",
          "metadata.provider": { $in: ["vtpass", "vtuagent", "bigisub"] },
          "metadata.isTest": { $in: [true, false] },
          $or: [
            {
              "metadata.provider": { $in: ["vtpass", "vtuagent"] },
              "metadata.providerRequestId": { $exists: true, $nin: ["", null] },
            },
            {
              "metadata.provider": "bigisub",
              "metadata.providerTransactionId": { $exists: true, $nin: ["", null] },
            },
          ],
          $and: [
            {
              // BigiSub requires at least 30 seconds between requery calls.
              // Customer-triggered requery uses the same lastRequeryAt field,
              // so neither path can bypass the provider's minimum interval.
              $or: [
                { "metadata.provider": { $in: ["vtpass", "vtuagent"] } },
                {
                  "metadata.provider": "bigisub",
                  $or: [
                    { "metadata.lastRequeryAt": { $exists: false } },
                    {
                      "metadata.lastRequeryAt": {
                        $lte: new Date(now.getTime() - 30_000),
                      },
                    },
                  ],
                },
              ],
            },
            {
              $or: [
                {
                  "metadata.providerSubmissionStartedAt": {
                    $lte: new Date(now.getTime() - 30_000),
                  },
                },
                {
                  "metadata.providerSubmissionStartedAt": { $exists: false },
                  createdAt: { $lte: new Date(now.getTime() - 120_000) },
                },
              ],
            },
            {
              $or: [
                { "metadata.recoveryLeaseUntil": { $exists: false } },
                { "metadata.recoveryLeaseUntil": { $lte: now } },
              ],
            },
            {
              $or: [
                { "metadata.nextRequeryAt": { $exists: false } },
                { "metadata.nextRequeryAt": { $lte: now } },
              ],
            },
          ],
        },
        {
          $set: {
            "metadata.recoveryLeaseToken": leaseToken,
            "metadata.recoveryLeaseUntil": new Date(
              now.getTime() + RECOVERY_LEASE_MS
            ),
            "metadata.lastRequeryAt": now,
          },
          $inc: { "metadata.requeryAttempts": 1 },
        },
        { new: true, sort: { createdAt: 1 } }
      );

      if (!transaction) break;

      const attempts = Number(transaction.metadata?.requeryAttempts || 1);
      const providerName = String(transaction.metadata?.provider || "")
        .trim()
        .toLowerCase();
      const providerRequestId = String(
        providerName === "bigisub"
          ? transaction.metadata?.providerTransactionId || ""
          : transaction.metadata?.providerRequestId || ""
      ).trim();

      try {
        const provider = getProvider(providerName);
        if (!provider?.checkDataTransactionStatus || !providerRequestId) {
          await releaseRecoveryLease(
            transaction._id,
            leaseToken,
            attempts
          );
          continue;
        }

        const providerResult = await provider.checkDataTransactionStatus(
          providerRequestId
        );

        if (
          providerResult.status === "SUCCESS" ||
          providerResult.status === "FAILED"
        ) {
          const settlement = await settleHistoricalDataPurchase({
            originalTransaction: transaction,
            userId: String(transaction.user),
            outcome: providerResult.status,
            providerResponse: providerResult,
          });

          if (
            settlement.status === "SUCCESS" ||
            settlement.status === "FAILED"
          ) {
            await Transaction.updateOne(
              { _id: transaction._id, status: settlement.status },
              {
                $unset: {
                  "metadata.recoveryLeaseToken": 1,
                  "metadata.recoveryLeaseUntil": 1,
                  "metadata.nextRequeryAt": 1,
                },
              }
            );
            continue;
          }
        }

        await releaseRecoveryLease(
          transaction._id,
          leaseToken,
          attempts
        );
      } catch (error: any) {
        console.error(
          "DATA PENDING RECOVERY ERROR:",
          String(transaction.reference || transaction._id),
          error?.message || "Unknown recovery error"
        );
        await releaseRecoveryLease(
          transaction._id,
          leaseToken,
          attempts
        );
      }
    }
  } catch (error: any) {
    console.error(
      "DATA PENDING RECOVERY CYCLE ERROR:",
      error?.message || "Unknown recovery cycle error"
    );
  } finally {
    cycleRunning = false;
  }
};

export const startDataPendingRecoveryWorker = () => {
  const interval = setInterval(() => {
    void runRecoveryCycle();
  }, RECOVERY_INTERVAL_MS);

  // Do not block process shutdown solely for this background worker.
  interval.unref();
  const initialRun = setTimeout(() => {
    void runRecoveryCycle();
  }, 15_000);
  initialRun.unref();

  return interval;
};
