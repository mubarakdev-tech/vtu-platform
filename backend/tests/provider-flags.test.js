const test = require("node:test");
const assert = require("node:assert/strict");

const {
  isExplicitlyDisabled,
  isExplicitlyInactive,
} = require("../dist/utils/provider-flags.js");

test("disabled flags recognise boolean, numeric and string true values", () => {
  for (const value of [true, 1, "true", "TRUE", "  true  ", "1"]) {
    assert.equal(isExplicitlyDisabled(value), true, String(value));
  }
});

test("disabled flags do not treat false-like or missing values as disabled", () => {
  for (const value of [false, 0, "false", "FALSE", "  false  ", "0", undefined, null, "unknown"]) {
    assert.equal(isExplicitlyDisabled(value), false, String(value));
  }
});

test("inactive flags recognise boolean, numeric and string false values", () => {
  for (const value of [false, 0, "false", "FALSE", "  false  ", "0"]) {
    assert.equal(isExplicitlyInactive(value), true, String(value));
  }
});

test("inactive flags do not treat active-like or missing values as inactive", () => {
  for (const value of [true, 1, "true", "TRUE", "1", undefined, null, "unknown"]) {
    assert.equal(isExplicitlyInactive(value), false, String(value));
  }
});
