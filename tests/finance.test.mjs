import test from "node:test";
import assert from "node:assert/strict";
import {
  createInitialState,
  categorize,
  parseStatement,
  getFinancialSnapshot,
  analyzeSpending,
  getRecurring,
  budgetCheck,
  goalImpact,
  monthlySummary,
  guardrailCheck,
  simulateDecision,
} from "../lib/finance.mjs";

const state = createInitialState();

test("seeded ledger is deterministic and realistic", () => {
  const s = getFinancialSnapshot(state);
  assert.ok(s.transactionCount > 100);
  assert.equal(s.cash, 126500);
  assert.equal(s.cardDebt, 182000);
  assert.equal(s.monthlyTrend.length, 3);
  assert.ok(s.avgMonthlySpend > 100000 && s.avgMonthlySpend < 160000);
});

test("auto-categorization maps merchants to categories", () => {
  assert.equal(categorize("Swiggy"), "Food & Dining");
  assert.equal(categorize("Spotify Premium"), "Subscriptions");
  assert.equal(categorize("Unknown Merchant XYZ"), "Other");
});

test("CSV statement parser normalizes rows and skips invalid", () => {
  const csv = "date,merchant,amount\n2026-12-22,BigBasket,-1850\n22/12/2026,Swiggy,-340\nbad,row,xx\n";
  const { rows, skipped } = parseStatement(csv);
  assert.equal(rows.length, 2);
  assert.equal(skipped, 1);
  assert.equal(rows[0].date, "2026-12-22");
  assert.equal(rows[0].category, "Groceries");
  assert.equal(rows[0].type, "debit");
});

test("spending analysis detects category leader and anomalies", () => {
  const a = analyzeSpending(state, { months: 3 });
  assert.ok(a.total > 0);
  assert.equal(a.categories[0].amount, Math.max(...a.categories.map((c) => c.amount)));
  assert.ok(a.anomalies.some((x) => x.merchant.includes("Croma")));
});

test("recurring payments and subscriptions are identified", () => {
  const r = getRecurring(state);
  assert.ok(r.recurring.length >= 8);
  assert.ok(r.subscriptions.length >= 3);
  assert.ok(r.monthlyTotal > 0);
  assert.ok(r.upcoming.every((x) => x.daysUntilDue <= 30));
});

test("budget comparison flags overruns", () => {
  const b = budgetCheck(state);
  assert.ok(b.lines.length >= 6);
  assert.ok(b.overCount >= 1);
  assert.ok(b.committedPct > 0);
});

test("goal impact evaluates feasibility against surplus", () => {
  const g = goalImpact(state);
  assert.equal(g.goals.length, 3);
  assert.ok(g.goals.every((x) => x.monthsNeeded > 0));
  assert.equal(g.atRiskCount, g.goals.filter((x) => !x.onTrack).length);
});

test("monthly summary has observations and action items", () => {
  const m = monthlySummary(state);
  assert.ok(m.observations.length >= 4);
  assert.ok(m.actionItems.length >= 2);
  assert.ok(m.net !== 0);
});

test("simulation rejects ₹6L purchase and rewards prepayment", () => {
  const buy = simulateDecision(state, { type: "purchase", amount: 600000, months: 12 });
  assert.equal(buy.feasible, false);
  assert.ok(buy.minCash < 0);
  const prepay = simulateDecision(state, { type: "prepay_debt", amount: 50000, months: 12 });
  assert.equal(prepay.feasible, true);
  assert.ok(prepay.interestSaved > 0);
});

test("guardrails flag emergency fund, APR debt, thin surplus", () => {
  const g = guardrailCheck(state);
  assert.equal(g.healthy, false);
  assert.deepEqual(g.flags.map((f) => f.id).sort(), ["emergency-fund", "high-apr-debt", "savings-rate"]);
});
