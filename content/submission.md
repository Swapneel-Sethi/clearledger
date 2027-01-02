# Submission form answers — ClearLedger

Paste-ready text for the Project Submission Form. The video link is the only placeholder.

## Short fields

**Project name:** ClearLedger — Personal CFO Decision Agent

**Problem statement:** #2 — FinPilot (agentic personal finance decision support)

**Video demo link:** [paste Google Drive video link]

**Live app link:** https://clearledger.swapneelsethi.xyz

**GitHub repository:** https://github.com/Swapneel-Sethi/clearledger

**One-line description:** ClearLedger turns a seeded 120-day ledger into one defensible money decision, with bounded tools, deterministic 12-month maths, a number verifier, and a full tool trace.

## Additional Materials

Paste the text between the two markers below. It is PRD.md followed by TEST_REPORT.md.

===== BEGIN ADDITIONAL MATERIALS =====

# ClearLedger — Personal CFO Decision Agent

## Problem
Salaried professionals hold fragmented accounts, card debt, SIPs and goals. Spreadsheets answer "what did I spend?" but not "what should I do next, and why is it safe?". Decision paralysis hits hardest when a large purchase, debt prepayment or shock arrives.

## Target user
Aarav Mehta, 29, Product Designer, Bengaluru. Net income ₹1.51L/mo (incl. occasional freelance), ₹1.26L liquid cash, ₹1.82L credit-card debt at 36% APR, ₹25k/mo SIP, three goals. Seeded 120-day transaction ledger (113 transactions); no real user data or login required.

## Solution
A single-page decision workspace where an agentic CFO calls eight deterministic tools, simulates cashflow, checks guardrails, and commits to a defensible verdict.

### Interface
Mercury design system from opendesignmd.com: night nav, hero and footer, light canvas with lavender and white cards, indigo primary action pills, dark audit band for the tool trace and simulator, and Inter as the template's open font substitute. Responsive from 320 px to desktop.

### Agent architecture
- Model: xKiro OpenAI-compatible gateway (`https://api.xkiro.com/v1/chat/completions`, default model `qwen/qwen3.8-max:free`) via server-side `/api/agent`. Gemini 2.5 Flash is the automatic backup provider if xKiro fails. Keys never reach the browser.
- Tool loop (up to 7 rounds) over 8 deterministic tools: `get_financial_snapshot`, `analyze_spending`, `get_recurring`, `budget_check`, `goal_impact`, `guardrail_check`, `monthly_summary`, `simulate_decision`.
- Verifier: every `₹` figure in the output must appear in a tool response or tool argument. One repair round on failure; deterministic grounded memo as hard fallback.
- Memory: last 6 conversation turns passed to the model; decisions rendered as a session history stack.

### Guardrails
1. Emergency fund >= 3 months of essentials (₹2,19,600 target).
2. High-APR debt (>25% APR) flagged before discretionary commitments.
3. Savings rate <20% flagged as thin surplus.

### Key flows
- One-click demo decisions: ₹6L bike purchase, ₹1.5L card prepay, rent hike + ₹65k medical shock.
- Free-text follow-up question with earlier answers kept in a session history stack.
- Live what-if simulator with amount/horizon sliders and 12-month cash bars.
- Statement upload (CSV, TSV, JSON, or pasted rows), editable budgets, recurring bills, and goals.
- Copyable LinkedIn insight per decision.

## Success metrics
- Every displayed ₹ figure traceable to a tool call.
- Decision memo includes verdict, recommendation, evidence, counter-argument, assumptions, confidence, next actions.
- Demo works with zero login and under 3 minutes of screen share.

## Scope exclusions
No authentication, database, live bank connectors, real market data, or investment advice. Educational simulation only.

---

# Test Report — ClearLedger

Date: 1 Jan 2027

## Automated tests (`npm test`)
10/10 passing via `node --test tests/*.test.mjs`:
1. Seeded ledger is deterministic and realistic (cash ₹1,26,500, card debt ₹1,82,000, 3 complete months)
2. Auto-categorization maps merchants to categories
3. CSV statement parser normalizes rows and skips invalid rows
4. Spending analysis detects category leader and anomalies (Croma ₹18,400)
5. Recurring payments and subscriptions are identified (3 stable subscriptions)
6. Budget comparison flags overruns
7. Goal impact evaluates feasibility against surplus
8. Monthly summary has observations and action items
9. Simulation rejects the ₹6L purchase and rewards prepayment
10. Guardrails flag emergency fund, high-APR debt, and thin surplus

## Engine fixes verified in this pass
- **Seed subscriptions:** the ledger now has fixed monthly Spotify (₹199), Netflix (₹649), and ChatGPT Plus (₹1,499) charges. Subscription count is 3; committed total is ₹1,16,407/month.
- **Cashflow simulator:** it now projects from the average monthly surplus instead of adding committed spending a second time. A ₹6,00,000 purchase gives a minimum cash of -₹4,58,337 (infeasible). A ₹1,50,000 card prepayment gives a minimum cash of -₹8,337 (below the ₹73,200 essentials floor), ending cash ₹1,58,456, and saves ₹55,196 in interest. A ₹50,000 prepayment stays feasible.
- **Agent fallback:** the deterministic fallback memo comes from ledger engine code, so it is no longer labelled "Unverified estimate".
- **Summary text:** singular/plural wording fixed for subscriptions and budget categories.

## Build (`npm run build`)
Next.js 16.5.3 production build successful. Static `/`, dynamic `/api/agent` and `/api/data`.

## Model provider chain (verified 1 Jan 2027)
- **Primary:** xKiro gateway (`https://api.xkiro.com/v1/chat/completions`), model `qwen/qwen3.8-max:free`, tool calling through the OpenAI-compatible API.
- **Backup:** Gemini 2.5 Flash. The agent moves to it automatically when xKiro fails (tested with a stubbed xKiro 503 and a mocked Gemini reply: `provider: gemini`, `source: model`, `grounded: true`).
- **Last resort:** deterministic memo from tool results.
- **xKiro real runs:** prepay ₹1.5L → AT RISK, lowest cash -₹8,337, ₹1,50,000 interest saved figure from tool, grounded, trace 2 tools. ₹6L bike → AT RISK, lowest cash -₹4,58,337, grounded, trace 2 tools.
- **Simulator type fix:** the tool now normalizes wording like "debt prepayment" to the engine value `prepay_debt`. Before this, the model could send a label the engine did not match.

## End-to-end browser runs (earlier pass with real Gemini 2.5 Flash)
- **Prepay ₹1.5L card debt:** verdict AT RISK, headline "Prepaying ₹1,50,000 drains your cash buffer below safe limits.", footer "✓ Figures verified", tool trace rendered, simulator minimum cash -₹8,337 and ending cash ₹1,58,456.
- **₹6L bike purchase:** verdict AT RISK, headline "A ₹6,00,000 bike purchase exceeds total liquid cash of ₹1,26,500.", footer "✓ Figures verified", tool trace rendered.
- **Reset demo:** ledger restores to the seeded state, and the simulator recomputes 12 months.
- No browser console errors in the runs.

## Visual check
- Mercury design system from opendesignmd.com applied across nav, hero, workspace, audit band, ledger detail, quote, CTA, and footer.
- Screenshots reviewed at 1440 px desktop and 390 px mobile.
- Overflow probe passed at 320, 390, 768, 1024, and 1440 px with no horizontal scroll and no clipped text.
- Real agent answer rendered in the memo at both desktop and mobile widths.

===== END ADDITIONAL MATERIALS =====
