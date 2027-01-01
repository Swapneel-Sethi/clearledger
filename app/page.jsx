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
    fetch(`/api/data?sessionId=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then((d) => setData((prev) => (prev ? { ...d, simulation: prev.simulation ?? d.simulation } : d)));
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
    setData((prev) => (prev ? { ...d, simulation: d.simulation ?? prev.simulation } : d));
    if (payload.action !== "simulate") {
      fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, action: "simulate", sim }),
      }).then((r) => r.json()).then((sd) => setData((prev) => (prev ? { ...prev, simulation: sd.simulation ?? null } : sd))).catch(() => {});
    }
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
    return (
      <div className="empty-light">
        <div className="pulse"><i /> Loading your ledger…</div>
      </div>
    );
  }

  return (
    <>
      <header className="nav">
        <div className="nav-inner">
          <a className="wordmark" href="#top" aria-label="ClearLedger home">
            <span className="wordmark-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9cb4e8" strokeWidth="2.4" strokeLinecap="round">
                <path d="M4 6h9M4 12h16M4 18h12M17 5l3 3-3 3" />
              </svg>
            </span>
            ClearLedger
          </a>
          <nav className="nav-links" aria-label="Sections">
            <a className="nav-pill" href="#workspace">Workspace</a>
            <a className="nav-pill" href="#audit">Audit trail</a>
            <a className="nav-pill" href="#ledger">Ledger detail</a>
          </nav>
          <div className="nav-right">
            <span className="nav-status"><i className="dot" /> 8 tools · figures verified</span>
            <button className="btn-tint-dark" onClick={() => postData({ action: "reset" })}>Reset demo</button>
          </div>
        </div>
      </header>

      <section className="hero" id="top">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow eyebrow-dark">Problem Statement 2 · Decision Support</span>
            <h1>From scattered statements to one clear everyday decision.</h1>
            <p className="hero-lead">Upload transactions, track recurring obligations and budgets, then ask natural-language questions grounded in your ledger.</p>
            <div className="hero-actions">
              <button className="btn-primary" onClick={() => run(SAMPLE_QUESTIONS[0])} disabled={loading}>Ask first question</button>
              <button className="btn-glass-dark" onClick={() => run(SCENARIOS[0].question)} disabled={loading}>Test a ₹6L bike purchase</button>
            </div>
          </div>
          <div className="hero-glow" aria-hidden="true" />
        </div>
        <div className="container">
          <div className="stat-row">
            <div className="stat-block"><strong>{inr(snap.avgMonthlyIncome)}</strong><span>Average monthly income</span></div>
            <div className="stat-block"><strong>{inr(snap.avgMonthlySpend)}</strong><span>Average monthly expenses</span></div>
            <div className="stat-block"><strong>{inr(rec.monthlyTotal)}</strong><span>Recurring commitments / month</span></div>
            <div className="stat-block"><strong>{snap.emergencyMonths} mo</strong><span>Emergency cover (target 3)</span></div>
          </div>
        </div>
      </section>

      <main className="canvas">
        {message && (
          <div className="container">
            <div className="status-note" role="status">{message}</div>
          </div>
        )}

        <section className="section" id="workspace">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Your workspace</span>
              <h2 className="heading-1">Ask in plain words. Get a decision you can defend.</h2>
              <p className="body-lg">{snap.transactionCount} seeded transactions are ready. Import your own statement or pick a question to start.</p>
            </div>

            <div className="workspace">
              <div className="rail">
                <section className="card-lav" aria-labelledby="upload-h">
                  <h2 className="heading-2 card-title" id="upload-h">Upload statements</h2>
                  <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,.json" onChange={onFile} className="file-input" aria-label="Upload CSV, TSV, JSON or text statement" />
                  <label className="field-label mt-md" htmlFor="upload-text">Or paste rows: date, merchant, amount</label>
                  <textarea id="upload-text" className="input" rows="3" value={uploadText} onChange={(e) => setUploadText(e.target.value)} placeholder="2026-12-22, BigBasket, -1850" />
                  <div className="btn-row mt-sm">
                    <button className="btn-tint-light" onClick={() => importText(uploadText)} disabled={!uploadText.trim()}>Categorize &amp; import</button>
                  </div>
                </section>

                <section className="card-lav" aria-labelledby="samples-h">
                  <h2 className="heading-2 card-title" id="samples-h">Ask about your data</h2>
                  <div className="stack">
                    {SAMPLE_QUESTIONS.map((q) => (
                      <button key={q} className="row-btn" onClick={() => run(q)} disabled={loading}>
                        <strong>{q}</strong>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="card-lav" aria-labelledby="scenarios-h">
                  <h2 className="heading-2 card-title" id="scenarios-h">What-if scenarios</h2>
                  <div className="stack">
                    {SCENARIOS.map((s) => (
                      <button key={s.title} className="row-btn" onClick={() => run(s.question)} disabled={loading}>
                        <strong>{s.title}</strong><span>{s.subtitle}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="card-lav" aria-labelledby="ask-h" id="ask">
                  <h2 className="heading-2 card-title" id="ask-h">Natural language</h2>
                  <label className="field-label" htmlFor="q">Your question</label>
                  <textarea id="q" className="input" rows="3" value={question} onChange={(e) => setQuestion(e.target.value)} />
                  <div className="btn-row mt-md">
                    <button className="btn-primary btn-block" onClick={() => run(question)} disabled={loading}>
                      {loading ? "Reading ledger…" : "Ask ClearLedger"}
                    </button>
                  </div>
                </section>
              </div>

              <div className="main-col" aria-live="polite">
                <section className="card-surface">
                  {loading && (
                    <div className="empty">
                      <div className="pulse"><i /> Calling ledger tools…</div>
                    </div>
                  )}
                  {!loading && error && (
                    <div className="empty">
                      <span className="eyebrow">Connection</span>
                      <h2 className="heading-2">Agent unavailable</h2>
                      <p className="body-lg">{error}</p>
                      <button className="btn-tint-light" onClick={() => run(question)}>Retry</button>
                    </div>
                  )}
                  {!loading && !error && !active && (
                    <div className="empty">
                      <span className="eyebrow">Start here</span>
                      <h2 className="heading-2">{snap.transactionCount} transactions loaded. Ask a question.</h2>
                      <p className="body-lg">ClearLedger categorizes spending, surfaces recurring commitments, compares budgets, checks goals, and explains every figure with a tool trace.</p>
                      <button className="btn-tint-light" onClick={() => run(SAMPLE_QUESTIONS[0])}>Ask first question</button>
                    </div>
                  )}
                  {!loading && !error && active && (
                    <div>
                      <div>
                        <span className={`verdict ${active.verdict.toLowerCase().replace(" ", "-")}`}>{active.verdict}</span>
                        <p className="memo-question">Question: {active.question}</p>
                        <h2 className="memo-headline">{active.headline}</h2>
                      </div>
                      <p className="memo-analysis">{active.analysis}</p>

                      <span className="section-label">Evidence from ledger tools</span>
                      <ul className="evidence">{active.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>

                      <span className="section-label">Alternative reading</span>
                      <div className="callout">{active.counterargument}</div>

                      <span className="section-label">Action items to consider</span>
                      <ol className="actions">{active.actionItems.map((a, i) => <li key={i}>{a}</li>)}</ol>

                      <div className="confidence-row">
                        <span>Confidence</span>
                        <div className="meter"><i style={{ width: `${active.confidence}%` }} /></div>
                        <strong>{active.confidence}%</strong>
                      </div>
                      <div className="memo-foot">
                        <span className="disclaimer">{active.grounded === false ? "⚠ Unverified estimate · " : "✓ Figures verified · "}Educational data summary, not financial or investment advice.</span>
                        <button className="btn-small" onClick={copyInsight}>{copied ? "Copied ✓" : "Copy LinkedIn insight"}</button>
                      </div>
                    </div>
                  )}
                </section>

                <section className="card-lav" aria-labelledby="monthly-h">
                  <h2 className="heading-2 card-title" id="monthly-h">Monthly financial summary <span className="meta">{summary.month}</span></h2>
                  <div className="triple">
                    <div><span>Income</span><strong className="ok">{inr(summary.income)}</strong></div>
                    <div><span>Expenses</span><strong>{inr(summary.expenses)}</strong></div>
                    <div><span>Net</span><strong className={summary.net < 0 ? "bad" : "ok"}>{inr(summary.net)}</strong></div>
                  </div>
                  <div className="two-col">
                    <div>
                      <span className="section-label section-label-first">Key observations</span>
                      <ul className="evidence">{summary.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
                    </div>
                    <div>
                      <span className="section-label section-label-first">Action items</span>
                      <ol className="actions">{summary.actionItems.map((a, i) => <li key={i}>{a}</li>)}</ol>
                    </div>
                  </div>
                </section>

                {memos.length > 1 && (
                  <section className="card-surface">
                    <h2 className="heading-2 card-title">Earlier answers</h2>
                    {memos.slice(1).map((m, i) => (
                      <div className="history-item" key={i}>
                        <button onClick={() => setMemos((prev) => { const copy = [...prev]; const idx = copy.indexOf(m); copy.splice(idx, 1); return [m, ...copy]; })}>{m.headline}</button>
                        <div>{m.verdict} · {m.confidence}%</div>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="section-night" id="audit">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow eyebrow-dark">Trust layer</span>
              <h2 className="heading-1">Every figure has a receipt.</h2>
              <p className="body-lg">The agent may only state numbers that a ledger tool returned. Watch the call chain, then test your own what-if.</p>
            </div>
            <div className="audit-grid">
              <section className="card-night">
                <h2 className="heading-2 card-title card-title-dark">Agent trace <span className="meta">{active?.trace?.length || 0} tool calls</span></h2>
                {active?.trace?.length ? (
                  <div className="trace">
                    {active.trace.map((t, i) => (
                      <div className="trace-row" key={i}>
                        <div className="trace-top"><code>{t.name}()</code><span>round {t.round} · {t.durationMs}ms</span></div>
                        {Object.keys(t.args || {}).length > 0 && <div className="trace-args">{JSON.stringify(t.args)}</div>}
                        <p>{t.summary}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty">
                    <div className="pulse pulse-dark"><i /> Waiting for a question</div>
                    <p className="body-sm mt-sm">Ask a question to inspect the call chain.</p>
                  </div>
                )}
              </section>

              <section className="card-night">
                <h2 className="heading-2 card-title card-title-dark">Live cashflow simulator</h2>
                <label className="field-label" htmlFor="sim-type">Scenario</label>
                <select id="sim-type" className="input-dark" value={sim.type} onChange={(e) => setSim((s) => ({ ...s, type: e.target.value }))}>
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
                    <p className={`sim-note ${simResult.feasible ? "ok" : "bad"}`}>
                      {simResult.feasible ? "✓ Cash floor holds" : "✕ Cash floor breaks"} — {simResult.reason}
                    </p>
                  </>
                )}
              </section>
            </div>
          </div>
        </section>

        <section className="section" id="ledger">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Ledger detail</span>
              <h2 className="heading-1">Budgets, bills, and goals in one view.</h2>
            </div>
            <div className="detail-grid">
              <section className="card-surface">
                <h2 className="heading-2 card-title">Budget vs actual <span className="meta">{bud.month} · {bud.committedPct}% of income</span></h2>
                {bud.lines.map((l) => (
                  <div className="bar-row" key={l.category}>
                    <div className="bar-top">
                      <span>{l.category}</span>
                      <strong className={l.over ? "bad" : ""}>{inr(l.spent)} / {inr(l.budget)}</strong>
                    </div>
                    <div className="bar"><i className={l.over ? "over" : ""} style={{ width: `${Math.min(100, l.pct)}%` }} /></div>
                    <div className="bar-edit">
                      <input aria-label={`Budget for ${l.category}`} type="number" min="0" step="500" className="input"
                        value={budgetDrafts[l.category] ?? l.budget}
                        onChange={(e) => setBudgetDrafts((d) => ({ ...d, [l.category]: e.target.value }))} />
                      <button className="btn-small" onClick={() => postData({ action: "budget", category: l.category, amount: budgetDrafts[l.category] ?? l.budget })}>Save</button>
                    </div>
                  </div>
                ))}
              </section>

              <div className="detail-side">
                <section className="card-lav">
                  <h2 className="heading-2 card-title">Recurring &amp; subscriptions</h2>
                  <div className="triple">
                    <div><span>Committed / mo</span><strong>{inr(rec.monthlyTotal)}</strong></div>
                    <div><span>Due in 30 days</span><strong>{inr(rec.upcomingTotal)}</strong></div>
                    <div><span>Subscriptions</span><strong>{rec.subscriptions.length}</strong></div>
                  </div>
                  {rec.recurring.slice(0, 8).map((r, i) => (
                    <div className="list-row" key={i}>
                      <div>
                        <strong>{r.merchant}</strong>
                        <p>Next due {r.nextDue} ({r.daysUntilDue} days) · {r.category} · seen {r.occurrences} times</p>
                      </div>
                      <span className="amt">{inr(r.amount)}</span>
                    </div>
                  ))}
                </section>

                <section className="card-surface">
                  <h2 className="heading-2 card-title">Goals &amp; spending impact <span className="meta">{gi.atRiskCount} at risk</span></h2>
                  {gi.goals.map((g) => (
                    <div className="list-row" key={g.id}>
                      <div>
                        <strong>{g.label}</strong>
                        <p>{g.note}</p>
                        <button className="link-btn" onClick={() => postData({ action: "goal_delete", id: g.id })}>Remove</button>
                      </div>
                      <span className={`amt ${g.onTrack ? "ok" : "bad"}`}>{g.status}</span>
                    </div>
                  ))}
                  <div className="inline-form">
                    <input aria-label="Goal name" className="input goal-name" type="text" placeholder="New goal" value={goalDraft.label} onChange={(e) => setGoalDraft((d) => ({ ...d, label: e.target.value }))} />
                    <input aria-label="Goal target" className="input" type="number" min="0" placeholder="Target ₹" value={goalDraft.target} onChange={(e) => setGoalDraft((d) => ({ ...d, target: e.target.value }))} />
                    <input aria-label="Months left" className="input" type="number" min="1" placeholder="Months" value={goalDraft.monthsLeft} onChange={(e) => setGoalDraft((d) => ({ ...d, monthsLeft: e.target.value }))} />
                    <button className="btn-small" onClick={async () => {
                      if (!goalDraft.label || !goalDraft.target) return;
                      const d = await postData({ action: "goal", goal: goalDraft });
                      if (d) setGoalDraft({ label: "", target: "", monthsLeft: "12" });
                    }}>Add goal</button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </section>

        <section className="quote-section">
          <div className="container quote-inner">
            <p className="quote">Bounded tools. Deterministic math. A refusal to guess.</p>
            <p className="quote-attr">ClearLedger · educational data summary, not investment advice</p>
          </div>
        </section>

        <section className="section-cta">
          <div className="container cta-inner">
            <h2 className="heading-1 on-dark">Know before you spend.</h2>
            <p className="body-lg cta-copy">Four sample questions and three money decisions are ready on the seeded ledger.</p>
            <a className="btn-primary" href="#ask">Open workspace</a>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <a className="wordmark" href="#top">
              <span className="wordmark-mark" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9cb4e8" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M4 6h9M4 12h16M4 18h12M17 5l3 3-3 3" />
                </svg>
              </span>
              ClearLedger
            </a>
            <p className="body-sm footer-blurb">Personal CFO decision-support agent. Built for Product Space Agentic AI Hackathon '27, Problem Statement 2 — FinPilot.</p>
          </div>
          <div>
            <h3>Product</h3>
            <ul>
              <li><a href="#workspace">Workspace</a></li>
              <li><a href="#audit">Audit trail</a></li>
              <li><a href="#ledger">Ledger detail</a></li>
            </ul>
          </div>
          <div>
            <h3>Live</h3>
            <ul>
              <li><a href="https://clearledger.swapneelsethi.xyz">clearledger.swapneelsethi.xyz</a></li>
              <li><a href="https://github.com/Swapneel-Sethi/clearledger">GitHub repository</a></li>
            </ul>
          </div>
        </div>
        <div className="container footer-legal">
          <p className="legal">Educational data summary, not financial or investment advice. Seeded demo persona; no real bank connection or login.</p>
          <p className="legal">© 2027 ClearLedger</p>
        </div>
      </footer>
    </>
  );
}
