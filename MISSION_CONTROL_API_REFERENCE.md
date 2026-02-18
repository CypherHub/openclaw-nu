# Mission Control Dashboard — API & Data Reference

## OpenClaw Gateway RPC Interface

All communication uses WebSocket JSON-RPC 2.0 protocol.

### Connection Handshake

**Client → Gateway:**
```json
{
  "type": "req",
  "id": "req-1",
  "method": "connect",
  "params": {
    "minProtocol": 1,
    "maxProtocol": 1,
    "client": {
      "id": "dashboard-1703001600000",
      "displayName": "Mission Control Dashboard",
      "version": "1.0.0",
      "platform": "browser",
      "mode": "ui"
    },
    "auth": { "token": "gateway-token-here" }
  }
}
```

**Gateway → Client:**
```json
{
  "type": "res",
  "id": "req-1",
  "ok": true,
  "payload": {
    "ok": true,
    "protocol": 1
  }
}
```

---

## Existing RPC Methods (Used by Dashboard)

### agents.list
**Request:**
```json
{
  "type": "req",
  "id": "req-123",
  "method": "agents.list",
  "params": {}
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-123",
  "ok": true,
  "payload": {
    "defaultId": "main",
    "mainKey": "agent:main:main",
    "scope": "per-sender",
    "agents": [
      {
        "id": "main",
        "name": "Main Assistant",
        "emoji": "🤖",
        "workspace": "/home/user/.openclaw/agents/main",
        "model": "claude-opus-4.5"
      },
      {
        "id": "research",
        "name": "Research Agent",
        "emoji": "🔍",
        "workspace": "/home/user/.openclaw/agents/research",
        "model": "claude-opus-4.5"
      },
      {
        "id": "code",
        "name": "Code Agent",
        "emoji": "💻",
        "workspace": "/home/user/.openclaw/agents/code",
        "model": "claude-opus-4.5"
      }
    ]
  }
}
```

### sessions.list
**Request:**
```json
{
  "type": "req",
  "id": "req-124",
  "method": "sessions.list",
  "params": {
    "activeMinutesMin": 0,
    "limit": 100
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-124",
  "ok": true,
  "payload": {
    "sessions": [
      {
        "key": "kanban:1703001600000",
        "sessionId": "sess-abc123",
        "agentId": "code",
        "label": "Fix login bug",
        "updatedAt": 1703003600000,
        "model": "claude-opus-4.5",
        "modelProvider": "anthropic",
        "inputTokens": 145678,
        "outputTokens": 89123,
        "totalTokens": 234801,
        "contextTokens": 200000,
        "estimatedCost": 2.34,
        "kanbanColumn": "review",
        "kanbanTitle": "Fix login bug",
        "kanbanDescription": "Update OAuth to support MFA",
        "kanbanCreatedAt": 1703001600000,
        "kanbanStartedAt": 1703001700000,
        "origin": {
          "label": "Dashboard Task",
          "provider": "dashboard"
        }
      }
    ]
  }
}
```

### sessions.preview
**Request:**
```json
{
  "type": "req",
  "id": "req-125",
  "method": "sessions.preview",
  "params": {
    "key": "kanban:1703001600000",
    "lines": 50
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-125",
  "ok": true,
  "payload": {
    "messages": [
      {
        "role": "user",
        "content": "Fix the login bug in auth.ts"
      },
      {
        "role": "assistant",
        "content": "I'll help fix the login bug. Let me first examine the auth.ts file...",
        "usage": {
          "input": 1250,
          "output": 856,
          "cacheRead": 0,
          "cacheWrite": 500,
          "totalTokens": 2606
        },
        "model": "claude-opus-4.5",
        "provider": "anthropic"
      },
      {
        "role": "user",
        "content": "Show me /context detail"
      },
      {
        "role": "assistant",
        "content": "Context breakdown:\n- System prompt: 2,345 chars\n- History: 5,678 chars\n- Tools: 1,234 chars\n- Files: 3,456 chars",
        "usage": {
          "input": 2150,
          "output": 425,
          "cacheRead": 0,
          "cacheWrite": 0,
          "totalTokens": 2575
        }
      }
    ]
  }
}
```

### sessions.patch
**Request:**
```json
{
  "type": "req",
  "id": "req-126",
  "method": "sessions.patch",
  "params": {
    "key": "kanban:1703001600000",
    "patch": {
      "kanbanColumn": "done",
      "deliverableUrl": "https://github.com/repo/pull/42",
      "updatedAt": 1703003650000
    }
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-126",
  "ok": true,
  "payload": {
    "ok": true
  }
}
```

### usage.cost
**Request:**
```json
{
  "type": "req",
  "id": "req-127",
  "method": "usage.cost",
  "params": {}
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-127",
  "ok": true,
  "payload": {
    "updatedAt": 1703003650000,
    "days": 7,
    "totals": {
      "input": 2456789,
      "output": 1234567,
      "cacheRead": 45678,
      "cacheWrite": 23456,
      "totalTokens": 3760490,
      "totalCost": 45.67,
      "inputCost": 36.85,
      "outputCost": 92.59,
      "cacheReadCost": 0.07,
      "cacheWriteCost": 0.70
    },
    "daily": [
      {
        "date": "2023-12-20",
        "tokens": 234567,
        "cost": 5.23,
        "messages": 45,
        "toolCalls": 12,
        "errors": 0
      }
    ],
    "models": [
      {
        "provider": "anthropic",
        "model": "claude-opus-4.5",
        "count": 156,
        "totals": {
          "input": 2456789,
          "output": 1234567,
          "totalTokens": 3691356,
          "totalCost": 42.15
        }
      }
    ]
  }
}
```

### agent
**Request (Execute Task):**
```json
{
  "type": "req",
  "id": "req-128",
  "method": "agent",
  "params": {
    "agentId": "code",
    "sessionKey": "kanban:1703001600000",
    "message": "Continue working on this task",
    "thinking": "high",
    "timeout": 120
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-128",
  "ok": true,
  "payload": {
    "result": "Successfully fixed the OAuth integration to support multi-factor authentication. Updated auth.ts with new MFA handler.",
    "sessionId": "sess-abc123",
    "sessionKey": "kanban:1703001600000",
    "usage": {
      "input": 156234,
      "output": 78945,
      "totalTokens": 235179,
      "cost": 2.34
    },
    "model": "claude-opus-4.5",
    "provider": "anthropic"
  }
}
```

---

## New Dashboard RPC Methods (To Implement)

### dashboard.tasks.list
Get all tasks with aggregated metadata and metrics.

**Request:**
```json
{
  "type": "req",
  "id": "req-200",
  "method": "dashboard.tasks.list",
  "params": {}
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-200",
  "ok": true,
  "payload": {
    "tasks": [
      {
        "id": "kanban:1703001600000",
        "sessionId": "sess-abc123",
        "agentId": "code",
        "title": "Fix login bug",
        "description": "Update OAuth to support MFA",
        "column": "review",
        "createdAt": 1703001600000,
        "startedAt": 1703001700000,
        "completedAt": 1703003600000,
        "inputTokens": 145678,
        "outputTokens": 89123,
        "totalTokens": 234801,
        "estimatedCost": 2.34,
        "deliverableUrl": "https://github.com/repo/pull/42",
        "agent": {
          "id": "code",
          "name": "Code Agent",
          "emoji": "💻"
        }
      }
    ],
    "totalTokens": 3760490,
    "totalCost": 45.67,
    "taskCounts": {
      "draft": 2,
      "todo": 5,
      "in-progress": 3,
      "review": 2,
      "done": 12
    }
  }
}
```

### dashboard.task.detail
Get full metrics and transcript for a task.

**Request:**
```json
{
  "type": "req",
  "id": "req-201",
  "method": "dashboard.task.detail",
  "params": {
    "sessionKey": "kanban:1703001600000"
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-201",
  "ok": true,
  "payload": {
    "metrics": {
      "llmCallCount": 42,
      "llmCallHistory": [
        {
          "timestamp": 1703001700000,
          "model": "claude-opus-4.5",
          "provider": "anthropic",
          "inputTokens": 1250,
          "outputTokens": 856,
          "cacheReadTokens": 0,
          "cacheWriteTokens": 500,
          "cost": 0.042,
          "stopReason": "end_turn"
        }
      ],
      "tokenBreakdown": {
        "systemPrompt": 2345,
        "conversationHistory": 98765,
        "tools": 5678,
        "injectedFiles": 34567,
        "totalInput": 145678,
        "totalOutput": 89123,
        "totalCacheRead": 0,
        "totalCacheWrite": 500
      },
      "costBreakdown": {
        "inputCost": 2.19,
        "outputCost": 6.68,
        "cacheReadCost": 0.0,
        "cacheWriteCost": 0.15,
        "totalCost": 9.02
      },
      "toolCalls": [
        {
          "name": "bash",
          "count": 8,
          "successCount": 7,
          "errorCount": 1
        },
        {
          "name": "read_file",
          "count": 12,
          "successCount": 12,
          "errorCount": 0
        }
      ],
      "avgLatencyMs": 2300,
      "maxLatencyMs": 5800,
      "minLatencyMs": 800
    },
    "transcript": [
      {
        "role": "user",
        "content": "Fix the login bug in auth.ts"
      },
      {
        "role": "assistant",
        "content": "I'll help fix the login bug...",
        "usage": {
          "input": 1250,
          "output": 856,
          "totalTokens": 2106
        }
      }
    ]
  }
}
```

### dashboard.task.move
Move a task to a different kanban column.

**Request:**
```json
{
  "type": "req",
  "id": "req-202",
  "method": "dashboard.task.move",
  "params": {
    "sessionKey": "kanban:1703001600000",
    "toColumn": "done",
    "timestamp": 1703003650000
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-202",
  "ok": true,
  "payload": {
    "ok": true
  }
}
```

### dashboard.task.create
Create a new task (spawn session + agent).

**Request:**
```json
{
  "type": "req",
  "id": "req-203",
  "method": "dashboard.task.create",
  "params": {
    "agentId": "code",
    "title": "Fix login bug",
    "description": "Update OAuth to support multi-factor authentication"
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-203",
  "ok": true,
  "payload": {
    "sessionKey": "kanban:1703001600000",
    "sessionId": "sess-abc123"
  }
}
```

### dashboard.task.update
Update task metadata (title, deliverable, etc.).

**Request:**
```json
{
  "type": "req",
  "id": "req-204",
  "method": "dashboard.task.update",
  "params": {
    "sessionKey": "kanban:1703001600000",
    "kanbanTitle": "Fix login bug (URGENT)",
    "deliverableUrl": "https://github.com/repo/pull/42"
  }
}
```

**Response:**
```json
{
  "type": "res",
  "id": "req-204",
  "ok": true,
  "payload": {
    "ok": true
  }
}
```

---

## System Events (WebSocket Push)

### agent event
Emitted when an agent sends a message or completes a task.

```json
{
  "type": "event",
  "event": "agent",
  "payload": {
    "sessionId": "sess-abc123",
    "sessionKey": "kanban:1703001600000",
    "agentId": "code",
    "status": "progress",
    "message": "Analyzing the codebase...",
    "usage": {
      "input": 2500,
      "output": 1200,
      "totalTokens": 3700
    },
    "cost": 0.045
  }
}
```

### presence event
Emitted periodically to indicate agent/gateway health.

```json
{
  "type": "event",
  "event": "presence",
  "payload": {
    "timestamp": 1703003650000,
    "heartbeat": {
      "enabled": true,
      "agents": [
        {
          "agentId": "code",
          "enabled": true,
          "lastRun": 1703003600000
        }
      ]
    }
  }
}
```

### health event
Emitted when gateway health status changes.

```json
{
  "type": "event",
  "event": "health",
  "payload": {
    "status": "ok",
    "channels": {
      "whatsapp": "connected",
      "telegram": "connected"
    },
    "services": {
      "gateway": "healthy",
      "models": "healthy"
    }
  }
}
```

---

## Data Types (TypeScript)

### Agent
```typescript
interface Agent {
  id: string;
  name?: string;
  emoji?: string;
  workspace?: string;
  model?: string;
  skills?: string[];
}
```

### SessionEntry (In sessions.json)
```typescript
interface SessionEntry {
  // Core
  sessionId: string;
  sessionKey?: string;
  updatedAt: number;
  
  // Agent assignment
  agentId?: string;
  
  // Model tracking
  model?: string;
  modelProvider?: string;
  contextTokens?: number;
  
  // Usage tracking
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  totalTokensFresh?: boolean;
  estimatedCost?: number;
  
  // Kanban board (NEW)
  kanbanColumn?: "draft" | "todo" | "in-progress" | "review" | "done";
  kanbanTitle?: string;
  kanbanDescription?: string;
  kanbanCreatedAt?: number;
  kanbanStartedAt?: number;
  kanbanCompletedAt?: number;
  
  // Deliverable (NEW)
  deliverableUrl?: string;
  deliverableType?: "text" | "code" | "file" | "url";
  
  // Standard
  label?: string;
  origin?: {
    label?: string;
    provider?: string;
    chatType?: string;
    from?: string;
    to?: string;
  };
  thinkingLevel?: string;
  verboseLevel?: string;
  skillsSnapshot?: Record<string, boolean>;
  compactionCount?: number;
  systemPromptReport?: {
    chars: number;
    sections: Array<{ name: string; chars: number }>;
  };
}
```

### Task (Dashboard Model)
```typescript
interface Task {
  id: string;                      // sessionKey
  sessionId: string;
  agentId: string;
  title: string;
  description?: string;
  column: "draft" | "todo" | "in-progress" | "review" | "done";
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCost?: number;
  deliverableUrl?: string;
}
```

### TaskMetrics
```typescript
interface TaskMetrics {
  llmCallCount: number;
  llmCallHistory: Array<{
    timestamp: number;
    model: string;
    provider: string;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    cost: number;
    stopReason?: string;
  }>;
  tokenBreakdown: {
    systemPrompt: number;
    conversationHistory: number;
    tools: number;
    injectedFiles: number;
    totalInput: number;
    totalOutput: number;
    totalCacheRead: number;
    totalCacheWrite: number;
  };
  costBreakdown: {
    inputCost: number;
    outputCost: number;
    cacheReadCost: number;
    cacheWriteCost: number;
    totalCost: number;
  };
  toolCalls: Array<{
    name: string;
    count: number;
    successCount: number;
    errorCount: number;
  }>;
  avgLatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
}
```

---

## Error Responses

### Invalid Request
```json
{
  "type": "res",
  "id": "req-999",
  "ok": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Invalid parameters: kanbanColumn must be one of draft|todo|in-progress|review|done"
  }
}
```

### Not Found
```json
{
  "type": "res",
  "id": "req-999",
  "ok": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Session not found: kanban:1703001600000"
  }
}
```

### Timeout
```json
{
  "type": "res",
  "id": "req-999",
  "ok": false,
  "error": {
    "code": "TIMEOUT",
    "message": "RPC method agent timed out after 120s"
  }
}
```

### Unauthorized
```json
{
  "type": "res",
  "id": "req-999",
  "ok": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid or missing authentication token"
  }
}
```

---

## Example Workflow

### Step 1: Connect
```typescript
const client = new DashboardGatewayClient("ws://localhost:18789", token);
await client.connect();
```

### Step 2: Load initial data
```typescript
const agentsRes = await client.rpc("agents.list", {});
const tasksRes = await client.rpc("dashboard.tasks.list", {});
```

### Step 3: User creates task
```typescript
const createRes = await client.rpc("dashboard.task.create", {
  agentId: "code",
  title: "Implement payment gateway",
  description: "Add Stripe integration to checkout"
});
// → sessionKey: "kanban:1703005400000" (Draft)
```

### Step 4: User moves to Todo
```typescript
await client.rpc("dashboard.task.move", {
  sessionKey: "kanban:1703005400000",
  toColumn: "todo",
  timestamp: Date.now()
});
// Updates sessions.json {kanbanColumn: "todo"}
```

### Step 5: Agent executes
```typescript
const agentRes = await client.rpc("agent", {
  agentId: "code",
  sessionKey: "kanban:1703005400000",
  message: "Implement payment gateway integration"
});
// Agent runs, accumulates tokens/costs
// Events stream progress
```

### Step 6: Agent completes
```typescript
await client.rpc("dashboard.task.move", {
  sessionKey: "kanban:1703005400000",
  toColumn: "review",
  timestamp: Date.now()
});

await client.rpc("dashboard.task.update", {
  sessionKey: "kanban:1703005400000",
  deliverableUrl: "https://github.com/repo/pull/99"
});
```

### Step 7: Dashboard displays metrics
```typescript
const detailRes = await client.rpc("dashboard.task.detail", {
  sessionKey: "kanban:1703005400000"
});

// metrics: {
//   llmCallCount: 67,
//   tokenBreakdown: { input: 234567, output: 156789, ... },
//   costBreakdown: { totalCost: 4.56, ... },
// }
```

### Step 8: User approves
```typescript
await client.rpc("dashboard.task.move", {
  sessionKey: "kanban:1703005400000",
  toColumn: "done",
  timestamp: Date.now()
});
// Task archived, metrics preserved
```

---

## Model Pricing Reference

Used for cost estimation in metrics extractor.

```typescript
const MODEL_PRICING = {
  anthropic: {
    "claude-opus-4.5": {
      input: 15,        // $ per 1M input tokens
      output: 75,       // $ per 1M output tokens
      cacheRead: 1.5,   // $ per 1M cache read tokens
      cacheWrite: 30,   // $ per 1M cache write tokens
    },
    "claude-3-5-sonnet": {
      input: 3,
      output: 15,
      cacheRead: 0.3,
      cacheWrite: 6,
    },
  },
  openai: {
    "gpt-4o": {
      input: 2.5,
      output: 10,
      cacheRead: 0.5,
      cacheWrite: 5,
    },
  },
};
```

---

## Debugging Tips

### Check WebSocket connection
```typescript
client.onAgentEvent((event) => {
  console.log("Agent event:", event);
});

client.onHealthUpdate((health) => {
  console.log("Health:", health);
});
```

### Verify session persistence
```bash
cat ~/.openclaw/agents/code/sessions/sessions.json | jq '.["kanban:1703001600000"]'
```

### Parse transcript for debugging
```bash
tail -n 20 ~/.openclaw/agents/code/sessions/kanban:1703001600000.jsonl | jq .
```

### Monitor gateway logs
```bash
openclaw gateway run --verbose
# Look for "dashboard" messages
```

---

## Quick Reference

| Task | RPC Method | Parameters |
|------|-----------|-----------|
| List agents | `agents.list` | - |
| List tasks | `dashboard.tasks.list` | - |
| Get task details | `dashboard.task.detail` | sessionKey |
| Create task | `dashboard.task.create` | agentId, title, description |
| Move task | `dashboard.task.move` | sessionKey, toColumn |
| Update task | `dashboard.task.update` | sessionKey, kanbanTitle, deliverableUrl |
| Execute task | `agent` | agentId, sessionKey, message |
| Get costs | `usage.cost` | - |

---

**See also:** `MISSION_CONTROL_DASHBOARD.md` for full architecture
