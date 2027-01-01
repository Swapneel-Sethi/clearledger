# ClearLedger — Personal CFO Agent

Agentic personal finance decision support built for Product Space Agentic AI Hackathon '27 (Problem Statement #2).

## Live
- Custom domain: https://clearledger.swapneelsethi.xyz
- Vercel URL: https://clearledger-chi.vercel.app

No login is needed. Each browser session gets the seeded demo ledger and can reset it from **Reset demo**.

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 10 deterministic engine tests
npm run build      # production build
```
`XKIRO_API_KEY` must be set in the environment (server-side only; never sent to the browser). It is the primary model provider: xKiro OpenAI-compatible API, default model `qwen/qwen3.8-max:free` (override with `XKIRO_MODEL`). `GEMINI_API_KEY` is the second provider (default model `gemini-2.5-flash`, override with `GEMINI_MODEL`): the agent switches to it automatically if xKiro fails. If both fail, a deterministic memo built from tool results is returned.

## Design system
The interface follows the **mercury.com** design template from [opendesignmd.com](https://opendesignmd.com/designs/mercury/): night nav, hero and footer around a light canvas, lavender and white cards, one indigo primary action, translucent secondary pills, and light-weight type. Inter is the font substitute named by the template for Mercury's proprietary arcadia family.

## Deploy
Vercel project `clearledger` (`prj_ALvNE0K8smUJjQL202S78NzyytHs`). Deployment Protection is disabled so judges need no login.
The custom domain `clearledger.swapneelsethi.xyz` has a CNAME record at gen.xyz pointing to `c4073a27c10ae742.vercel-dns-017.com.` and a valid Vercel certificate.

## Structure
- `lib/finance.mjs` — seeded 120-day ledger, deterministic tools, guardrails, cashflow simulator.
- `lib/agent.mjs` — provider chain (xKiro primary, Gemini backup), tool loop, numeric grounding verifier, deterministic fallback memo.
- `lib/store.mjs` — per-session in-memory ledger state.
- `app/page.jsx` + `app/globals.css` + `app/layout.jsx` — single-page decision workspace on the Mercury design system, responsive from 320 px upward.
- `app/api/agent/route.js`, `app/api/data/route.js` — server routes for the agent and the ledger.
- `tests/finance.test.mjs` — engine tests.
- `PRD.md`, `TEST_REPORT.md`, `content/linkedin.md`, `content/demo-script.md` — submission collateral.
