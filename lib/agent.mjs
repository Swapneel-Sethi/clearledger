import { TOOL_DEFINITIONS, makeTools, getFinancialSnapshot, guardrailCheck, monthlySummary, inr } from "./finance.mjs";

const MODEL = "gemini-2.5-flash";
const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const VERDICTS = ["CLEAR", "TIGHT", "AT RISK"];

const SYSTEM = `You are FinPilot, an agentic personal finance DECISION-SUPPORT assistant.
Your job is to help users understand their financial data and everyday trade-offs. You do NOT give investment advice, financial advice, or tell anyone what securities to buy/sell. Frame answers as data-backed observations, cashflow impact, and practical next steps to review.
Rules:
- Call tools for EVERY number. Never estimate or invent figures. Call get_financial_snapshot first, then whichever of monthly_summary, analyze_spending, get_recurring, budget_check, goal_impact, guardrail_check, simulate_decision the question needs.
- Never claim expected investment returns (e.g. "12% SIP returns"). Compare only observed cashflow, committed obligations, budgets, costs, and goal feasibility.
- If you want to mention a revised ₹ amount, call simulate_decision with that exact amount first.
- verdict means cashflow feasibility only: "CLEAR" (surplus and buffers hold), "TIGHT" (little margin), or "AT RISK" (buffer or deadline breaks).
- Return ONLY a JSON object, no markdown fences, with exactly these keys:
  verdict: "CLEAR" | "TIGHT" | "AT RISK"
  headline: string, <= 12 words
  analysis: 2-3 sentences explaining what the ledger data shows
  evidence: array of 3-4 short strings, each citing exact ₹ figures returned by tools
  counterargument: 1-2 sentences giving the strongest alternative reading of the same data
  assumptions: array of 2 short strings
  confidence: integer 35-95
  actionItems: array of 2-3 concrete next steps to consider
  linkedinInsight: one shareable sentence <= 160 chars
Add: "Educational summary of your data, not financial or investment advice." where appropriate.`;

function callGemini(key, body) {
  return fetch(`${API}${MODEL}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async (res) => {
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Gemini ${res.status}: ${detail.slice(0, 300)}`);
    }
    return res.json();
  });
}

function parseJSON(text) {
  const cleaned = String(text || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

function fallbackMemo(question, trace, state) {
  const byName = (name) => trace.filter((t) => t.name === name).map((t) => t.result);
  const sim = byName("simulate_decision").find(Boolean);
  const snap = getFinancialSnapshot(state);
  const summary = monthlySummary(state);
  const guard = guardrailCheck(state).flags;
  const bud = byName("budget_check").find(Boolean);
  const rec = byName("get_recurring").find(Boolean);
  const gi = byName("goal_impact").find(Boolean);

  const verdict = !sim ? (snap.avgMonthlySurplus < 20000 ? "TIGHT" : "CLEAR") : sim.minCash < snap.essentialMonthly ? "AT RISK" : "TIGHT";
  const evidence = [
    ...summary.observations.slice(0, 3),
    ...(sim ? [`Cashflow simulation: ending cash ${inr(sim.endCash)}, lowest cash ${inr(sim.minCash)}.`] : []),
    ...(bud?.lines?.filter((l) => l.over).slice(0, 1).map((l) => `Budget overrun: ${l.category} ${inr(l.spent)} vs ${inr(l.budget)}.`) || []),
    ...(rec ? [`${rec.recurring.length} recurring payments commit ${inr(rec.monthlyTotal)}/month.`] : []),
  ].slice(0, 5);

  return {
    verdict,
    headline: sim ? `${verdict}: cash floor ${inr(sim.minCash)} under this scenario` : `${verdict}: ${summary.month} ledger snapshot`,
    analysis: sim
      ? `A ${inr(sim.amount)} ${sim.type.replace("_", " ")} leaves ${inr(sim.endCash)} at horizon end and a low of ${inr(sim.minCash)}. ${sim.reason}`
      : `${summary.month} net was ${inr(summary.net)} on ${inr(summary.income)} income. Average surplus is ${inr(snap.avgMonthlySurplus)}/mo against ${inr(snap.essentialMonthly)}/mo essentials.`,
    evidence,
    counterargument: "If this expense is one-off or income rises, the cashflow picture changes; rerun the simulator with revised figures.",
    assumptions: ["No change in recurring obligations", "Simulation uses the uploaded ledger as-is"],
    confidence: 88,
    actionItems: [
      ...summary.actionItems.slice(0, 2),
      ...(gi?.atRiskCount ? [`Review ${gi.atRiskCount} goal(s) flagged at risk at the current surplus.`] : []),
      ...(guard[0] ? [guard[0].detail] : []),
    ].slice(0, 4),
    linkedinInsight: "Decision-support agents beat dashboards when every number traces back to the ledger and a deterministic cashflow simulation.",
  };
}

export async function runAgent({ question, history = [], state } = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY missing on server");
  if (!question || typeof question !== "string") throw new Error("question required");
  if (!state) throw new Error("session state required");

  const tools = makeTools(state);
  const contents = [
    ...history.slice(-6).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content || "").slice(0, 2000) }],
    })),
    { role: "user", parts: [{ text: question.slice(0, 2000) }] },
  ];

  const trace = [];
  let finalText = "";

  for (let round = 0; round < 7; round++) {
    const data = await callGemini(key, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents,
      tools: [{ functionDeclarations: TOOL_DEFINITIONS }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 2600 },
    });

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const calls = parts.filter((p) => p.functionCall);
    const text = parts.filter((p) => p.text).map((p) => p.text).join("\n").trim();
    if (text) finalText = text;
    if (calls.length === 0) break;

    const responses = [];
    contents.push({ role: "model", parts });

    for (const c of calls) {
      const name = c.functionCall.name;
      const args = c.functionCall.args || {};
      const started = Date.now();
      let result;
      try {
        if (!tools[name]) throw new Error(`Unknown tool ${name}`);
        result = tools[name](args);
      } catch (err) {
        result = { error: err.message };
      }
      const durationMs = Date.now() - started;
      trace.push({
        round: round + 1,
        name,
        args,
        durationMs,
        summary: summarizeTool(name, args, result),
        result: compactResult(name, result),
      });
      responses.push({ functionResponse: { name, response: typeof result === "object" ? result : { value: result } } });
    }
    contents.push({ role: "user", parts: responses });
  }

  let memo = parseJSON(finalText);
  let usedFallback = false;
  if (!memo) {
    memo = fallbackMemo(question, trace, state);
    usedFallback = true;
  }
  const allowed = collectToolNumbers(trace);
  let unsupported = usedFallback ? [] : findUnsupportedAmounts(memo, allowed);

  if (unsupported.length) {
    try {
      const repair = await callGemini(key, {
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [
          ...contents,
          {
            role: "user",
            parts: [{
              text: `VERIFIER REJECTED your draft. These ₹ amounts are NOT in any tool output: ${unsupported.join(", ")}.
Rewrite the JSON memo using ONLY ₹ figures present in the tool outputs above. Never mention expected investment returns. Return ONLY the corrected JSON object.`,
            }],
          },
        ],
        generationConfig: { temperature: 0, maxOutputTokens: 2600 },
      });
      const parts = repair?.candidates?.[0]?.content?.parts || [];
      const repaired = parseJSON(parts.filter((p) => p.text).map((p) => p.text).join("\n"));
      if (repaired && repaired.analysis) {
        const remaining = findUnsupportedAmounts(repaired, allowed);
        if (remaining.length === 0) { memo = repaired; unsupported = []; }
      }
    } catch {
      // Fall through to deterministic grounded memo.
    }
  }

  if (unsupported.length || (!usedFallback && findUnsupportedAmounts(memo, allowed).length)) {
    memo = fallbackMemo(question, trace, state);
    usedFallback = true;
    unsupported = [];
  }

  return {
    question,
    // The fallback memo is built by deterministic engine code from the same
    // ledger state, so it never contains an unverified model estimate.
    grounded: usedFallback ? true : unsupported.length === 0,
    source: usedFallback ? "fallback" : "model",
    unsupportedAmounts: unsupported,
    verdict: VERDICTS.includes(memo.verdict) ? memo.verdict : "TIGHT",
    headline: String(memo.headline || "").slice(0, 140),
    analysis: String(memo.analysis || memo.recommendation || "").slice(0, 1400),
    evidence: Array.isArray(memo.evidence) ? memo.evidence.map(String).slice(0, 5) : [],
    counterargument: String(memo.counterargument || "").slice(0, 700),
    assumptions: Array.isArray(memo.assumptions) ? memo.assumptions.map(String).slice(0, 4) : [],
    confidence: Math.max(35, Math.min(95, Math.round(Number(memo.confidence) || 75))),
    actionItems: Array.isArray(memo.actionItems || memo.actions) ? (memo.actionItems || memo.actions).map(String).slice(0, 4) : [],
    linkedinInsight: String(memo.linkedinInsight || "").slice(0, 180),
    trace,
    disclaimer: "Educational summary of your data, not financial or investment advice.",
    generatedAt: new Date().toISOString(),
  };
}

function collectToolNumbers(trace) {
  const set = new Set();
  const walk = (v) => {
    if (typeof v === "number" && Number.isFinite(v)) {
      set.add(Math.round(Math.abs(v)).toLocaleString("en-IN"));
      set.add(String(Math.round(Math.abs(v))));
    } else if (typeof v === "string") {
      for (const m of v.matchAll(/₹\s*([\d,]+)/g)) set.add(m[1].replace(/,/g, ""));
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  trace.forEach((t) => { walk(t.result); walk(t.args); });
  return set;
}

function findUnsupportedAmounts(memo, allowed) {
  const text = [
    memo.headline, memo.analysis, memo.recommendation, memo.counterargument,
    ...(memo.evidence || []), ...(memo.actionItems || memo.actions || []), ...(memo.assumptions || []),
  ].filter(Boolean).join(" ");
  const amounts = [...text.matchAll(/₹\s*([\d,]+)/g)].map((m) => m[1].replace(/,/g, ""));
  return [...new Set(amounts.filter((a) => !allowed.has(a) && !allowed.has(Number(a).toLocaleString("en-IN"))))];
}

function summarizeTool(name, args, result) {
  if (result?.error) return `Error: ${result.error}`;
  if (name === "get_financial_snapshot") return `Income ${inr(result.avgMonthlyIncome)} · Spend ${inr(result.avgMonthlySpend)} · Cash ${inr(result.cash)}`;
  if (name === "guardrail_check") return `${result.flags.length} guardrail flag(s): ${result.flags.map((f) => f.title).join(", ") || "none"}`;
  if (name === "analyze_spending") return `${inr(result.monthlyAvg)}/mo avg · top ${result.categories[0]?.label || "-"} · ${result.anomalies.length} anomaly/anomalies`;
  if (name === "get_recurring") return `${result.recurring.length} recurring · ${inr(result.monthlyTotal)}/mo · ${result.subscriptions.length} subscriptions`;
  if (name === "budget_check") return `${result.overCount} over budget · ${inr(result.totalSpent)} spent of ${inr(result.totalBudget)}`;
  if (name === "goal_impact") return `${result.atRiskCount} of ${result.goals.length} goals at risk`;
  if (name === "monthly_summary") return `${result.month}: net ${inr(result.net)} · ${result.observations.length} observations`;
  if (name === "simulate_decision") return `${args.type} ${inr(args.amount || 0)} · ${result.feasible ? "cash floor holds" : "cash floor breaks"} · low ${inr(result.minCash)}`;
  return name;
}

function compactResult(name, result) {
  if (!result || result.error) return result || { error: "empty" };
  if (name === "guardrail_check") {
    const { snapshot, ...rest } = result;
    return rest;
  }
  if (name === "simulate_decision") {
    return { ...result, monthlySeries: result.monthlySeries?.map((m) => m.cash) };
  }
  return result;
}
