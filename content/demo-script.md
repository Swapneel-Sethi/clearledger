# 3-minute demo script (record in Zoom with your own voice)

Rules: under 3 min, screen share, your voice mandatory (no AI voiceover), face optional, upload recording to Drive with link sharing ON.

## Setup (before hitting record)
- Open `https://clearledger-chi.vercel.app` in the shared window, zoom to ~110%.
- Have the 3 scenario buttons visible on the left.

## 0:00–0:25 — Problem + persona
"Most finance apps tell you what you spent. They don't tell you what to do next. This is ClearLedger, a personal CFO agent built for the Product Space Agentic AI Hackathon. Here's Aarav: ₹1.51L income, ₹1.26L cash, ₹1.82L on a credit card at 36% APR, and three goals. Three guardrails are already red."

## 0:25–1:15 — Decision 1: ₹6L bike (click 'Buy a ₹6L bike?')
"Let's ask the hard question: can he buy a ₹6 lakh bike in cash? Watch the agent trace on the right. It calls get_financial_snapshot, guardrail_check, then runs a deterministic 12-month simulate_decision. Verdict: NO-GO. Cash falls to minus ₹4.64L. Evidence cites exact ledger figures; the counter-argument is shown openly; confidence and next actions follow."

## 1:15–2:10 — Decision 2: prepay card vs SIP (click 'Prepay card or keep SIPs?')
"Now the interesting trade-off: should he dump ₹1.5L into 36% APR debt instead of running ₹25k SIPs? The agent simulates it and flags that a full lump sum drives cash to minus ₹14,153. So it refuses the naive answer: protect the liquidity floor, pause part of the SIP, and attack the debt monthly. Every rupee in the memo is verified against tool output — if the model invents a number, the verifier rejects the draft."

## 2:10–2:40 — Live what-if + LinkedIn insight
"Here's the live simulator: drag the amount slider and the cash projection, lowest cash, debt left, and interest saved recompute instantly. And 'Copy LinkedIn insight' turns each decision into a post-ready takeaway."

## 2:40–2:55 — Close
"ClearLedger: bounded tools, deterministic math, a numeric verifier, and a decision you can actually defend. Built in 3 days for Product Space. Thanks for watching."

## Upload checklist
- Zoom free 3-minute recording (host only) → MP4 in Zoom folder.
- Upload to Google Drive → "Anyone with the link can view" → copy link.
- Paste into Project Submission Form Video Demo Link field.
- Paste PRD.md + TEST_REPORT.md text into Additional Materials.
