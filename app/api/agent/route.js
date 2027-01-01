import { runAgent } from "../../../lib/agent.mjs";
import { getSession } from "../../../lib/store.mjs";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const body = await request.json();
    const state = getSession(body.sessionId);
    const result = await runAgent({ question: body.question, history: body.history || [], state });
    return Response.json(result);
  } catch (err) {
    const status = /GEMINI_API_KEY/.test(err.message) ? 500 : 502;
    return Response.json({ error: err.message || "Agent failed" }, { status });
  }
}
