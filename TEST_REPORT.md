# Test Report — ClearLedger

Date: 1 Jan 2027

## Automated tests (`npm test`)
7/7 passing via `node --test tests/*.test.mjs`:
- Deterministic 120-day ledger generation
- Snapshot invariants (cash, debt, fixed costs, emergency months, 3 complete months)
- Category aggregation and anomaly detection (Croma ₹18,400)
- ₹6,00,000 cash purchase rejected (negative minimum cash)
- ₹1,50,000 prepayment saves interest and reduces debt
- ₹50,000 prepayment stays feasible
- All 3 guardrail flags present

## Build (`npm run build`)
Next.js 16.5.3 production build successful. Static `/` + dynamic `/api/agent`.

## End-to-end API runs (real Gemini 2.5 Flash)
Three scripted scenario questions executed against `POST /api/agent`:
- All returned `grounded: true` (no unverified ₹ figures).
- Tool chains contained `get_financial_snapshot`, `guardrail_check`, and `simulate_decision`.
- Verdicts matched deterministic simulations: NO-GO (bike), CAUTION/NO-GO (lump-sum prepay), CAUTION (shock).

## Visual check
Verified in Chromium: initial dashboard, guardrail panel, live simulator, and a completed decision memo with 3-step agent trace. No console errors.

## Verification loop
Numeric grounding verifier + one repair round + deterministic fallback guarantees tool-grounded output even on model drift.
