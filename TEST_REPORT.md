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
