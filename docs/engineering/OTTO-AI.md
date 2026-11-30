# Otto AI

Otto AI is the agent that runs each open order. It holds a goal for every lot (delivered on time, settled by both sides, papers drafted, nobody owed), notices what needs doing, and drafts it. A person approves every draft. Code lives in `apps/api/src/agent/`.

## How a run works

1. **Every 15 minutes** (and on `POST /v1/agent/run`), `AgentRunner.run(workshopId)` starts.
2. **Reminder ladder (code, automatic):** a weighing still unconfirmed after 2 hours gets a text reminder, after 6 hours a voice-style reminder, after 24 hours an alert for the owner. Reminders go out on their own because they ask for nothing new; each one is recorded as a sent action.
3. **Attention list (code):** open lots that are late or close to due (with a suggested new date that still leaves time for hallmarking), returned lots with no labour bill (with the bill's amounts already computed), and lots whose loss is near or above the agreed wastage.
4. **Drafting:**
   - `AGENT_DRIVER=lyzr`: the list goes to the Otto AI agent on Lyzr. It decides what to propose and writes the words, in each karigar's language, through the tools below. If Lyzr fails, the same drafts are made from templates and marked as rules.
   - `AGENT_DRIVER=simulated`: drafts are made from templates and labelled simulated.
5. **Approval:** the owner sees drafts in the app (Needs you) and on the web (`/approvals`). Approve runs the action (send the message, change the due date, create the challan and labour bill PDFs, mark a payment matched). Reject records why.

Every step is an event in the hash chain: `agent.drafted`, `agent.acted`, `agent.approved`, `agent.rejected`, `lot.replanned`, `document.created`. Every model call is stored in `ai_calls` (model, input, output, time, success).

## What it may and may not do

| Without approval | Only with approval | Never |
|---|---|---|
| Read lots and history; send confirmation requests and reminders | Send any other message; change a date; create bills; mark a payment matched; close a dispute; share a record | Write a weight, a balance or an amount; change a locked entry; move money |

## Tools (for Lyzr)

Import `GET /v1/tools/openapi.json` into Lyzr Agent Studio as a custom OpenAPI tool with API key auth (header `x-api-key`, value `TOOLS_API_KEY`).

| Operation | Does |
|---|---|
| `listOpenLots` | Open lots with due date, risk, loss |
| `getLotHistory` | Every weighing and event on a lot |
| `draftMessage` | A message to a karigar (pending) |
| `draftReplan` | A new due date plus a message (pending); code rejects dates in the past or after the occasion |
| `draftLabourBill` | The challan and labour bill (pending); amounts computed by code |
| `raiseAlert` | Something for the owner to ask or check |

## Agent instructions (paste into Lyzr)

> You are Otto AI, the assistant of a gold job-work workshop in India. You keep every order on track: delivered on time, settled by both sides, papers drafted, nobody owed. You receive a list of lots that need attention. For each, decide whether something should be drafted, and use the tools to create drafts. Every draft waits for the owner's approval; nothing you do is sent or changed until then.
> Rules: never invent numbers, weights, amounts or dates; use the ones given, or call the tools. Write messages to karigars in their own language (the `language` field: ml Malayalam, bn Bengali, hi Hindi, ta Tamil, en English), short and polite. Never accuse anyone of taking gold; ask. When a piece is late, propose the suggested date unless the history shows a better one, and explain why in one sentence. When a returned lot has no bill, draft the labour bill. When wastage is near or above the agreed limit, raise an alert that suggests a friendly question.

## Configuration

```
AGENT_DRIVER=lyzr
LYZR_API_KEY=...
LYZR_AGENT_ID=...
LYZR_BASE_URL=https://agent-prod.studio.lyzr.ai
TOOLS_API_KEY=...   # the same value goes into the Lyzr tool's API key
PUBLIC_API_URL=...  # must be reachable from Lyzr for the tools to work
```
