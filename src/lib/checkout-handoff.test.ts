import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCheckoutSnapshot } from "./checkout-handoff";
import type { AuditReport } from "./types";

function report(): AuditReport {
  return {
    subscriptions: [
      {
        id: "1",
        name: "Netflix",
        normalizedName: "netflix",
        amount: 59.99,
        currency: "SAR",
        frequency: "monthly",
        monthlyEquivalent: 59.99,
        yearlyEquivalent: 719.88,
        monthlySar: 59.99,
        occurrences: 3,
        lastCharge: "2026-01-01",
        firstCharge: "2025-11-01",
        status: "investigate",
        confidence: "confirmed",
        transactions: [],
      },
    ],
    totalMonthly: 59.99,
    totalYearly: 719.88,
    potentialMonthlySavings: 0,
    potentialYearlySavings: 0,
    analyzedTransactions: 3,
    dateRange: { from: "2025-11-01", to: "2026-01-01" },
  };
}

describe("parseCheckoutSnapshot", () => {
  it("keeps a saved teaser and drops junk", () => {
    const raw = JSON.stringify({
      report: report(),
      spending: null,
      engine: "local",
      failed: ["statement.pdf", 12],
    });
    const snap = parseCheckoutSnapshot(raw);
    assert.equal(snap?.engine, "local");
    assert.equal(snap?.report.subscriptions[0]?.name, "Netflix");
    assert.deepEqual(snap?.failed, ["statement.pdf"]);
  });

  it("rejects a snapshot with no subscriptions array", () => {
    assert.equal(parseCheckoutSnapshot('{"engine":"local"}'), null);
    assert.equal(parseCheckoutSnapshot("not-json"), null);
  });
});
