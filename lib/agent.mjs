import { TOOL_DEFINITIONS, makeTools, getFinancialSnapshot, guardrailCheck, monthlySummary, inr } from "./finance.mjs";

const XKIRO_URL = "https://api.xkiro.com/v1/chat/completions";
const XKIRO_MODEL_DEFAULT = "qwen/qwen3.8-max:free";
const GEMINI_MODEL_DEFAULT = "gemini-2.5-flash";
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models/";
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

function parseArgs(raw) {
  if (raw && typeof raw === "object") return raw;
  try {
    const v = JSON.parse(String(raw || "{}"));
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

// ---------- Neutral message format (OpenAI style) ----------
// { role: "system", content }
// { role: "user", content }
// { role: "assistant", content, tool_calls: [{ id, name, args }] }
// { role: "tool", tool_call_id, name, content }

function lowerTypes(schema) {
  if (Array.isArray(schema)) return schema.map(lowerTypes);
  if (!schema || typeof schema !== "object") return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "type" && typeof v === "string") out[k] = v.toLowerCase();
    else out[k] = lowerTypes(v);
  }
  return out;
}

const OPENAI_TOOLS = TOOL_DEFINITIONS.map((t) => ({
  type: "function",
  function: { name: t.name, description: t.description, parameters: lowerTypes(t.parameters || { type: "object", properties: {} }) },
}));

function toOpenAIMessages(messages) {
  return messages.map((m) => {
    if (m.role === "assistant") {
      const msg = { role: "assistant", content: m.content || null };
      if (m.tool_calls?.length) {
        msg.tool_calls = m.tool_calls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: JSON.stringify(c.args || {}) },
        }));
      }
      return msg;
    }
    if (m.role === "tool") return { role: "tool", tool_call_id: m.tool_call_id, content: m.content };
    return { role: m.role, content: m.content };
  });
}

function toGeminiContents(messages) {
  const contents = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    if (m.role === "user") {
      contents.push({ role: "user", parts: [{ text: String(m.content || "") }] });
    } else if (m.role === "assistant") {
      const parts = [];
      if (m.content) parts.push({ text: m.content });
      for (const c of m.tool_calls || []) parts.push({ functionCall: { name: c.name, args: c.args || {} } });
      contents.push({ role: "model", parts });
    } else if (m.role === "tool") {
      let resp;
      try { resp = JSON.parse(m.content); } catch { resp = m.content; }
      const response = resp && typeof resp === "object" && !Array.isArray(resp) ? resp : { value: resp };
      const part = { functionResponse: { name: m.name, response } };
      const last = contents[contents.length - 1];
      if (last && last._tool && last.role === "user") last.parts.push(part);
      else contents.push({ role: "user", parts: [part], _tool: true });
    }
  }
  return contents.map(({ _tool, ...c }) => c);
}

// ---------- Providers ----------

async function xkiroStep(key, model, messages) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(XKIRO_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: toOpenAIMessages(messages),
          tools: OPENAI_TOOLS,
          tool_choice: "auto",
          temperature: 0.2,
          max_tokens: 2600,
        }),
      });
    } catch (err) {
      lastErr = new Error(`xKiro network: ${err.message}`);
      await sleep(500 * (attempt + 1));
      continue;
    }
    if (res.ok) {
      const data = await res.json();
      const msg = data?.choices?.[0]?.message || {};
      return {
        text: String(msg.content || "").trim(),
        toolCalls: (msg.tool_calls || []).map((c, i) => ({
          id: c.id || `call_${i}_${Math.random().toString(36).slice(2, 8)}`,
          name: c.function?.name,
          args: parseArgs(c.function?.arguments),
        })),
      };
    }
    const detail = await res.text();
    lastErr = new Error(`xKiro ${res.status}: ${detail.slice(0, 300)}`);
    if (res.status === 429 || res.status >= 500) {
      await sleep(700 * (attempt + 1));
      continue;
    }
    break;
  }
  throw lastErr;
}

async function geminiStep(key, model, messages) {
  const system = messages.find((m) => m.role === "system")?.content || SYSTEM;
  const res = await fetch(`${GEMINI_API}${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: toGeminiContents(messages),
      tools: [{ functionDeclarations: TOOL_DEFINITIONS }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 2600 },
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Gemini ${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return {
    text: parts.filter((p) => p.text).map((p) => p.text).join("\n").trim(),
    toolCalls: parts.filter((p) => p.functionCall).map((p, i) => ({
      id: `g_${i}_${Math.random().toString(36).slice(2, 8)}`,
      name: p.functionCall.name,
      args: p.functionCall.args || {},
    })),
  };
}

function getProviders() {
  const providers = [];
  if (process.env.XKIRO_API_KEY) {
    const model = process.env.XKIRO_MODEL || XKIRO_MODEL_DEFAULT;
    providers.push({ name: "xkiro", model, step: (msgs) => xkiroStep(process.env.XKIRO_API_KEY, model, msgs) });
  }
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || GEMINI_MODEL_DEFAULT;
    providers.push({ name: "gemini", model, step: (msgs) => geminiStep(process.env.GEMINI_API_KEY, model, msgs) });
  }
  return providers;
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
  const providers = getProviders();
  if (!providers.length) throw new Error("XKIRO_API_KEY and GEMINI_API_KEY are both missing on server");
  if (!question || typeof question !== "string") throw new Error("question required");
  if (!state) throw new Error("session state required");

  const tools = makeTools(state);
  const messages = [
    { role: "system", content: SYSTEM },
    ...history.slice(-6).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 2000),
    })),
    { role: "user", content: question.slice(0, 2000) },
  ];

  const trace = [];
  let finalText = "";
  let active = providers[0];
  let providerUsed = active.name;
  const errors = [];

  const stepWithFailover = async (msgs) => {
    const order = [active, ...providers.filter((p) => p !== active)];
    for (const p of order) {
      try {
        const out = await p.step(msgs);
        if (p !== active) {
          active = p;
          providerUsed = p.name;
        }
        return out;
      } catch (err) {
        errors.push(`${p.name}: ${err.message}`);
        console.warn(`[agent] ${p.name} failed: ${err.message}`);
      }
    }
    return null;
  };

  for (let round = 0; round < 7; round++) {
    const out = await stepWithFailover(messages);
    if (!out) break;

    const calls = out.toolCalls.filter((c) => c.name);
    if (out.text) finalText = out.text;
    if (calls.length === 0) break;

    messages.push({ role: "assistant", content: out.text || null, tool_calls: calls });

    for (const c of calls) {
      const name = c.name;
      const args = c.args || {};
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
      messages.push({ role: "tool", tool_call_id: c.id, name, content: JSON.stringify(result ?? {}) });
    }
  }

  if (process.env.AGENT_DEBUG) console.warn("[agent] finalText:", finalText);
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
      const repairMessages = [
        ...messages,
        {
          role: "user",
          content: `VERIFIER REJECTED your draft. These ₹ amounts are NOT in any tool output: ${unsupported.join(", ")}.
Rewrite the JSON memo using ONLY ₹ figures present in the tool outputs above. Never mention expected investment returns. Return ONLY the corrected JSON object.`,
        },
      ];
      const repair = await stepWithFailover(repairMessages);
      const repaired = parseJSON(repair?.text);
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
    provider: usedFallback ? "fallback" : providerUsed,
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
