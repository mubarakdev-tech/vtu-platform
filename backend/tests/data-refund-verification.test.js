const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateDataRefundRecords,
} = require("../dist/services/data-refund-verification.js");

const original = {
  _id: "original-transaction-123",
  reference: "DATA-REF-123",
  amount: 450,
};

const userId = "user-123";

function makeRefundTransaction() {
  return {
    type: "CREDIT",
    category: "REFUND",
    status: "SUCCESS",
    user: userId,
    amount: 450,
    balanceAfter: 1000,
    metadata: {
      refundProcessed: true,
      originalTransaction: original.reference,
    },
  };
}

function makeRefundLedger() {
  return {
    type: "EXPENSE",
    category: "REFUND",
    service: "DATA",
    user: userId,
    transaction: original._id,
    amount: 450,
    metadata: {
      refundProcessed: true,
      originalTransaction: original.reference,
    },
  };
}

function validate(transaction, ledger, source = original) {
  return validateDataRefundRecords(
    source,
    userId,
    transaction,
    ledger
  );
}

test("accepts a complete, matching refund transaction and ledger pair", () => {
  const result = validate(makeRefundTransaction(), makeRefundLedger());

  assert.equal(result.hasAny, true);
  assert.equal(result.valid, true);
});

test("rejects when both refund records are missing", () => {
  const result = validate(null, null);

  assert.equal(result.hasAny, false);
  assert.equal(result.valid, false);
});

test("rejects when only the refund transaction exists", () => {
  const result = validate(makeRefundTransaction(), null);

  assert.equal(result.hasAny, true);
  assert.equal(result.valid, false);
});

test("rejects when only the refund ledger exists", () => {
  const result = validate(null, makeRefundLedger());

  assert.equal(result.hasAny, true);
  assert.equal(result.valid, false);
});

const transactionMutations = [
  ["wrong type", (r) => { r.type = "DEBIT"; }],
  ["wrong category", (r) => { r.category = "AIRTIME"; }],
  ["wrong status", (r) => { r.status = "PENDING"; }],
  ["wrong user", (r) => { r.user = "another-user"; }],
  ["wrong amount", (r) => { r.amount = 449; }],
  ["missing refund marker", (r) => { r.metadata.refundProcessed = false; }],
  ["wrong original reference", (r) => { r.metadata.originalTransaction = "OTHER-REF"; }],
];

for (const [description, mutate] of transactionMutations) {
  test(`rejects refund transaction with ${description}`, () => {
    const transaction = makeRefundTransaction();
    mutate(transaction);

    assert.equal(
      validate(transaction, makeRefundLedger()).valid,
      false
    );
  });
}

const ledgerMutations = [
  ["wrong type", (r) => { r.type = "INCOME"; }],
  ["wrong category", (r) => { r.category = "DATA"; }],
  ["wrong service", (r) => { r.service = "AIRTIME"; }],
  ["wrong user", (r) => { r.user = "another-user"; }],
  ["wrong original transaction ID", (r) => { r.transaction = "OTHER-ID"; }],
  ["wrong amount", (r) => { r.amount = 449; }],
  ["missing refund marker", (r) => { r.metadata.refundProcessed = false; }],
  ["wrong original reference", (r) => { r.metadata.originalTransaction = "OTHER-REF"; }],
];

for (const [description, mutate] of ledgerMutations) {
  test(`rejects refund ledger with ${description}`, () => {
    const ledger = makeRefundLedger();
    mutate(ledger);

    assert.equal(
      validate(makeRefundTransaction(), ledger).valid,
      false
    );
  });
}

test("rejects a zero original refund amount", () => {
  assert.equal(
    validate(makeRefundTransaction(), makeRefundLedger(), {
      ...original,
      amount: 0,
    }).valid,
    false
  );
});

test("rejects a negative original refund amount", () => {
  assert.equal(
    validate(makeRefundTransaction(), makeRefundLedger(), {
      ...original,
      amount: -450,
    }).valid,
    false
  );
});

test("rejects a non-numeric original refund amount", () => {
  assert.equal(
    validate(makeRefundTransaction(), makeRefundLedger(), {
      ...original,
      amount: "invalid",
    }).valid,
    false
  );
});