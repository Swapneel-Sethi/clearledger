import {
  getFinancialSnapshot,
  analyzeSpending,
  getRecurring,
  budgetCheck,
  goalImpact,
  monthlySummary,
  guardrailCheck,
  simulateDecision,
  parseStatement,
} from "../../../lib/finance.mjs";
import { getSession, saveSession, resetSession } from "../../../lib/store.mjs";

export const runtime = "nodejs";

function dashboard(state, sessionId, sim = null) {
  return {
    sessionId,
    snapshot: getFinancialSnapshot(state),
    summary: monthlySummary(state),
    spending: analyzeSpending(state, { months: 3 }),
    recurring: getRecurring(state),
    budgets: budgetCheck(state),
    goalImpact: goalImpact(state),
    guardrails: guardrailCheck(state),
    simulation: sim ? simulateDecision(state, sim) : null,
    importedAt: state.importedAt,
  };
}

export async function GET(request) {
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  const state = getSession(sessionId);
  return Response.json(dashboard(state, sessionId || "default"));
}

export async function POST(request) {
  try {
    const body = await request.json();
    const sessionId = body.sessionId || "default";
    const state = getSession(sessionId);
    let sim = body.sim || null;
    let message = "";

    switch (body.action) {
      case "upload": {
        const { rows, skipped } = parseStatement(body.text || "");
        if (!rows.length) return Response.json({ error: "No valid transactions found. Use CSV columns date, merchant, amount." }, { status: 400 });
        const seen = new Set(state.transactions.map((t) => `${t.date}|${t.merchant.toLowerCase()}|${t.amount}`));
        let added = 0;
        for (const r of rows) {
          const key = `${r.date}|${r.merchant.toLowerCase()}|${r.amount}`;
          if (seen.has(key)) continue;
          seen.add(key);
          state.transactions.push(r);
          added++;
        }
        state.transactions.sort((a, b) => a.date.localeCompare(b.date));
        state.importedAt = new Date().toISOString();
        message = `Imported ${added} transaction(s)${skipped ? `, skipped ${skipped} invalid row(s)` : ""}.`;
        break;
      }
      case "budget": {
        const category = String(body.category || "");
        const amount = Math.max(0, Math.round(Number(body.amount) || 0));
        if (!category) return Response.json({ error: "category required" }, { status: 400 });
        state.budgets[category] = amount;
        message = `Budget for ${category} set to ₹${amount.toLocaleString("en-IN")}.`;
        break;
      }
      case "goal": {
        const goal = body.goal || {};
        const id = String(goal.id || `goal-${Date.now()}`);
        const clean = {
          id,
          label: String(goal.label || "New goal").slice(0, 60),
          target: Math.max(0, Math.round(Number(goal.target) || 0)),
          saved: Math.max(0, Math.round(Number(goal.saved) || 0)),
          monthsLeft: Math.max(1, Math.round(Number(goal.monthsLeft) || 12)),
        };
        const idx = state.goals.findIndex((g) => g.id === id);
        if (idx >= 0) state.goals[idx] = clean;
        else state.goals.push(clean);
        message = `Saved goal: ${clean.label}.`;
        break;
      }
      case "goal_delete": {
        state.goals = state.goals.filter((g) => g.id !== body.id);
        message = "Goal removed.";
        break;
      }
      case "reset": {
        const fresh = resetSession(sessionId);
        return Response.json({ ...dashboard(fresh, sessionId), message: "Demo ledger restored." });
      }
      case "simulate": {
        sim = body.sim || { type: "purchase", amount: 0, months: 12 };
        break;
      }
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }

    saveSession(sessionId, state);
    return Response.json({ ...dashboard(state, sessionId, sim), message });
  } catch (err) {
    return Response.json({ error: err.message || "Request failed" }, { status: 400 });
  }
}
