# CodeAppCopilotAgent

A **Power Apps Code App** POC that connects a React frontend to a **Microsoft Copilot Studio agent** via the official Power Apps connector. Features a chat UI with multi-turn conversation support.

## What This Is

Power Apps Code Apps let you embed a custom-built React/TypeScript SPA inside Power Apps. This project demonstrates how to wire that app up to a Copilot Studio agent so users can have a live, multi-turn conversation — all within the Power Apps runtime.

## Prerequisites

| Tool | Purpose |
|------|---------|
| [Node.js](https://nodejs.org/) ≥ 18 | Build tooling |
| [Power Platform CLI (`pac`)](https://learn.microsoft.com/en-us/power-platform/developer/cli/introduction) | Deploy to Power Apps |
| A Power Apps environment with a **Copilot Studio agent** published | Target agent to connect to |

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Add the Microsoft Copilot Studio data source

If starting from scratch (not cloning this repo), run:

```bash
pac connection list
# Find the connection with API ID: /providers/Microsoft.PowerApps/apis/shared_microsoftcopilotstudio
# Copy its connectionId

pac code add-data-source -a "shared_microsoftcopilotstudio" -c <connectionId>
```

This auto-generates `src/generated/` and updates `power.config.json`. **Do not edit generated files.**

### 3. Configure your agent

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

```env
VITE_AGENT_NAME=your_agent_schema_name
VITE_NOTIFICATION_URL=https://notificationurlplaceholder
```

**Finding your agent schema name:**
In Copilot Studio → Settings → Channels → Web app, look for the connection string URL:
```
https://{id}.environment.api.powerplatform.com/copilotstudio/dataverse-backed/authenticated/bots/{agentName}/conversations?...
```
The `{agentName}` segment is your schema name (e.g. `cr3e1_myAgent`). Agent names are case-sensitive.

### 4. Publish your agent

In Copilot Studio, click **Publish** to make the latest version available before testing.

## Development

```bash
npm run dev       # Start local dev server at http://localhost:3000
npm run build     # Production build (TypeScript check + Vite bundle)
```

## Deploy to Power Apps

```bash
pac code push     # Upload and publish to your Power Apps environment
```

Open the app from the Power Apps maker portal or player URL.

## Project Structure

```
├── src/
│   ├── App.tsx                          # Chat UI component — main entry point
│   ├── App.css                          # Chat styles (no external UI library)
│   ├── main.tsx                         # React root
│   └── generated/                       # Auto-generated — DO NOT EDIT
│       ├── services/
│       │   └── MicrosoftCopilotStudioService.ts   # Connector service methods
│       └── models/
│           └── MicrosoftCopilotStudioModel.ts     # Response type definitions
├── .power/
│   └── schemas/appschemas/
│       └── dataSourcesInfo.ts           # Auto-generated API schema
├── .env                                 # Local config (gitignored)
├── .env.example                         # Config template (committed)
├── power.config.json                    # Power Apps deployment config
└── vite.config.ts                       # Vite build config
```

## How It Works

### API Method

Only **`ExecuteCopilotAsyncV2`** is supported for sending messages and receiving responses:

```typescript
const result = await MicrosoftCopilotStudioService.ExecuteCopilotAsyncV2(
  AGENT_NAME,                                                      // path param: bot schema name
  { message: text, notificationUrl: NOTIFICATION_URL, agentName: AGENT_NAME },  // request body
  conversationId,                                                  // optional: for multi-turn
)
```

The response is typed as `IOperationResult<void>` in the generated code, but the Power Apps SDK populates `result.data` at runtime. Cast via `result.data as unknown as Record<string, unknown>` to access `lastResponse`, `conversationId`, `responses[]`, etc.

### Why not the other methods?

| Method | Status |
|--------|--------|
| `ExecuteCopilotAsyncV2` | **Use this** — synchronous response proxied via API hub |
| `ExecuteCopilotAsync` (V1) | Returns **501 Not Implemented** |
| `ExecuteCopilot` | Fire-and-forget — only returns `conversationId`, no agent reply |

> **CORS note:** `ExecuteCopilotAsyncV2` requires all three body fields (`message`, `notificationUrl`, `agentName`). Missing `agentName` from the body causes the API hub to redirect the browser directly to `copilotstudio.microsoft.com`, which is blocked by CORS from `apps.powerapps.com`.

### Multi-turn Conversations

The `conversationId` returned in the first response is passed back as the `x-ms-conversation-id` header on subsequent calls, allowing the agent to maintain context across turns.

### Debug Panel

Click the **Debug** button in the chat header to see the raw JSON response from the API under each agent message. All turns are also logged to the browser console as a grouped trace.

## Tech Stack

| | |
|--|--|
| **Runtime** | React 19, TypeScript 5.9 |
| **Build** | Vite 7 |
| **Platform SDK** | `@microsoft/power-apps` 1.0.x |
| **Connector** | `shared_microsoftcopilotstudio` (auto-provisioned via PAC CLI) |

## Troubleshooting

**CORS / network error on first message**
1. Confirm the agent is published in Copilot Studio (Settings → Publish)
2. Run `pac connection list` — verify `shared_microsoftcopilotstudio` is present
3. If stale: `pac code add-data-source -a shared_microsoftcopilotstudio -c <connectionId>`
4. Redeploy: `pac code push`

**"No response received." shown in chat**
- Enable the **Debug** panel to inspect the raw response object
- Check the browser console (`data keys:` and `data (full):` log lines) to see the actual property names the SDK returned
- Response property casing may vary: try `lastResponse`, `LastResponse`, `responses[0]`

**Agent doesn't understand the message**
- Verify the agent name in `.env` matches exactly (case-sensitive)
- Ensure topics are configured and published in Copilot Studio

## References

- [Connect Code Apps to Copilot Studio](https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-copilot-studio)
- [Power Apps Code Apps overview](https://learn.microsoft.com/en-us/power-apps/developer/code-apps/overview)
- [Power Platform CLI reference](https://learn.microsoft.com/en-us/power-platform/developer/cli/reference/code)
