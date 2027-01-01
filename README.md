# ClearLedger — Personal CFO Agent

Agentic personal finance decision support built for Product Space Agentic AI Hackathon '27 (Problem Statement #2).

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 7 deterministic engine tests
npm run build      # production build
```
`GEMINI_API_KEY` must be set in the environment (server-side only; never sent to the browser).

## Deploy
Vercel project `clearledger`, production URL `https://clearledger-chi.vercel.app`.
Deployment Protection disabled so judges need no login.
Custom domain `clearledger.swapneelsethi.xyz` added in Vercel; DNS CNAME must be set at gen.xyz to `c4073a27c10ae742.vercel-dns-017.com.`.

## Structure
- `lib/finance.mjs` — seeded 120-day ledger, deterministic tools, guardrails, cashflow simulator.
- `lib/agent.mjs` — Gemini 2.5 Flash tool loop, numeric grounding verifier, deterministic fallback memo.
- `app/page.jsx` + `app/globals.css` — single-screen decision workspace.
- `app/api/agent/route.js` — server route holding the API key.
- `tests/finance.test.mjs` — engine tests.
- `PRD.md`, `TEST_REPORT.md`, `content/linkedin.md`, `content/demo-script.md` — submission collateral.
