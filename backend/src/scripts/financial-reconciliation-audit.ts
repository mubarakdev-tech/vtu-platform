import mongoose from "mongoose";
import env from "../config/env";
import Transaction from "../models/transaction.model";
import FinancialLedger from "../models/financialLedger.model";
import User from "../models/user.model";
import Wallet from "../models/wallet.model";

const START_DATE = new Date("2026-10-11T23:00:00.000Z"); // 12 Oct 2026, 00:00 Lagos time
const EXPECTED_DATABASE = "vtu-platform";
const id = (value: any): string => value?.toString() || "";

// Reject null, undefined, empty strings and whitespace-only strings.
// Explicit numeric zero remains valid.
const numericValue = (value: any): number | null => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

const hasNumericValue = (value: any): boolean =>
  numericValue(value) !== null;

const moneyEqual = (a: any, b: any): boolean => {
  const numericA = numericValue(a);
  const numericB = numericValue(b);

  return (
    numericA !== null &&
    numericB !== null &&
    Math.abs(numericA - numericB) < 0.005
  );
};

async function runAudit() {
  let connected = false;

  try {
    console.log("\nABUPAY FINANCIAL RECONCILIATION AUDIT");
    console.log("READ-ONLY MODE");
    console.log("Period starts: 12 October 2026 (Lagos time)");
    console.log("Connecting to database...\n");

    await mongoose.connect(env.MONGO_URI);
    connected = true;

    const databaseName = mongoose.connection.db?.databaseName;

    if (databaseName !== EXPECTED_DATABASE) {
      throw new Error(
        `SAFETY STOP: Expected ${EXPECTED_DATABASE}, connected database is ${databaseName || "unknown"}.`
      );
    }

    console.log(`Database confirmed: ${databaseName}`);

    // Read-only retrieval. All date and test classifications are applied below.
    const [allTransactions, allLedgers, users, wallets] = await Promise.all([
      Transaction.find({}).lean(),
      FinancialLedger.find({}).lean(),
      User.find({}).select("_id isTest").lean(),
      Wallet.find({}).lean(),
    ]);

    const userTestMap = new Map(
      users.map((u: any) => [id(u._id), u.isTest === true])
    );

    const transactionTest = (tx: any): boolean =>
      tx.metadata?.isTest === true ||
      userTestMap.get(id(tx.user)) === true;

    const periodTransactions = allTransactions.filter(
      (tx: any) =>
        tx.createdAt &&
        new Date(tx.createdAt) >= START_DATE
    );

    const periodTransactionIds = new Set(
      periodTransactions.map((tx: any) => id(tx._id))
    );

    const transactionTestMap = new Map(
      allTransactions.map((tx: any) => [
        id(tx._id),
        transactionTest(tx),
      ])
    );

    const productionTransactions = periodTransactions.filter(
      (tx: any) => !transactionTest(tx)
    );

    const ledgerTest = (entry: any): boolean =>
      entry.metadata?.isTest === true ||
      userTestMap.get(id(entry.user)) === true ||
      transactionTestMap.get(id(entry.transaction)) === true;

    // Include period ledger entries and all ledger entries linked to period transactions.
    const periodLedgers = allLedgers.filter((entry: any) =>
      (entry.createdAt && new Date(entry.createdAt) >= START_DATE) ||
      periodTransactionIds.has(id(entry.transaction))
    );

    const productionLedgers = periodLedgers.filter(
      (entry: any) => !ledgerTest(entry)
    );

    const linkedLedgers = new Map<string, any[]>();

    for (const entry of productionLedgers) {
      const transactionId = id(entry.transaction);
      if (!transactionId) continue;

      const existing = linkedLedgers.get(transactionId) || [];
      existing.push(entry);
      linkedLedgers.set(transactionId, existing);
    }

    // Successful airtime and data purchases.
    const serviceTransactions = productionTransactions.filter(
      (tx: any) =>
        tx.type === "DEBIT" &&
        tx.status === "SUCCESS" &&
        ["AIRTIME", "DATA"].includes(tx.category)
    );

    const sales = {
      AIRTIME: { total: 0, matched: 0, missing: 0, amountMismatch: 0 },
      DATA: { total: 0, matched: 0, missing: 0, amountMismatch: 0 },
    };

    const missingSales: string[] = [];
    const mismatchedSales: string[] = [];
    const missingProviderCosts: string[] = [];

    for (const tx of serviceTransactions) {
      const category =
        tx.category === "AIRTIME" ? "AIRTIME_SALE" : "DATA_SALE";
      const linked = linkedLedgers.get(id(tx._id)) || [];
      const matchingSales = linked.filter(
        (entry) =>
          entry.category === category &&
          id(entry.user) === id(tx.user)
      );

      const key = tx.category as "AIRTIME" | "DATA";
      sales[key].total++;

      if (matchingSales.length === 0) {
        sales[key].missing++;
        missingSales.push(id(tx._id));
        missingProviderCosts.push(`Sale missing: ${id(tx._id)}`);
        continue;
      }

      sales[key].matched++;
      const sale = matchingSales[0];

      if (!moneyEqual(sale.amount, tx.amount)) {
        sales[key].amountMismatch++;
        mismatchedSales.push(id(tx._id));
      }

      const providerCostEntries = linked.filter(
        (entry) => entry.category === "PROVIDER_COST"
      );

      const saleCostValue = numericValue(sale.providerCost);
      const saleCostKnown =
        saleCostValue !== null && saleCostValue >= 0;

      const metadataCostValue = numericValue(tx.metadata?.providerCost);
      const metadataCostKnown =
        tx.metadata?.providerCostKnown === true &&
        metadataCostValue !== null &&
        metadataCostValue >= 0;

      const metadataCostPresent =
        metadataCostValue !== null && metadataCostValue >= 0;

      const ledgerCostKnown = providerCostEntries.some((entry) => {
        const amount = numericValue(entry.amount);
        return amount !== null && amount >= 0;
      });

      if (
        !saleCostKnown &&
        !metadataCostKnown &&
        !metadataCostPresent &&
        !ledgerCostKnown
      ) {
        missingProviderCosts.push(id(tx._id));
      }
    }

    // Refund reconciliation. Refund ledger entries may link to the original purchase.
    const refunds = productionTransactions.filter(
      (tx: any) =>
        tx.category === "REFUND" &&
        tx.type === "CREDIT" &&
        tx.status === "SUCCESS"
    );

    let refundMatched = 0;
    let refundAmountMismatch = 0;
    const missingRefunds: string[] = [];
    const mismatchedRefunds: string[] = [];

    for (const tx of refunds) {
      const originalId = id(
        tx.metadata?.originalTransaction ??
        tx.metadata?.originalTransactionId
      );

      const candidates = [
        ...(linkedLedgers.get(id(tx._id)) || []),
        ...(originalId ? linkedLedgers.get(originalId) || [] : []),
      ];

      const refundEntries = candidates.filter(
        (entry) =>
          entry.category === "REFUND" &&
          id(entry.user) === id(tx.user)
      );

      if (refundEntries.length === 0) {
        missingRefunds.push(id(tx._id));
        continue;
      }

      const amountMatch =
        refundEntries.length === 1 &&
        moneyEqual(refundEntries[0].amount, tx.amount);

      if (amountMatch) {
        refundMatched++;
      } else {
        refundAmountMismatch++;
        mismatchedRefunds.push(id(tx._id));
      }
    }

    // Duplicate references within the reconciliation period.
    const referenceCounts = new Map<string, number>();

    for (const entry of productionLedgers) {
      if (!entry.reference) continue;
      const reference = String(entry.reference);
      referenceCounts.set(
        reference,
        (referenceCounts.get(reference) || 0) + 1
      );
    }

    const duplicateReferences = [...referenceCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([reference, count]) => ({ reference, count }));

    // Paystack funding and actual fee comparison.
    const fundingTransactions = productionTransactions.filter(
      (tx: any) =>
        tx.type === "CREDIT" &&
        tx.category === "WALLET_FUNDING" &&
        tx.status === "SUCCESS"
    );

    const paystackFees = productionLedgers.filter(
      (entry: any) => entry.category === "PAYSTACK_FEE"
    );

    let fundingWithMatchingFee = 0;
    let fundingWithFeeMismatch = 0;
    let fundingWithUnknownActualFee = 0;
    let fundingWithoutRequiredFee = 0;

    const fundingWithoutFee: string[] = [];
    const feeMismatches: string[] = [];
    const matchedFeeIds = new Set<string>();

    for (const tx of fundingTransactions) {
      const gatewayReference = String(tx.gatewayReference || "");
      const expectedReference = gatewayReference
        ? `PAYSTACK_FEE:${gatewayReference}`
        : "";

      const candidates = paystackFees.filter(
        (entry: any) =>
          id(entry.transaction) === id(tx._id) ||
          (expectedReference && entry.reference === expectedReference)
      );

      // wallet.controller.ts stores the original Paystack transaction in
      // paystackData, and also stores paystackFees as transaction.fees || 0.
      // Therefore, a standalone paystackFees value of zero is ambiguous:
      // it may be a genuine zero fee or a fallback for a missing fee field.
      // Treat zero as verified only when the original Paystack response
      // explicitly contains the fees field.
      const paystackData = tx.metadata?.paystackData;
      const originalFeeFieldPresent =
        paystackData !== null &&
        typeof paystackData === "object" &&
        Object.prototype.hasOwnProperty.call(paystackData, "fees");

      const rawActualFee = originalFeeFieldPresent
        ? paystackData.fees
        : tx.metadata?.paystackFees;

      const actualFeeKobo = numericValue(rawActualFee);
      const ambiguousFallbackZero =
        !originalFeeFieldPresent && actualFeeKobo === 0;

      const actualFeeKnown =
        !ambiguousFallbackZero &&
        actualFeeKobo !== null &&
        Number.isSafeInteger(actualFeeKobo) &&
        actualFeeKobo >= 0;

      for (const entry of candidates) {
        matchedFeeIds.add(id(entry._id));
      }

      if (!actualFeeKnown) {
        fundingWithUnknownActualFee++;
        continue;
      }

      if (actualFeeKobo === 0) {
        if (candidates.length > 0) {
          fundingWithFeeMismatch++;
          feeMismatches.push(id(tx._id));
        } else {
          fundingWithMatchingFee++;
        }
        continue;
      }

      if (candidates.length === 0) {
        fundingWithoutRequiredFee++;
        fundingWithoutFee.push(id(tx._id));
        continue;
      }

      const expectedFeeNaira = actualFeeKobo / 100;
      const amountMatch = candidates.some(
        (entry: any) =>
          moneyEqual(entry.amount, expectedFeeNaira) &&
          moneyEqual(entry.metadata?.feeKobo, actualFeeKobo) &&
          id(entry.user) === id(tx.user)
      );

      if (amountMatch && candidates.length === 1) {
        fundingWithMatchingFee++;
      } else {
        fundingWithFeeMismatch++;
        feeMismatches.push(id(tx._id));
      }
    }

    const unmatchedFeeEntries = paystackFees.filter(
      (entry: any) => !matchedFeeIds.has(id(entry._id))
    );

    // Test record counts are informational; they are excluded from production totals.
    const testAccounts = users.filter(
      (u: any) => u.isTest === true
    ).length;

    const periodTestTransactions = periodTransactions.filter(
      (tx: any) => transactionTest(tx)
    );

    const periodTestLedgers = periodLedgers.filter(
      (entry: any) => ledgerTest(entry)
    );

    // Read-only wallet balance reconciliation for the audit period.
    // Pending debits are included because the wallet has already been debited.
    const periodWalletTransactions = productionTransactions.filter(
      (tx: any) =>
        tx.user &&
        (tx.type === "CREDIT" || tx.type === "DEBIT")
    );

    const walletTransactionsByUser = new Map<string, any[]>();

    for (const tx of periodWalletTransactions) {
      const userId = id(tx.user);
      const existing = walletTransactionsByUser.get(userId) || [];
      existing.push(tx);
      walletTransactionsByUser.set(userId, existing);
    }

    const walletByUser = new Map(
      wallets.map((wallet: any) => [id(wallet.user), wallet])
    );

    let transactionsMissingBalanceSnapshots = 0;
    let transactionSnapshotArithmeticMismatches = 0;
    let transactionSnapshotContinuityMismatches = 0;
    let currentBalanceMismatches = 0;
    let latestTransactionMissingSnapshot = 0;
    let walletsWithoutPeriodTransactions = 0;
    let nonzeroWalletsWithoutPeriodTransactions = 0;
    let usersWithPeriodTransactionsMissingWallet = 0;
    let productionWalletsChecked = 0;
    let testWalletsExcluded = 0;

    for (const tx of periodWalletTransactions) {
      const hasSnapshots =
        hasNumericValue(tx.balanceBefore) &&
        hasNumericValue(tx.balanceAfter) &&
        hasNumericValue(tx.amount);

      if (!hasSnapshots) {
        transactionsMissingBalanceSnapshots++;
        continue;
      }

      const balanceBefore = numericValue(tx.balanceBefore)!;
      const amount = numericValue(tx.amount)!;
      const expectedAfter =
        tx.type === "CREDIT"
          ? balanceBefore + amount
          : balanceBefore - amount;

      if (!moneyEqual(tx.balanceAfter, expectedAfter)) {
        transactionSnapshotArithmeticMismatches++;
      }
    }

    for (const [, userTransactions] of walletTransactionsByUser) {
      userTransactions.sort((a: any, b: any) => {
        const dateDifference =
          new Date(a.createdAt).getTime() -
          new Date(b.createdAt).getTime();

        return dateDifference || id(a._id).localeCompare(id(b._id));
      });

      let previousBalanceAfter: number | null = null;
      let previousHadSnapshot = false;

      for (const tx of userTransactions) {
        const hasSnapshots =
          hasNumericValue(tx.balanceBefore) &&
          hasNumericValue(tx.balanceAfter);

        if (!hasSnapshots) {
          previousBalanceAfter = null;
          previousHadSnapshot = false;
          continue;
        }

        if (
          previousHadSnapshot &&
          previousBalanceAfter !== null &&
          !moneyEqual(tx.balanceBefore, previousBalanceAfter)
        ) {
          transactionSnapshotContinuityMismatches++;
        }

        previousBalanceAfter = numericValue(tx.balanceAfter)!;
        previousHadSnapshot = true;
      }
    }

    for (const wallet of wallets) {
      const walletUserId = id(wallet.user);

      if (userTestMap.get(walletUserId) === true) {
        testWalletsExcluded++;
        continue;
      }

      const userTransactions =
        walletTransactionsByUser.get(walletUserId) || [];

      if (userTransactions.length === 0) {
        walletsWithoutPeriodTransactions++;

        if (
          hasNumericValue(wallet.balance) &&
          !moneyEqual(wallet.balance, 0)
        ) {
          nonzeroWalletsWithoutPeriodTransactions++;
        }

        continue;
      }

      productionWalletsChecked++;

      const latestTransaction = [...userTransactions].sort(
        (a: any, b: any) => {
          const dateDifference =
            new Date(b.createdAt).getTime() -
            new Date(a.createdAt).getTime();

          return dateDifference || id(b._id).localeCompare(id(a._id));
        }
      )[0];

      if (!hasNumericValue(latestTransaction.balanceAfter)) {
        latestTransactionMissingSnapshot++;
        continue;
      }

      if (
        !hasNumericValue(wallet.balance) ||
        !moneyEqual(wallet.balance, latestTransaction.balanceAfter)
      ) {
        currentBalanceMismatches++;
      }
    }

    for (const userId of walletTransactionsByUser.keys()) {
      if (!walletByUser.has(userId)) {
        usersWithPeriodTransactionsMissingWallet++;
      }
    }

    // End of read-only wallet balance reconciliation.
    // Read-only diagnostics: no customer names, emails, phone numbers or references.
    const walletTransactionDiagnostics = periodWalletTransactions.map(
      (tx: any) => ({
        customerId: `...${id(tx.user).slice(-6)}`,
        date: tx.createdAt ? new Date(tx.createdAt).toISOString() : null,
        type: tx.type,
        category: tx.category,
        status: tx.status,
        amount: tx.amount,
        balanceBefore: tx.balanceBefore ?? null,
        balanceAfter: tx.balanceAfter ?? null,
        hasCompleteSnapshots:
          hasNumericValue(tx.balanceBefore) &&
          hasNumericValue(tx.balanceAfter),
        currentWalletBalance:
          walletByUser.get(id(tx.user))?.balance ?? null,
      })
    );

    const nonzeroWalletsWithoutPeriodTransaction = wallets
      .filter((wallet: any) => {
        const userId = id(wallet.user);
        return (
          userTestMap.get(userId) !== true &&
          !(walletTransactionsByUser.get(userId) || []).length &&
          hasNumericValue(wallet.balance) &&
          !moneyEqual(wallet.balance, 0)
        );
      })
      .map((wallet: any) => ({
        user: wallet.user,
        customerId: `...${id(wallet.user).slice(-6)}`,
        balance: wallet.balance,
        walletCreatedAt: wallet.createdAt
          ? new Date(wallet.createdAt).toISOString()
          : null,
        walletUpdatedAt: wallet.updatedAt
          ? new Date(wallet.updatedAt).toISOString()
          : null,
      }));
    const relevantWalletUserIds = new Set<string>([
      ...walletTransactionsByUser.keys(),
      ...nonzeroWalletsWithoutPeriodTransaction.map(
        (wallet: any) => id(wallet.user)
      ),
    ]);

    const relevantWalletHistory = [...relevantWalletUserIds].map(
      (userId) => ({
        customerId: `...${userId.slice(-6)}`,
        currentWalletBalance:
          walletByUser.get(userId)?.balance ?? null,
        transactions: allTransactions
          .filter(
            (tx: any) =>
              id(tx.user) === userId &&
              !transactionTest(tx)
          )
          .sort(
            (a: any, b: any) =>
              new Date(a.createdAt).getTime() -
              new Date(b.createdAt).getTime()
          )
          .map((tx: any) => ({
            date: tx.createdAt
              ? new Date(tx.createdAt).toISOString()
              : null,
            type: tx.type,
            category: tx.category,
            status: tx.status,
            amount: tx.amount,
            balanceBefore: tx.balanceBefore ?? null,
            balanceAfter: tx.balanceAfter ?? null,
            isTest: tx.metadata?.isTest === true,
            refundProcessed: tx.metadata?.refundProcessed === true,
            refundAmount: tx.metadata?.refundAmount ?? null,
            originalTransactionPresent: Boolean(
              tx.metadata?.originalTransaction ||
              tx.metadata?.originalTransactionId
            ),
            purchaseStatus: tx.metadata?.purchaseStatus ?? null,
          })),
      })
    );
    const report = {
      mode: "READ ONLY",
      database: databaseName,
      period: {
        start: "2026-10-12T00:00:00+01:00",
        end: "Current database records",
        timezone: "Africa/Lagos",
      },
      records: {
        allTransactionsRead: allTransactions.length,
        allLedgerEntriesRead: allLedgers.length,
        usersRead: users.length,
        transactionsInPeriod: periodTransactions.length,
        productionTransactions: productionTransactions.length,
        ledgerEntriesInPeriodOrLinked: periodLedgers.length,
        productionLedgerEntries: productionLedgers.length,
      },
      walletDiagnostics: {
        relevantWalletHistory,
        periodTransactions: walletTransactionDiagnostics,
        nonzeroWalletsWithoutPeriodTransactions:
          nonzeroWalletsWithoutPeriodTransaction,
      },
      walletBalances: {
        periodWalletTransactions: periodWalletTransactions.length,
        productionWalletsChecked,
        testWalletsExcluded,
        transactionsMissingBalanceSnapshots,
        transactionSnapshotArithmeticMismatches,
        transactionSnapshotContinuityMismatches,
        currentBalanceMismatches,
        latestTransactionMissingSnapshot,
        walletsWithoutPeriodTransactions,
        nonzeroWalletsWithoutPeriodTransactions,
        usersWithPeriodTransactionsMissingWallet,
        note: "Current balances are compared with the latest recorded wallet transaction since 12 October 2026. Wallets without a transaction in this period are not independently reconciled. No wallet balances are modified.",
      },
      serviceSales: sales,
      salesAmountMismatches: mismatchedSales,
      providerCosts: {
        eligiblePurchases: serviceTransactions.length,
        missingOrUnknown: missingProviderCosts.length,
        references: missingProviderCosts,
      },
      refunds: {
        successfulRefundTransactions: refunds.length,
        matchedAmountAndUser: refundMatched,
        missingLedger: missingRefunds.length,
        amountMismatch: refundAmountMismatch,
        missingReferences: missingRefunds,
        mismatchedReferences: mismatchedRefunds,
      },
      duplicateLedgerReferences: duplicateReferences,
      walletFunding: {
        successfulFundingTransactions: fundingTransactions.length,
        paystackFeeEntries: paystackFees.length,
        matchingActualFees: fundingWithMatchingFee,
        missingRequiredFeeEntries: fundingWithoutRequiredFee,
        unknownActualFees: fundingWithUnknownActualFee,
        feeMismatchesOrDuplicates: fundingWithFeeMismatch,
        missingFundingReferences: fundingWithoutFee,
        mismatchedFundingReferences: feeMismatches,
        unmatchedFeeEntries: unmatchedFeeEntries.length,
        unmatchedFeeReferences: unmatchedFeeEntries.map(
          (entry: any) => String(entry.reference || entry._id)
        ),
        note: "Actual Paystack fee is compared with the fee ledger amount and feeKobo metadata. This does not independently prove the customer fee collection.",
      },
      testRecordsExcluded: {
        testAccounts,
        testTransactionsInPeriod: periodTestTransactions.length,
        testLedgersInPeriod: periodTestLedgers.length,
      },
      missingSales,
      limitations: [
        "Wallet balances without a transaction in the reconciliation period are not independently reconciled.",
        "Paystack fee comparison depends on actual fee data retained in the funding transaction metadata.",
        "Historical test activity is excluded only where test-account or transaction metadata identifies it.",
        "Refund matching uses the original transaction reference when available; exceptions require manual review.",
      ],
    };

    console.log("\n========== AUDIT REPORT ==========\n");
    console.log(JSON.stringify(report, null, 2));
    console.log("\n========== AUDIT COMPLETE ==========\n");
  } catch (error) {
    console.error("AUDIT FAILED:", error);
    process.exitCode = 1;
  } finally {
    if (connected) {
      await mongoose.disconnect();
      console.log("Database connection closed.");
    }
  }
}

runAudit();
