# ClearLedger — Personal CFO Decision Agent

## Problem
Salaried professionals hold fragmented accounts, card debt, SIPs and goals. Spreadsheets answer "what did I spend?" but not "what should I do next, and why is it safe?". Decision paralysis hits hardest when a large purchase, debt prepayment or shock arrives.

## Target user
Aarav Mehta, 29, Product Designer, Bengaluru. Net income ₹1.51L/mo (incl. occasional freelance), ₹1.26L liquid cash, ₹1.82L credit-card debt at 36% APR, ₹25k/mo SIP, three goals. Seeded 120-day transaction ledger (113 transactions); no real user data or login required.

## Solution
A single-screen decision workspace where an agentic CFO calls four deterministic tools, simulates cashflow, checks guardrails, and commits to a defensible verdict.

### Agent architecture
- Model: Gemini 2.5 Flash via server-side REST (`/api/agent`). API key never reaches the browser.
- Tool loop (up to 6 rounds): `get_financial_snapshot`, `guardrail_check`, `analyze_spending`, `simulate_decision`.
- Verifier: every `₹` figure in the output must appear in a tool response or tool argument. One repair round on failure; deterministic grounded memo as hard fallback.
- Memory: last 6 conversation turns passed to the model; decisions rendered as a session history stack.

### Guardrails
1. Emergency fund >= 3 months of essentials (₹2,19,600 target).
2. High-APR debt (>25% APR) flagged before discretionary commitments.
3. Savings rate <20% flagged as thin surplus.

### Key flows
- One-click demo decisions: ₹6L bike purchase, ₹1.5L card prepay vs SIP, rent hike + ₹65k medical shock.
- Free-text follow-up question.
- Live what-if simulator with amount/horizon sliders and 12-month cash bars.
- Copyable LinkedIn insight per decision.

## Success metrics
- Every displayed ₹ figure traceable to a tool call.
- Decision memo includes verdict, recommendation, evidence, counter-argument, assumptions, confidence, next actions.
- Demo works with zero login and under 3 minutes of screen share.

## Scope exclusions
No authentication, database, live bank connectors, real market data, or investment advice. Educational simulation only.
