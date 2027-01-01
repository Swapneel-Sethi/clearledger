// FinPilot deterministic finance engine. All numbers come from this module.
// State = { transactions, budgets, goals, accounts } (per-session, no DB).

export const PERSONA = {
  name: "Aarav Mehta",
  age: 29,
  city: "Bengaluru",
  role: "Product Designer",
  monthlyNetIncome: 145000,
  essentialMonthly: 73200,
};

export const DEFAULT_BUDGETS = {
  Groceries: 12000,
  "Food & Dining": 10000,
  Transport: 6000,
  Shopping: 6000,
  Subscriptions: 3000,
  Health: 3000,
  Travel: 5000,
  Other: 5000,
};

export const DEFAULT_GOALS = [
  { id: "house", label: "House downpayment", target: 800000, saved: 340000, monthsLeft: 23, priority: "high" },
  { id: "goa", label: "Goa trip", target: 65000, saved: 22000, monthsLeft: 5, priority: "low" },
  { id: "health", label: "Parents' health buffer", target: 200000, saved: 95000, monthsLeft: 12, priority: "high" },
];

const DEFAULT_ACCOUNTS = [
  { name: "HDFC Salary", type: "checking", balance: 84500 },
  { name: "ICICI Savings", type: "savings", balance: 42000 },
  { name: "Axis Credit Card", type: "credit", balance: 182000, apr: 0.36, minDue: 9100 },
];

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES = [
  { label: "Groceries", merchants: ["BigBasket", "Blinkit", "Nature's Basket"], min: 900, max: 3200, days: [3, 12, 21, 27] },
  { label: "Food & Dining", merchants: ["Swiggy", "Zomato", "Third Wave Coffee", "Toit"], min: 280, max: 1500, days: [2, 6, 9, 14, 18, 23, 28] },
  { label: "Transport", merchants: ["Uber", "Rapido", "Metro", "Indian Oil"], min: 180, max: 1300, days: [4, 10, 16, 20, 25] },
  { label: "Shopping", merchants: ["Amazon", "Myntra", "Croma", "Decathlon"], min: 700, max: 4200, days: [8, 22] },
  { label: "Subscriptions", merchants: ["Spotify", "Netflix", "ChatGPT Plus", "iCloud"], min: 199, max: 1499, days: [5, 15, 26] },
  { label: "Health", merchants: ["Apollo Pharmacy", "Practo", "Cult.fit"], min: 400, max: 2200, days: [19] },
];

const SUBSCRIPTIONS = [
  { merchant: "Spotify", amount: 199, day: 5 },
  { merchant: "Netflix", amount: 649, day: 15 },
  { merchant: "ChatGPT Plus", amount: 1499, day: 26 },
];

function buildSeedTransactions() {
  const rand = mulberry32(27012027);
  const today = new Date("2027-01-01T12:00:00+05:30");
  const rows = [];
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  for (let d = 120; d >= 1; d--) {
    const date = new Date(today);
    date.setDate(date.getDate() - d);
    const iso = date.toISOString().slice(0, 10);
    const day = date.getDate();

    if (day === 1) {
      rows.push({ date: iso, merchant: "Design Studio Pvt Ltd", category: "Income", amount: 145000, type: "credit" });
      rows.push({ date: iso, merchant: "Society Rent", category: "Housing", amount: -42000, type: "debit" });
      rows.push({ date: iso, merchant: "SIP - Nifty 50", category: "Investments", amount: -15000, type: "debit" });
      rows.push({ date: iso, merchant: "SIP - Flexi Cap", category: "Investments", amount: -10000, type: "debit" });
      rows.push({ date: iso, merchant: "Parents", category: "Family", amount: -15000, type: "debit" });
    }
    if (day === 5) rows.push({ date: iso, merchant: "Axis Card AutoPay", category: "Debt", amount: -9100, type: "debit" });
    if (day === 7) rows.push({ date: iso, merchant: "EPFO", category: "Investments", amount: -12000, type: "debit" });

    for (const c of CATEGORIES) {
      if (!c.days.includes(day)) continue;
      const amount = Math.round((c.min + rand() * (c.max - c.min)) / 10) * 10;
      const merchant = pick(c.merchants);
      // Keep the random draws stable so the rest of the seed ledger does not change.
      if (c.label === "Subscriptions") continue;
      rows.push({ date: iso, merchant, category: c.label, amount: -amount, type: "debit" });
    }
    for (const s of SUBSCRIPTIONS) {
      if (day === s.day) rows.push({ date: iso, merchant: s.merchant, category: "Subscriptions", amount: -s.amount, type: "debit" });
    }
  }

  rows.push({ date: "2026-11-18", merchant: "Croma - Monitor + Stand", category: "Shopping", amount: -18400, type: "debit" });
  rows.push({ date: "2026-12-12", merchant: "Makemytrip - Weekend getaway", category: "Travel", amount: -9800, type: "debit" });
  rows.push({ date: "2026-12-20", merchant: "Freelance UI audit", category: "Income", amount: 18000, type: "credit" });
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

export const SEED_TRANSACTIONS = buildSeedTransactions();

export function createInitialState() {
  return {
    transactions: SEED_TRANSACTIONS.map((t) => ({ ...t })),
    budgets: { ...DEFAULT_BUDGETS },
    goals: DEFAULT_GOALS.map((g) => ({ ...g })),
    accounts: DEFAULT_ACCOUNTS.map((a) => ({ ...a })),
    importedAt: null,
  };
}

export const inr = (n) => {
  const sign = n < 0 ? "-" : "";
  return `${sign}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
};

const monthKey = (iso) => String(iso || "").slice(0, 7);

// Keyword-based auto-categorization for uploaded statements.
const RULES = [
  ["Groceries", /bigbasket|blinkit|grocery|supermarket|dmart|zepto|nature's basket/i],
  ["Food & Dining", /swiggy|zomato|restaurant|cafe|coffee|pizza|food|toit|dominos/i],
  ["Transport", /uber|rapido|metro|petrol|fuel|indian oil|ola|cab|irctc|railway/i],
  ["Subscriptions", /spotify|netflix|chatgpt|icloud|prime|subscription|adobe|notion|canva/i],
  ["Shopping", /amazon|myntra|croma|decathlon|flipkart|ajio|ikea|shop/i],
  ["Health", /apollo|pharmacy|practo|cult\.fit|hospital|clinic|medical|diagnostic/i],
  ["Travel", /makemytrip|goibibo|hotel|airbnb|airline|indigo|flight|trip/i],
  ["Housing", /rent|society|maintenance|electricity|water bill|broadband/i],
  ["Investments", /sip|epfo|mutual fund|ppf|nps|stocks|zerodha/i],
  ["Debt", /card autopay|emi|loan|credit card payment/i],
  ["Family", /parents|family|support|school fees/i],
  ["Income", /salary|payroll|freelance|client|refund|cashback/i],
];

export function categorize(merchant = "") {
  for (const [label, re] of RULES) if (re.test(merchant)) return label;
  return "Other";
}

// Parse CSV, TSV, JSON array, or "date merchant amount" text lines.
export function parseStatement(text = "") {
  const clean = String(text || "").trim();
  if (!clean) return { rows: [], skipped: 0 };
  const rows = [];
  let skipped = 0;

  const add = (date, merchant, amountRaw, category) => {
    const iso = toISODate(date);
    const amount = toAmount(amountRaw);
    if (!iso || amount === null || !merchant) { skipped++; return; }
    rows.push({
      date: iso,
      merchant: String(merchant).trim().slice(0, 80),
      category: category ? String(category).trim() : categorize(merchant),
      amount,
      type: amount >= 0 ? "credit" : "debit",
    });
  };

  if (clean.startsWith("[") || clean.startsWith("{")) {
    try {
      const parsed = JSON.parse(clean);
      const arr = Array.isArray(parsed) ? parsed : parsed.transactions || [];
      for (const r of arr) {
        add(r.date || r.timestamp, r.merchant || r.description || r.narration, r.amount, r.category);
      }
      return { rows: rows.sort((a, b) => a.date.localeCompare(b.date)), skipped };
    } catch {
      skipped++;
    }
  }

  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const delim = lines[0].includes("\t") ? "\t" : ",";
  const header = splitLine(lines[0], delim).map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const hasHeader = header.some((h) => ["date", "merchant", "description", "amount", "narration"].includes(h));

  const idx = (names) => header.findIndex((h) => names.includes(h));
  const iDate = idx(["date", "txndate", "transactiondate", "posteddate"]);
  const iMerch = idx(["merchant", "description", "narration", "particulars", "payee", "name"]);
  const iAmt = idx(["amount", "debit", "credit", "value", "inr"]);
  const iCat = idx(["category", "type", "tags"]);

  for (const line of hasHeader ? lines.slice(1) : lines) {
    if (hasHeader) {
      const cols = splitLine(line, delim);
      let amount = cols[iAmt];
      if (amount === undefined) { skipped++; continue; }
      add(cols[iDate], cols[iMerch], amount, iCat >= 0 ? cols[iCat] : "");
    } else {
      // Fallback: date merchant amount [category]
      const m = line.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\s+(.+?)\s+(-?[\d,]+(?:\.\d+)?)(?:\s+(.*))?$/);
      if (m) add(m[1], m[2], m[3], m[4]);
      else skipped++;
    }
  }
  return { rows: rows.sort((a, b) => a.date.localeCompare(b.date)), skipped };
}

function splitLine(line, delim) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { quoted = !quoted; continue; }
    if (ch === delim && !quoted) { out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function toISODate(v) {
  const s = String(v || "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (!m) return null;
  const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${yr}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function toAmount(v) {
  const s = String(v ?? "").replace(/[₹,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}

function completeMonths(txs, minDays = 20) {
  const byMonth = {};
  for (const t of txs) {
    const m = monthKey(t.date);
    (byMonth[m] ||= new Set()).add(t.date);
  }
  return Object.keys(byMonth).filter((m) => byMonth[m].size >= minDays).sort();
}

export function getFinancialSnapshot(state) {
  const txs = state.transactions;
  const months = completeMonths(txs);
  const last3 = months.slice(-3);
  const byMonth = last3.map((m) => {
    const rows = txs.filter((t) => monthKey(t.date) === m);
    const income = rows.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const spend = rows.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
    return { month: m, income, spend, net: income - spend };
  });
  const avgIncome = byMonth.length ? Math.round(byMonth.reduce((s, m) => s + m.income, 0) / byMonth.length) : 0;
  const avgSpend = byMonth.length ? Math.round(byMonth.reduce((s, m) => s + m.spend, 0) / byMonth.length) : 0;
  const fixedTotal = Object.values(state.budgets).reduce((s, v) => s + v, 0);
  const cash = state.accounts.filter((a) => a.type !== "credit").reduce((s, a) => s + a.balance, 0);
  const card = state.accounts.find((a) => a.type === "credit");
  const surplus = avgIncome - avgSpend;

  return {
    persona: PERSONA,
    accounts: state.accounts,
    cash,
    cardDebt: card?.balance || 0,
    cardApr: card?.apr || 0,
    cardMinDue: card?.minDue || 0,
    fixedMonthly: 96200,
    budgetTotal: fixedTotal,
    avgMonthlyIncome: avgIncome,
    avgMonthlySpend: avgSpend,
    avgMonthlySurplus: surplus,
    savingsRate: avgIncome ? Number(((surplus / avgIncome) * 100).toFixed(1)) : 0,
    emergencyMonths: Number((cash / PERSONA.essentialMonthly).toFixed(2)),
    essentialMonthly: PERSONA.essentialMonthly,
    goals: state.goals,
    monthlyTrend: byMonth,
    transactionCount: txs.length,
  };
}

export function analyzeSpending(state, { category = null, months = 3 } = {}) {
  const txs = state.transactions;
  const keys = [...new Set(txs.map((t) => monthKey(t.date)))].sort();
  const window = keys.slice(-Math.max(1, Math.min(12, months)));
  let rows = txs.filter((t) => window.includes(monthKey(t.date)) && t.amount < 0);
  if (category) rows = rows.filter((t) => t.category.toLowerCase() === category.toLowerCase());

  const byCategory = {};
  const byMerchant = {};
  for (const t of rows) {
    byCategory[t.category] = (byCategory[t.category] || 0) - t.amount;
    byMerchant[t.merchant] = (byMerchant[t.merchant] || 0) - t.amount;
  }
  const total = rows.reduce((s, t) => s - t.amount, 0);
  const monthlyAvg = Math.round(total / Math.max(1, window.length));
  const categories = Object.entries(byCategory)
    .map(([label, amount]) => ({ label, amount, share: total ? Number(((amount / total) * 100).toFixed(1)) : 0 }))
    .sort((a, b) => b.amount - a.amount);
  const topMerchants = Object.entries(byMerchant)
    .map(([merchant, amount]) => ({ merchant, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  const catStats = {};
  for (const r of rows) (catStats[r.category] ||= []).push(-r.amount);
  const anomalies = rows
    .filter((t) => {
      const arr = catStats[t.category] || [];
      if (arr.length < 4) return false;
      const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
      return -t.amount > mean * 2.5 && -t.amount >= 8000;
    })
    .map((t) => ({ date: t.date, merchant: t.merchant, category: t.category, amount: -t.amount }))
    .slice(0, 5);

  return { window, total, monthlyAvg, categories, topMerchants, anomalies, filteredCategory: category };
}

// Recurring payments + subscriptions with next due estimate and total committed.
export function getRecurring(state) {
  const txs = state.transactions.filter((t) => t.amount < 0);
  const groups = new Map();
  for (const t of txs) {
    const key = t.merchant.toLowerCase();
    const g = groups.get(key) || { merchant: t.merchant, category: t.category, entries: [] };
    g.entries.push({ date: t.date, amount: Math.round(-t.amount) });
    groups.set(key, g);
  }
  const today = "2027-01-01";
  const recurring = [...groups.values()]
    .map((g) => {
      const entries = g.entries.sort((a, b) => a.date.localeCompare(b.date));
      const months = [...new Set(entries.map((e) => monthKey(e.date)))];
      const amounts = [...new Set(entries.map((e) => e.amount))];
      const stableAmount = amounts.length === 1;
      // Same merchant + same amount in 2+ months, or same merchant in 3+ months.
      if (!((stableAmount && months.length >= 2) || months.length >= 3)) return null;
      const last = entries[entries.length - 1];
      const next = new Date(`${last.date}T12:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1);
      const nextDue = next.toISOString().slice(0, 10);
      return {
        merchant: g.merchant,
        category: g.category,
        amount: last.amount,
        variable: !stableAmount,
        occurrences: entries.length,
        lastDate: last.date,
        nextDue,
        daysUntilDue: Math.round((new Date(`${nextDue}T12:00:00Z`) - new Date(`${today}T12:00:00Z`)) / 86400000),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const subscriptions = recurring.filter((r) => r.category === "Subscriptions" || /spotify|netflix|chatgpt|icloud|prime|subscription/i.test(r.merchant));
  const monthlyTotal = recurring.reduce((s, r) => s + r.amount, 0);
  const upcoming = recurring.filter((r) => r.daysUntilDue <= 30);
  return { recurring, subscriptions, monthlyTotal, upcoming, upcomingTotal: upcoming.reduce((s, r) => s + r.amount, 0) };
}

// Compare actual category spend against user-defined monthly budgets.
export function budgetCheck(state, { months = 1 } = {}) {
  const monthsAll = [...new Set(state.transactions.map((t) => monthKey(t.date)))].sort();
  const target = monthsAll.slice(-Math.max(1, months))[0] || completeMonths(state.transactions).slice(-1)[0];
  const rows = state.transactions.filter((t) => monthKey(t.date) === target && t.amount < 0);
  const actual = {};
  for (const t of rows) actual[t.category] = (actual[t.category] || 0) - t.amount;

  const lines = Object.entries(state.budgets).map(([category, limit]) => {
    const spent = actual[category] || 0;
    return {
      category,
      budget: limit,
      spent,
      remaining: limit - spent,
      pct: limit ? Math.round((spent / limit) * 100) : 0,
      over: spent > limit,
    };
  }).sort((a, b) => b.pct - a.pct);

  const unbudgeted = Object.entries(actual).filter(([c]) => !(c in state.budgets));
  const committedPct = state.budgets && getFinancialSnapshot(state).avgMonthlyIncome
    ? Math.round((lines.reduce((s, l) => s + l.budget, 0) / getFinancialSnapshot(state).avgMonthlyIncome) * 100)
    : 0;

  return {
    month: target,
    lines,
    overCount: lines.filter((l) => l.over).length,
    totalBudget: lines.reduce((s, l) => s + l.budget, 0),
    totalSpent: lines.reduce((s, l) => s + l.spent, 0),
    unbudgeted,
    committedPct,
  };
}

// How current surplus and budget overruns affect user-defined goals.
export function goalImpact(state) {
  const snap = getFinancialSnapshot(state);
  const budgets = budgetCheck(state);
  const overspend = budgets.lines.reduce((s, l) => s + Math.max(0, l.spent - l.budget), 0);
  const effectiveSurplus = Math.max(0, snap.avgMonthlySurplus);
  const goals = state.goals.map((g) => {
    const remaining = Math.max(0, g.target - g.saved);
    const monthsNeeded = effectiveSurplus > 0 ? Math.ceil(remaining / effectiveSurplus) : 999;
    const onTrack = monthsNeeded <= g.monthsLeft;
    return {
      ...g,
      remaining,
      monthsNeeded,
      onTrack,
      status: onTrack ? "on track" : "at risk",
      note: onTrack
        ? `${inr(remaining)} to go; ${inr(effectiveSurplus)}/mo surplus covers it in ${monthsNeeded} months.`
        : `${inr(remaining)} to go; needs ${inr(Math.ceil(remaining / Math.max(1, g.monthsLeft)))}/mo vs ${inr(effectiveSurplus)}/mo surplus.`,
    };
  });
  return { goals, effectiveSurplus, overspend, atRiskCount: goals.filter((g) => !g.onTrack).length };
}

// Deterministic monthly financial summary with observations and action items.
export function monthlySummary(state) {
  const snap = getFinancialSnapshot(state);
  const spend = analyzeSpending(state, { months: 1 });
  const rec = getRecurring(state);
  const bud = budgetCheck(state);
  const gi = goalImpact(state);
  const last = snap.monthlyTrend[snap.monthlyTrend.length - 1] || { month: "-", income: 0, spend: 0, net: 0 };
  const prev = snap.monthlyTrend[snap.monthlyTrend.length - 2];
  const delta = prev ? last.spend - prev.spend : 0;

  const observations = [
    `${last.month}: income ${inr(last.income)}, expenses ${inr(last.spend)}, net ${inr(last.net)}.`,
    spend.categories[0] ? `Largest category: ${spend.categories[0].label} at ${inr(spend.categories[0].amount)} (${spend.categories[0].share}% of spend).` : "No debits in the selected window.",
    `${rec.recurring.length} recurring payments total ${inr(rec.monthlyTotal)}/month; ${rec.subscriptions.length} ${rec.subscriptions.length === 1 ? "is a subscription" : "are subscriptions"}.`,
    `${bud.overCount} ${bud.overCount === 1 ? "budget category" : "budget categories"} over limit in ${bud.month}; ${inr(gi.overspend)} over budget.`,
    ...(prev ? [`Spending ${delta >= 0 ? "increased" : "decreased"} by ${inr(Math.abs(delta))} vs ${prev.month}.`] : []),
    ...(spend.anomalies[0] ? [`Unusual spend: ${spend.anomalies[0].merchant} ${inr(spend.anomalies[0].amount)} on ${spend.anomalies[0].date}.`] : []),
    `${gi.atRiskCount} of ${gi.goals.length} goals at risk at the current ${inr(snap.avgMonthlySurplus)}/mo surplus.`,
  ];

  const actions = [
    ...(bud.lines.filter((l) => l.over).slice(0, 2).map((l) => `Trim ${l.category}: ${inr(l.spent)} spent vs ${inr(l.budget)} budget (${inr(l.spent - l.budget)} over).`)),
    ...(rec.subscriptions.length ? [`Review ${rec.subscriptions.length} ${rec.subscriptions.length === 1 ? "subscription" : "subscriptions"} (${inr(rec.subscriptions.reduce((s, r) => s + r.amount, 0))}/mo) for unused services.`] : []),
    ...(snap.emergencyMonths < 3 ? [`Emergency cover ${snap.emergencyMonths} mo; 3-month target is ${inr(snap.essentialMonthly * 3)}.`] : []),
    ...(gi.atRiskCount ? [`Revisit ${gi.atRiskCount} at-risk goal(s) or extend their timelines.`] : []),
  ].slice(0, 4);

  return { month: last.month, income: last.income, expenses: last.spend, net: last.net, observations, actionItems: actions };
}

// Monthly cashflow projection. The average spend from the ledger already
// contains rent, SIPs, card auto-pay and subscriptions, so the simulator
// starts from net surplus and only adds the scenario deltas.
function projectCashflow(state, { type = "baseline", amount = 0, months = 12 } = {}) {
  const snap = getFinancialSnapshot(state);
  const horizon = Math.max(1, Math.min(36, Math.round(months)));
  const amt = Math.max(0, Number(amount) || 0);
  let cash = snap.cash;
  let debt = snap.cardDebt;
  let totalInterest = 0;
  const monthlySeries = [];
  const monthlyNet = snap.avgMonthlyIncome - snap.avgMonthlySpend;
  const extraMonthly = type === "rent_hike" || type === "increase_sip" ? amt : 0;

  for (let m = 1; m <= horizon; m++) {
    if (m === 1) {
      if (type === "prepay_debt") {
        const pay = Math.min(debt, amt);
        cash -= pay;
        debt -= pay;
      } else if (type === "purchase" || type === "expense_shock") {
        cash -= amt;
      }
    }
    const interest = debt * (snap.cardApr / 12);
    totalInterest += interest;
    cash += monthlyNet - extraMonthly;
    const principal = Math.max(0, Math.min(debt, snap.cardMinDue - interest));
    debt = Math.max(0, debt - principal);
    monthlySeries.push({ month: m, cash: Math.round(cash), debt: Math.round(debt), interest: Math.round(interest) });
  }

  const last = monthlySeries[monthlySeries.length - 1];
  return {
    horizon, amt, monthlySeries,
    minCash: Math.min(...monthlySeries.map((x) => x.cash)),
    endCash: last.cash, endDebt: last.debt, totalInterest,
  };
}

export function simulateDecision(state, { type = "purchase", amount = 0, months = 12 } = {}) {
  const snap = getFinancialSnapshot(state);
  const run = projectCashflow(state, { type, amount, months });
  const baseline = projectCashflow(state, { type: "baseline", amount: 0, months });
  const feasible = run.minCash >= snap.essentialMonthly && run.endCash > 0;

  return {
    type, amount: run.amt, months: run.horizon, feasible,
    reason: feasible
      ? `Cash stays above one month of essentials (${inr(snap.essentialMonthly)}) throughout the horizon.`
      : `Cash dips to ${inr(run.minCash)}, below one month of essentials (${inr(snap.essentialMonthly)}).`,
    endCash: run.endCash, minCash: run.minCash, endDebt: run.endDebt, totalInterest: Math.round(run.totalInterest),
    interestSaved: Math.round(baseline.totalInterest - run.totalInterest),
    baselineEndCash: baseline.endCash,
    monthlySeries: run.monthlySeries,
  };
}

export function guardrailCheck(state) {
  const snap = getFinancialSnapshot(state);
  const flags = [];
  if (snap.emergencyMonths < 3) {
    flags.push({
      id: "emergency-fund", severity: "high", title: "Emergency fund below 3 months",
      detail: `${inr(snap.cash)} covers ${snap.emergencyMonths} months of essentials (${inr(snap.essentialMonthly)}/mo). Target: 3 months = ${inr(snap.essentialMonthly * 3)}.`,
    });
  }
  if (snap.cardApr >= 0.25) {
    flags.push({
      id: "high-apr-debt", severity: "high", title: "High-APR card debt",
      detail: `${inr(snap.cardDebt)} at ${(snap.cardApr * 100).toFixed(0)}% APR costs ~${inr(Math.round(snap.cardDebt * snap.cardApr / 12))}/month in interest alone.`,
    });
  }
  if (snap.savingsRate < 20) {
    flags.push({
      id: "savings-rate", severity: "medium", title: "Thin monthly surplus",
      detail: `Average surplus is ${inr(snap.avgMonthlySurplus)} (${snap.savingsRate}% of income), leaving little room for unplanned spends.`,
    });
  }
  return { flags, healthy: flags.length === 0, snapshot: snap };
}

export const TOOL_DEFINITIONS = [
  { name: "get_financial_snapshot", description: "Income, expenses, cash, card debt, accounts, goals, monthly trend. Call first.", parameters: { type: "OBJECT", properties: {} } },
  { name: "analyze_spending", description: "Category breakdown, top merchants, month-over-month comparison, and unusual spending anomalies.", parameters: { type: "OBJECT", properties: { category: { type: "STRING" }, months: { type: "NUMBER" } } } },
  { name: "get_recurring", description: "Recurring payments, subscriptions, next due dates and total committed each month.", parameters: { type: "OBJECT", properties: {} } },
  { name: "budget_check", description: "Compare actual category spend against user-defined budgets; returns committed share of income.", parameters: { type: "OBJECT", properties: { months: { type: "NUMBER" } } } },
  { name: "goal_impact", description: "Evaluate how current surplus and budget overruns affect each financial goal.", parameters: { type: "OBJECT", properties: {} } },
  { name: "guardrail_check", description: "Check emergency fund, high-APR debt and savings-rate guardrails.", parameters: { type: "OBJECT", properties: {} } },
  { name: "monthly_summary", description: "Deterministic monthly summary with observations and action items.", parameters: { type: "OBJECT", properties: {} } },
  { name: "simulate_decision", description: "Deterministic cashflow simulation for a proposed purchase, debt prepayment, SIP increase, expense shock or rent hike.", parameters: { type: "OBJECT", properties: { type: { type: "STRING", description: "purchase = one-time buy; prepay_debt = lump-sum credit card payment; rent_hike = higher monthly rent; increase_sip = higher monthly investment; expense_shock = one-time expense" }, amount: { type: "NUMBER" }, months: { type: "NUMBER" } }, required: ["type", "amount"] } },
];

function normalizeSimType(raw) {
  const k = String(raw || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
  const valid = ["purchase", "prepay_debt", "rent_hike", "increase_sip", "expense_shock"];
  if (valid.includes(k)) return k;
  if (/rent/.test(k)) return "rent_hike";
  if (/sip|invest/.test(k)) return "increase_sip";
  if (/prepay|prepayment|principal|debt|card/.test(k)) return "prepay_debt";
  if (/expense|shock/.test(k)) return "expense_shock";
  if (/buy|purchase/.test(k)) return "purchase";
  return "purchase";
}

export function makeTools(state) {
  return {
    get_financial_snapshot: () => getFinancialSnapshot(state),
    analyze_spending: (a) => analyzeSpending(state, a || {}),
    get_recurring: () => getRecurring(state),
    budget_check: (a) => budgetCheck(state, a || {}),
    goal_impact: () => goalImpact(state),
    guardrail_check: () => guardrailCheck(state),
    monthly_summary: () => monthlySummary(state),
    simulate_decision: (a) => simulateDecision(state, { ...(a || {}), type: normalizeSimType(a?.type) }),
  };
}
