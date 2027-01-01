"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const SAMPLE_QUESTIONS = [
  "Where did I spend the most this month?",
  "Which subscriptions am I paying for?",
  "What expenses increased compared with last month?",
  "How much of my budget is already committed?",
];

const SCENARIOS = [
  {
    title: "Buy a ₹6L bike?",
    subtitle: "Lump-sum cashflow impact",
    question: "Can I buy a ₹6,00,000 bike in cash right now without breaking my emergency fund or goals?",
    sim: { type: "purchase", amount: 600000, months: 12 },
  },
  {
    title: "Prepay ₹1.5L card debt?",
    subtitle: "Lump sum vs monthly cashflow",
    question: "What happens to my cashflow if I prepay ₹1,50,000 of my Axis credit card this month instead of keeping the cash?",
    sim: { type: "prepay_debt", amount: 150000, months: 12 },
  },
  {
    title: "Rent hike + medical bill",
    subtitle: "₹65k shock + ₹5k rent hike",
    question: "My rent goes up ₹5,000 next month and a ₹65,000 medical bill just landed. What expenses are affected and which budgets break first?",
    sim: { type: "expense_shock", amount: 65000, months: 12 },
  },
];

const inr = (n) => `${n < 0 ? "-" : ""}₹${Math.round(Math.abs(n || 0)).toLocaleString("en-IN")}`;

export default function Home() {
  const [sessionId, setSessionId] = useState("");
  const [data, setData] = useState(null);
  const [memos, setMemos] = useState([]);
  const [question, setQuestion] = useState(SCENARIOS[1].question);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [uploadText, setUploadText] = useState("");
  const [sim, setSim] = useState(SCENARIOS[1].sim);
  const [goalDraft, setGoalDraft] = useState({ label: "", target: "", monthsLeft: "12" });
  const [budgetDrafts, setBudgetDrafts] = useState({});
  const fileRef = useRef(null);

  const active = memos[0] || null;

  useEffect(() => {
    let id = localStorage.getItem("finpilot-session");
    if (!id) {
      id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `s-${Date.now()}-${Math.random()}`;
      localStorage.setItem("finpilot-session", id);
    }
    setSessionId(id);
    fetch(`/api/data?sessionId=${encodeURIComponent(id)}`).then((r) => r.json()).then(setData);
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    const t = setTimeout(() => {
      fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, action: "simulate", sim }),
      }).then((r) => r.json()).then((d) => setData((prev) => (prev ? { ...prev, simulation: d.simulation } : d)));
    }, 220);
    return () => clearTimeout(t);
  }, [sim, sessionId]);

  async function postData(payload) {
    if (!sessionId) return null;
    setMessage("");
    const res = await fetch("/api/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, ...payload }),
    });
    const d = await res.json();
    if (!res.ok) { setMessage(d.error || "Action failed"); return null; }
    setData(d);
    if (d.message) setMessage(d.message);
    return d;
  }

  async function run(q) {
    const text = (q || question || "").trim();
    if (!text || loading || !sessionId) return;
    setLoading(true);
    setError("");
    setQuestion(text);
    const matched = SCENARIOS.find((s) => s.question === text);
    if (matched) setSim(matched.sim);
    try {
      const chatHistory = memos.slice(0, 3).flatMap((m) => [
        { role: "user", content: m.question },
        { role: "assistant", content: `${m.verdict}. ${m.analysis}` },
      ]);
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, question: text, history: chatHistory }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Agent request failed");
      setMemos((prev) => [result, ...prev].slice(0, 6));
    } catch (e) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function importText(text) {
    const d = await postData({ action: "upload", text });
    if (d) setUploadText("");
  }

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    setUploadText(text);
    await importText(text);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function copyInsight() {
    if (!active?.linkedinInsight) return;
    try {
      await navigator.clipboard.writeText(active.linkedinInsight);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setCopied(false); }
  }

  const snap = data?.snapshot;
  const summary = data?.summary;
  const rec = data?.recurring;
  const bud = data?.budgets;
  const gi = data?.goalImpact;
  const simResult = data?.simulation;
  const maxCash = useMemo(() => Math.max(1000, ...(simResult?.monthlySeries || []).map((m) => Math.abs(m.cash))), [simResult]);

  if (!data || !snap) {
    return <main className="shell"><div className="empty"><div className="pulse"><i /> Loading your ledger…</div></div></main>;
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="mark" aria-hidden="true">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#4ade9b" strokeWidth="2.2" strokeLinecap="round">
              <path d="M4 6h9M4 12h16M4 18h12M17 5l3 3-3 3" />
            </svg>
          </div>
          <div>
            <h1>FinPilot</h1>
            <p>Personal Finance Decision Support Agent</p>
          </div>
        </div>
        <div className="badge"><i className="dot" /> 8 ledger tools · figures verified</div>
      </header>

      <section className="framing" aria-label="Problem framing and financial snapshot">
        <div className="framing-text">
          <div className="eyebrow">Problem Statement 2 · Decision Support</div>
          <h2>From scattered statements to one clear everyday decision.</h2>
          <p>Upload transactions, track recurring obligations and budgets, then ask natural-language questions grounded in your ledger.</p>
        </div>
        <div className="kpis">
          <div className="kpi"><span>Monthly income</span><strong>{inr(snap.avgMonthlyIncome)}</strong></div>
          <div className="kpi"><span>Monthly expenses</span><strong>{inr(snap.avgMonthlySpend)}</strong></div>
          <div className="kpi warn"><span>Recurring / mo</span><strong>{inr(rec.monthlyTotal)}</strong></div>
          <div className="kpi danger"><span>Emergency cover</span><strong>{snap.emergencyMonths} mo</strong></div>
        </div>
      </section>

      {message && <div className="log-msg" role="status">{message}</div>}

      <div className="grid">
        <div className="col">
          <section className="card" aria-labelledby="upload-h">
            <h2 className="card-title" id="upload-h">Upload statements</h2>
            <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.json" onChange={onFile} className="file-input" aria-label="Upload CSV, TSV, JSON or text statement" />
            <label className="field" htmlFor="upload-text" style={{ marginTop: 10 }}>Or paste rows: date, merchant, amount</label>
            <textarea id="upload-text" rows="3" value={uploadText} onChange={(e) => setUploadText(e.target.value)} placeholder="2026-12-22, BigBasket, -1850" />
            <button className="btn" onClick={() => importText(uploadText)} disabled={!uploadText.trim()}>Categorize &amp; import</button>
            <button className="btn btn-ghost" style={{ width: "100%", marginTop: 8 }} onClick={() => postData({ action: "reset" })}>Reset demo ledger</button>
          </section>

          <section className="card" aria-labelledby="samples-h">
            <h2 className="card-title" id="samples-h">Ask about your data</h2>
            {SAMPLE_QUESTIONS.map((q) => (
              <button key={q} className="scenario" onClick={() => run(q)} disabled={loading}>
                <strong>{q}</strong>
              </button>
            ))}
          </section>

          <section className="card" aria-labelledby="scenarios-h">
            <h2 className="card-title" id="scenarios-h">What-if scenarios</h2>
            {SCENARIOS.map((s) => (
              <button key={s.title} className="scenario" onClick={() => run(s.question)} disabled={loading}>
                <strong>{s.title}</strong><span>{s.subtitle}</span>
              </button>
            ))}
          </section>

          <section className="card" aria-labelledby="ask-h">
            <h2 className="card-title" id="ask-h">Natural language</h2>
            <label className="field" htmlFor="q">Your question</label>
            <textarea id="q" rows="3" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button className="btn" onClick={() => run(question)} disabled={loading}>
              {loading ? "Reading ledger…" : "Ask FinPilot"}
            </button>
          </section>
        </div>

        <div className="col" aria-live="polite">
          <section className="card">
            {loading && <div className="empty"><div className="pulse"><i /> Calling ledger tools…</div></div>}
            {!loading && error && (
              <div className="empty"><h2>Agent unavailable</h2><p>{error}</p><button className="btn btn-ghost" onClick={() => run(question)}>Retry</button></div>
            )}
            {!loading && !error && !active && (
              <div className="empty">
                <div className="eyebrow">Start here</div>
                <h2>{snap.transactionCount} transactions loaded. Ask a question.</h2>
                <p>FinPilot categorizes spending, surfaces recurring commitments, compares budgets, checks goals, and explains every figure with a tool trace.</p>
                <button className="btn" style={{ maxWidth: 260, margin: "0 auto" }} onClick={() => run(SAMPLE_QUESTIONS[0])}>Ask first question</button>
              </div>
            )}
            {!loading && !error && active && (
              <div>
                <div className="memo-head">
                  <div>
                    <span className={`verdict ${active.verdict.toLowerCase().replace(" ", "-")}`}>{active.verdict}</span>
                    <h2>{active.headline}</h2>
                  </div>
                </div>
                <p className="question-tag">Question: {active.question}</p>
                <p className="recommendation">{active.analysis}</p>
                <div className="section-label">Evidence from ledger tools</div>
                <ul className="evidence">{active.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
                <div className="section-label">Alternative reading</div>
                <div className="callout">{active.counterargument}</div>
                <div className="section-label">Action items to consider</div>
                <ol className="actions">{active.actionItems.map((a, i) => <li key={i}>{a}</li>)}</ol>
                <div className="confidence-row">
                  <span>Confidence</span><div className="meter"><i style={{ width: `${active.confidence}%` }} /></div><strong>{active.confidence}%</strong>
                </div>
                <div className="memo-foot">
                  <span className="disclaimer">{active.grounded === false ? "⚠ Unverified estimate · " : "✓ Figures verified · "}Educational data summary, not financial or investment advice.</span>
                  <button className="btn btn-ghost" onClick={copyInsight}>{copied ? "Copied ✓" : "Copy LinkedIn insight"}</button>
                </div>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="monthly-h">
            <h2 className="card-title" id="monthly-h">Monthly financial summary <span>{summary.month}</span></h2>
            <div className="mini-list" style={{ marginBottom: 12 }}>
              <li><span>Income</span><strong className="ok">{inr(summary.income)}</strong></li>
              <li><span>Expenses</span><strong>{inr(summary.expenses)}</strong></li>
              <li><span>Net</span><strong className={summary.net < 0 ? "bad" : "ok"}>{inr(summary.net)}</strong></li>
            </div>
            <div className="section-label">Key observations</div>
            <ul className="evidence">{summary.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
            <div className="section-label">Action items</div>
            <ol className="actions">{summary.actionItems.map((a, i) => <li key={i}>{a}</li>)}</ol>
          </section>

          {memos.length > 1 && (
            <section className="card">
              <h2 className="card-title">Earlier answers</h2>
              {memos.slice(1).map((m, i) => (
                <div className="history-item" key={i}>
                  <button onClick={() => setMemos((prev) => { const copy = [...prev]; const idx = copy.indexOf(m); copy.splice(idx, 1); return [m, ...copy]; })}>{m.headline}</button>
                  <div>{m.verdict} · {m.confidence}%</div>
                </div>
              ))}
            </section>
          )}
        </div>

        <div className="col col-right">
          <section className="card">
            <h2 className="card-title">Agent trace <span>{active?.trace?.length || 0} tool calls</span></h2>
            {active?.trace?.length ? (
              <div className="trace">
                {active.trace.map((t, i) => (
                  <div className="step" key={i}>
                    <div className="step-top"><code>{t.name}()</code><span>round {t.round} · {t.durationMs}ms</span></div>
                    {Object.keys(t.args || {}).length > 0 && <div className="step-args">{JSON.stringify(t.args)}</div>}
                    <p>{t.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: "var(--muted)", fontSize: 12.5, margin: 0 }}>Every figure comes from a ledger tool. Ask a question to inspect the call chain.</p>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Live cashflow simulator</h2>
            <label className="field" htmlFor="sim-type">Scenario</label>
            <select id="sim-type" value={sim.type} onChange={(e) => setSim((s) => ({ ...s, type: e.target.value }))}>
              <option value="purchase">One-off purchase</option>
              <option value="prepay_debt">Debt prepayment</option>
              <option value="increase_sip">Higher savings transfer</option>
              <option value="expense_shock">Expense shock</option>
              <option value="rent_hike">Monthly rent hike</option>
            </select>
            <div className="sim-row"><span>Amount</span><strong>{inr(sim.amount)}</strong></div>
            <input aria-label="Amount in rupees" type="range" min="0" max="800000" step="5000" value={sim.amount} onChange={(e) => setSim((s) => ({ ...s, amount: Number(e.target.value) }))} />
            <div className="sim-row"><span>Horizon</span><strong>{sim.months} months</strong></div>
            <input aria-label="Horizon in months" type="range" min="3" max="24" step="1" value={sim.months} onChange={(e) => setSim((s) => ({ ...s, months: Number(e.target.value) }))} />
            <div className="chart" aria-label="Projected cash balance by month">
              {(simResult?.monthlySeries || []).map((m, i) => (
                <i key={i} className={m.cash < 0 ? "neg" : ""} style={{ height: `${Math.max(3, (Math.abs(m.cash) / maxCash) * 100)}%` }} title={`Month ${m.month}: ${inr(m.cash)}`} />
              ))}
            </div>
            {simResult && (
              <>
                <div className="sim-result">
                  <div><span>Ending cash</span><strong className={simResult.endCash < 0 ? "bad" : "ok"}>{inr(simResult.endCash)}</strong></div>
                  <div><span>Lowest cash</span><strong className={simResult.minCash < 0 ? "bad" : ""}>{inr(simResult.minCash)}</strong></div>
                </div>
                <p style={{ fontSize: 11.5, color: simResult.feasible ? "var(--mint)" : "var(--red)", margin: "10px 0 0" }}>
                  {simResult.feasible ? "✓ Cash floor holds" : "✕ Cash floor breaks"} — {simResult.reason}
                </p>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Budget vs actual <span>{bud.month} · {bud.committedPct}% of income</span></h2>
            {bud.lines.map((l) => (
              <div className="bar-row" key={l.category}>
                <div className="bar-top">
                  <span>{l.category}</span>
                  <strong className={l.over ? "bad" : ""}>{inr(l.spent)} / {inr(l.budget)}</strong>
                </div>
                <div className="bar"><i className={l.over ? "over" : ""} style={{ width: `${Math.min(100, l.pct)}%` }} /></div>
                <div className="bar-edit">
                  <input aria-label={`Budget for ${l.category}`} type="number" min="0" step="500"
                    value={budgetDrafts[l.category] ?? l.budget}
                    onChange={(e) => setBudgetDrafts((d) => ({ ...d, [l.category]: e.target.value }))} />
                  <button className="btn btn-ghost" onClick={() => postData({ action: "budget", category: l.category, amount: budgetDrafts[l.category] ?? l.budget })}>Save</button>
                </div>
              </div>
            ))}
          </section>

          <section className="card">
            <h2 className="card-title">Recurring &amp; subscriptions</h2>
            <div className="mini-list" style={{ marginBottom: 10 }}>
              <li><span>Committed / month</span><strong>{inr(rec.monthlyTotal)}</strong></li>
              <li><span>Due within 30 days</span><strong className="warn">{inr(rec.upcomingTotal)}</strong></li>
              <li><span>Subscriptions</span><strong>{rec.subscriptions.length}</strong></li>
            </div>
            {rec.recurring.slice(0, 8).map((r, i) => (
              <div className="step" key={i} style={{ marginBottom: 6 }}>
                <div className="step-top"><strong>{r.merchant}</strong><span>{inr(r.amount)}</span></div>
                <p>Next due {r.nextDue} ({r.daysUntilDue} days) · {r.category} · seen {r.occurrences} times</p>
              </div>
            ))}
          </section>

          <section className="card">
            <h2 className="card-title">Goals &amp; spending impact <span>{gi.atRiskCount} at risk</span></h2>
            {gi.goals.map((g) => (
              <div className="step" key={g.id} style={{ marginBottom: 6 }}>
                <div className="step-top"><strong>{g.label}</strong><span className={g.onTrack ? "ok" : "bad"}>{g.status}</span></div>
                <p>{g.note}</p>
                <button className="link-btn" onClick={() => postData({ action: "goal_delete", id: g.id })}>Remove</button>
              </div>
            ))}
            <div className="inline-form">
              <input aria-label="Goal name" type="text" placeholder="New goal" value={goalDraft.label} onChange={(e) => setGoalDraft((d) => ({ ...d, label: e.target.value }))} />
              <input aria-label="Goal target" type="number" min="0" placeholder="Target ₹" value={goalDraft.target} onChange={(e) => setGoalDraft((d) => ({ ...d, target: e.target.value }))} />
              <input aria-label="Months left" type="number" min="1" placeholder="Months" value={goalDraft.monthsLeft} onChange={(e) => setGoalDraft((d) => ({ ...d, monthsLeft: e.target.value }))} />
              <button className="btn btn-ghost" onClick={async () => {
                if (!goalDraft.label || !goalDraft.target) return;
                const d = await postData({ action: "goal", goal: goalDraft });
                if (d) setGoalDraft({ label: "", target: "", monthsLeft: "12" });
              }}>Add goal</button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
