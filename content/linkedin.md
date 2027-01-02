# LinkedIn streak drafts — tag @Product Space on every post

Rule from kickoff: one post daily on 1, 2, 3 Jan; content quality weighed higher than engagement; likes/comments counted at submission deadline; screenshot required.

## Day 1 — Problem framing (post today, 1 Jan)

Most personal finance apps answer "what did you spend?"
Almost none answer "what should you do next, and will it break you?"

I'm building ClearLedger for the Product Space Agentic AI Hackathon '27.

Seeded profile: ₹1.51L/mo income, ₹1.26L cash, ₹1.82L credit card debt at 36% APR, ₹25k/mo SIP, 3 goals.

Three guardrails fire immediately:
- Emergency fund covers 1.73 months, target 3
- Card interest alone is ₹5,460/month
- Savings rate is 10%

So when someone asks "can I buy a ₹6L bike?", a dashboard shows charts. An agent should say NO, show the exact cash dip, and tell you what to fix first.

Day 1: the app is live. Ledger, deterministic simulator, guardrails and the tool-calling agent loop all work today.
Live app: https://clearledger.swapneelsethi.xyz

What's the money decision you keep postponing because you don't trust the numbers?

@Product Space #AgenticAI #PersonalFinance #BuildInPublic

---

## Day 2 — Agent architecture (2 Jan)

Day 2 of building ClearLedger for @Product Space Agentic AI Hackathon '27.

The hardest part wasn't the LLM. It was stopping it from making up numbers.

ClearLedger runs a tool-calling loop on a primary model (xKiro, Qwen 3.8 Max), with Gemini 2.5 Flash as backup if xKiro fails. If both fail, a deterministic memo is built from tool results. The loop has 8 bounded tools, including:
1. get_financial_snapshot
2. guardrail_check
3. analyze_spending
4. simulate_decision (deterministic 12-month cashflow)

Then a verifier checks every ₹ figure in the memo against actual tool output. If a number isn't grounded, the draft is rejected and rewritten — or replaced with a deterministic memo built straight from tool results.

Example: asked whether to prepay ₹1.5L of 36% APR card debt, the first draft suggested an invented ₹1.2L prepay. Verifier caught it. Final answer: don't dump the lump sum, it drops cash to -₹8,337, below one month of essentials. Protect the buffer and attack the debt monthly instead.

Agentic != longer prompts. Agentic = bounded tools + verifiable arithmetic + a refusal to guess.

Screenshot posted in the comments: the full tool trace behind one decision.

Would you trust an AI money recommendation that can't show its working?

@Product Space #AgenticAI #AIAgents #BuildInPublic

---

## Day 3 — Final demo (3 Jan)

Day 3 / final submission for @Product Space Agentic AI Hackathon '27.

ClearLedger is live: a personal CFO agent that turns a 120-day ledger into one defensible decision.

What it does in under 3 minutes:
- Reads cash, card debt, SIPs, goals, and spending anomalies
- Runs deterministic 12-month simulations for purchases, prepayments, and shocks
- Checks 3 guardrails before approving anything
- Defends a verdict with evidence, a counter-argument, confidence, and next actions
- Shows the full tool trace so every figure is auditable

Biggest lesson: the verifier mattered more than the model. Grounding every ₹ number to a tool result is the difference between a demo that impresses and a product you could actually trust.

Demo video: [paste Drive link]
Live app: https://clearledger.swapneelsethi.xyz

Screenshot posted in the comments: the live app with a real verdict and the full tool trace.

If you had an agent like this looking over your finances tonight, what's the first question you'd ask it?

@Product Space #AgenticAI #PersonalFinance #ProductManagement #BuildInPublic

---

## Publish notes (Day 3)
- Body: paste the Day 3 text as written; replace only the demo video link placeholder with the Drive link (sharing ON).
- Tag syntax for the post tool: `@[Product Space](urn:li:organization:82095176)` in place of the plain `@Product Space`.
- Post as `urn:li:person:FjN-03LRcJ`, then add the app screenshot as an image comment, same as Day 1 and Day 2.
- Save the proof screenshot with the Day 1 and Day 2 shots.

## Engagement checklist
- Post at a time your network is active (evening IST).
- Tag @Product Space in body (not just hashtags).
- Reply to every comment within the first hour; a question at the end boosts comments.
- Do NOT boost/pay or spam; engagement must be organic.
- Capture likes + comments screenshot at the exact deadline time before submitting.
- Submit each post link in the LinkedIn Streak Submission Form.
