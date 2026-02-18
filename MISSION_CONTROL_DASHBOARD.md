# Mission Control Dashboard — Architecture & Implementation Guide

## Overview
A real-time dashboard for managing multi-agent tasks with full transparency into LLM usage, token consumption, and task progress.

## System Architecture

### 1. Core Components Available in OpenClaw

#### A. Agent Management System
- **Location**: `src/agents/`, `src/config/`
- **Key Features**:
  - Multi-agent support (`agents.list`)
  - Per-agent configuration (model, skills, workspace)
  - Agent identity, metadata, and settings
  - **RPC Method**: `agents.list` returns agents with metadata

#### B. Session Management (Task Container)
- **Location**: `src/config/sessions/`
- **Files**: `~/.openclaw/agents/{agentId}/sessions/sessions.json`
- **Session Entry Structure**:
  ```typescript
  {
    sessionId: string;
    updatedAt: number;
    sessionKey: string;        // scope key
    model?: string;
    modelProvider?: string;
    inputTokens?: number;      // Last response input tokens
    outputTokens?: number;     // Last response output tokens
    totalTokens?: number;      // Context usage (not cumulative sum)
    contextTokens?: number;    // Max context window
    label?: string;            // User-assigned label
    displayName?: string;      // For UI
    origin?: { label?, provider?, chatType?, from?, to? };
    thinkingLevel?: string;
    verboseLevel?: string;
    skillsSnapshot?: { [skillName]: bool };
    compactionCount?: number;
    systemPromptReport?: { chars, sections };
  }
  ```
- **RPC Methods**:
  - `sessions.list` — List all sessions for agents
  - `sessions.patch` — Update session metadata (label, thinking, verbose)
  - `sessions.preview` — Get session transcript preview
  - `sessions.reset` — Clear session state

#### C. Token Usage & Cost Tracking
- **Location**: `src/infra/session-cost-usage.ts`
- **Tracked Metrics**:
  ```typescript
  {
    input: number;              // Input tokens
    output: number;             // Output tokens
    cacheRead: number;          // Cache read tokens
    cacheWrite: number;         // Cache write tokens
    totalTokens: number;        // Total
    totalCost: number;          // $ estimate
    inputCost?: number;
    outputCost?: number;
    cacheReadCost?: number;
    cacheWriteCost?: number;
    missingCostEntries?: number;
    firstActivity?: number;     // Timestamp
    lastActivity?: number;      // Timestamp
    dailyBreakdown?: Array<{ date, tokens, cost }>;
  }
  ```
- **RPC Method**: `usage.cost` — Get aggregated cost summary

#### D. Task Execution (Subagents)
- **Location**: `src/agents/subagent-*.ts`
- **Key Types**:
  ```typescript
  type SubagentRunRecord = {
    runId: string;
    childSessionKey: string;
    requesterSessionKey: string;
    task: string;               // Task description
    label?: string;
    model?: string;
    runTimeoutSeconds?: number;
    createdAt: number;
    completedAt?: number;
    status: "pending" | "running" | "completed" | "failed";
    outcome?: SubagentRunOutcome;
  };
  ```
- **RPC Method**: `agent` — Execute agent with a task

#### E. Message Queue System
- **Location**: `src/auto-reply/reply/queue/`
- **Modes**: `steer`, `followup`, `collect`, `queue`, `interrupt`
- **Queue State**:
  ```typescript
  {
    items: FollowupRun[];
    draining: boolean;
    lastEnqueuedAt: number;
    mode: QueueMode;
    cap: number;
    droppedCount: number;
    summaryLines: string[];
  }
  ```

#### F. Gateway Protocol (WebSocket RPC)
- **Location**: `src/gateway/`
- **Connection**: WebSocket with JSON-RPC 2.0
- **Auth**: Token-based or password
- **Key Capabilities**:
  - Real-time method calls
  - Bidirectional streaming (agent events)
  - System events (`agent`, `presence`, `tick`, `health`)

---

## Dashboard Architecture

### Data Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     Mission Control Dashboard                    │
│                    (Browser + WebSocket RPC)                    │
├────────────────┬──────────────────────────┬──────────────────────┤
│   Left Panel   │      Kanban Board        │  Transparency Panel  │
├────────────────┼──────────────────────────┼──────────────────────┤
│ Agent List (6) │ Draft │ Todo │ Progress  │ Task Metrics         │
│  ├─ Status     │ Review│ Done │          │  ├─ LLM Calls        │
│  ├─ Current    │       │       │          │  ├─ Token Usage      │
│  │   Task      │       │       │          │  ├─ Token Breakdown  │
│  ├─ Skills     │       │       │          │  ├─ Cost Estimate    │
│  └─ Usage      │       │       │          │  └─ Latency         │
│                │       │       │          │                      │
└────────────────┴──────────────────────────┴──────────────────────┘
       ↓                ↓                            ↓
┌─────────────────────────────────────────────────────────────────┐
│                     Gateway RPC Methods                          │
├────────────────────────────────────────────────────────────────┤
│ agents.list              → Agent metadata, config               │
│ sessions.list            → Task sessions per agent              │
│ sessions.patch           → Update task metadata                 │
│ sessions.preview         → Get task history/transcript          │
│ usage.cost               → Token usage + cost summary           │
│ agent                    → Execute agent (create new task)      │
│ System Events (WebSocket)→ Real-time agent status updates       │
└─────────────────────────────────────────────────────────────────┘
       ↓
┌─────────────────────────────────────────────────────────────────┐
│                    OpenClaw State on Disk                       │
├────────────────────────────────────────────────────────────────┤
│ sessions.json            → Metadata + token tracking            │
│ *.jsonl (transcripts)    → Message history per session          │
│ Cost index               → Historical usage tracking            │
└─────────────────────────────────────────────────────────────────┘
```

---

## Implementation Roadmap

### Phase 1: Dashboard UI Structure

#### 1.1 Setup Web UI Project
```bash
# Create a new UI module (or extend existing ui/)
mkdir -p src/control-ui
# Already exists at src/control-ui/ but minimal
```

**Key Files to Create**:
- `src/control-ui/index.html` — Main dashboard HTML
- `src/control-ui/main.ts` — Dashboard initialization
- `src/control-ui/styles/dashboard.css` — Grid layout (left panel, kanban, metrics)
- `src/control-ui/components/agent-list.ts` — Left sidebar with 6 agents
- `src/control-ui/components/kanban-board.ts` — 5-column board
- `src/control-ui/components/transparency-panel.ts` — Metrics display

#### 1.2 Gateway Client Connection
```typescript
// src/control-ui/gateway-client.ts
class DashboardGatewayClient {
  connect(gatewayUrl: string, token?: string) {
    const ws = new WebSocket(gatewayUrl);
    // Implement Gateway protocol handshake
    // Subscribe to system events: "agent", "presence", "tick"
  }
  
  async listAgents() {
    return this.rpc("agents.list", {});
  }
  
  async listSessions() {
    return this.rpc("sessions.list", {});
  }
  
  async getCostSummary() {
    return this.rpc("usage.cost", {});
  }
  
  subscribeToAgentEvents(callback) {
    // Listen to "agent" system events for real-time updates
  }
}
```

#### 1.3 Expand `src/gateway/server-methods/` with New RPC Methods

**New Methods Needed**:
1. `dashboard.tasks.list` — Get all tasks (sessions) with unified metadata
2. `dashboard.agents-with-status` — Agents + current agents running
3. `dashboard.task.detail` — Full task transcript + usage breakdown
4. `dashboard.task.move` — Move task between kanban columns
5. `dashboard.task.create` — Create new task (agent.call)

**Example Implementation**:
```typescript
// src/gateway/server-methods/dashboard.ts
export const dashboardHandlers: GatewayRequestHandlers = {
  "dashboard.tasks.list": async ({ respond, context }) => {
    const tasks = await listAllTasksWithMetadata(context);
    respond(true, { tasks });
  },
  
  "dashboard.task.detail": async ({ params, respond, context }) => {
    const { sessionKey } = params;
    const usage = await loadSessionCostSummary(sessionKey);
    const transcript = await loadSessionTranscript(sessionKey);
    const toolCalls = extractToolCallsFromTranscript(transcript);
    respond(true, {
      usage,
      transcript,
      toolCalls,
      llmCallCount: countLlmCalls(transcript),
    });
  },
  
  "dashboard.task.move": async ({ params, respond, context }) => {
    const { sessionKey, toColumn } = params;
    // Update session.json with kanban state
    await updateSessionStoreEntry({ sessionKey, kanbanColumn: toColumn });
    respond(true, { ok: true });
  },
};
```

---

### Phase 2: Agent List (Left Panel)

#### 2.1 Agent Display Card
```typescript
// src/control-ui/components/agent-list.ts
interface AgentCard {
  agentId: string;
  name: string;
  emoji?: string;
  isOnline: boolean;
  currentTask?: {
    sessionId: string;
    description: string;
    column: "draft" | "todo" | "in-progress" | "review" | "done";
    percentComplete: number;
  };
  totalTokensThisSession: number;
  estimatedCost: number;
  skills: string[];  // From skillsSnapshot
}
```

#### 2.2 Real-Time Status Updates
- Listen to `system-presence` events (periodic heartbeat)
- Poll `sessions.list` every 2-3 seconds for active agents
- Cache agent list, update on `agents.list` changes

#### 2.3 Agent Specialization Labels
```typescript
// Add to config or hardcode in dashboard
const AGENT_SPECIALIZATIONS = {
  "research": "🔍 Research & Analysis",
  "code": "💻 Code Development",
  "writing": "✍️ Content Writing",
  "design": "🎨 Design & UI",
  "data": "📊 Data Processing",
  "testing": "🧪 QA & Testing",
};

// Map agent skills to specialization
function getAgentSpecialization(agentId: string, skillsSnapshot: Record<string, boolean>) {
  // Heuristic: if agent has these skills → specialization
  // Or: store in config as agents[i].specialization
}
```

---

### Phase 3: Kanban Board (Right Panel)

#### 3.1 Column Structure
```typescript
type KanbanColumn = "draft" | "todo" | "in-progress" | "review" | "done";

interface TaskCard {
  id: string;               // sessionId
  title: string;            // User-provided or auto-summary
  description?: string;
  assignedAgent: string;    // agentId
  column: KanbanColumn;
  
  // Progress tracking
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  
  // Metrics
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCost?: number;
  llmCallCount?: number;
  
  // Task properties
  deliverable?: {
    type: "text" | "code" | "file" | "link";
    preview?: string;
    url?: string;
  };
}
```

#### 3.2 Column Persistence
Store task-to-column mapping in `SessionEntry`:
```typescript
// Extend SessionEntry
{
  sessionId: string;
  kanbanColumn?: KanbanColumn;  // NEW
  kanbanTitle?: string;          // NEW - user-provided task name
  kanbanDescription?: string;    // NEW - task details
  deliverableUrl?: string;       // NEW - for review/done
}
```

#### 3.3 Drag-and-Drop Movement
```typescript
// When user drags task from "in-progress" → "review"
async function moveTaskToColumn(sessionKey: string, toColumn: KanbanColumn) {
  await gateway.rpc("dashboard.task.move", { sessionKey, toColumn });
  // Or use existing:
  await gateway.rpc("sessions.patch", {
    key: sessionKey,
    patch: { kanbanColumn: toColumn, updatedAt: Date.now() }
  });
}
```

---

### Phase 4: Transparency Panel (Right Side)

#### 4.1 Task-Level Metrics
When a task is selected in Kanban:
```typescript
interface TaskMetrics {
  // LLM Usage
  llmCallCount: number;          // Total API calls
  llmCallHistory: Array<{
    timestamp: number;
    model: string;
    provider: string;
    inputTokens: number;
    outputTokens: number;
    cost: number;
    stopReason?: string;
  }>;
  
  // Token Breakdown
  tokenBreakdown: {
    systemPrompt: number;
    conversationHistory: number;
    injectedFiles: number;
    tools: number;
    totalInput: number;
    totalOutput: number;
    cacheRead: number;
    cacheWrite: number;
  };
  
  // Cost Analysis
  costBreakdown: {
    inputCost: number;
    outputCost: number;
    cacheReadCost: number;
    cacheWriteCost: number;
    totalCost: number;
  };
  
  // Performance
  latency: {
    avgMs: number;
    p95Ms: number;
    minMs: number;
    maxMs: number;
  };
  
  // Tool Calls
  toolCalls: Array<{
    name: string;
    count: number;
    status: "ok" | "error" | "timeout";
  }>;
}
```

#### 4.2 Extracting Metrics from Session Transcripts
```typescript
// src/control-ui/metrics/extractor.ts
export async function extractTaskMetrics(sessionTranscript: Array<{ role, content, tool*, usage }>) {
  const llmCalls: LlmCall[] = [];
  const toolCalls: { [name: string]: Count } = {};
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  
  for (const entry of sessionTranscript) {
    if (entry.role === "assistant" && entry.usage) {
      llmCalls.push({
        timestamp: entry.timestamp,
        model: entry.model,
        provider: entry.provider,
        inputTokens: entry.usage.input,
        outputTokens: entry.usage.output,
        cost: estimateCost(entry.usage, entry.model, entry.provider),
        stopReason: entry.stop_reason,
      });
      totalInputTokens += entry.usage.input ?? 0;
      totalOutputTokens += entry.usage.output ?? 0;
    }
    
    // Count tool calls
    if (entry.tool_calls) {
      for (const tc of entry.tool_calls) {
        toolCalls[tc.function.name] = (toolCalls[tc.function.name] ?? 0) + 1;
      }
    }
  }
  
  return {
    llmCallCount: llmCalls.length,
    llmCallHistory: llmCalls,
    tokenBreakdown: { /* ... */ },
    costBreakdown: { /* ... */ },
    toolCalls: Object.entries(toolCalls).map(([name, count]) => ({ name, count })),
  };
}
```

#### 4.3 Real-Time Metrics Panel
```html
<!-- src/control-ui/components/transparency-panel.html -->
<div class="transparency-panel">
  <div class="section">
    <h3>📊 This Task's Metrics</h3>
    <div class="metric">
      <label>LLM Calls:</label>
      <span class="value">42</span>
    </div>
    <div class="metric">
      <label>Total Tokens:</label>
      <span class="value">156,234</span> (↑ 23,456 input, ↓ 45,234 output)
    </div>
    <div class="metric">
      <label>Estimated Cost:</label>
      <span class="value">$2.34</span>
    </div>
    <div class="metric">
      <label>Cache Usage:</label>
      <span class="value">12,500 read, 5,000 write</span>
    </div>
  </div>

  <div class="section">
    <h3>🔧 Tool Calls</h3>
    <ul>
      <li>bash: 8 calls</li>
      <li>read_file: 12 calls</li>
      <li>write_file: 5 calls</li>
    </ul>
  </div>

  <div class="section">
    <h3>⏱️ Performance</h3>
    <div class="metric">
      <label>Avg Response Time:</label>
      <span class="value">2.3s</span>
    </div>
    <div class="metric">
      <label>P95 Latency:</label>
      <span class="value">5.8s</span>
    </div>
  </div>
</div>
```

---

### Phase 5: Task Lifecycle Management

#### 5.1 Creating a Task
```typescript
async function createTask(agentId: string, taskDescription: string) {
  // Method 1: Use agent RPC to create a session
  const result = await gateway.rpc("agent", {
    agentId,
    message: taskDescription,
    sessionKey: `kanban:${Date.now()}`,
    // Don't deliver to channels; keep internal
  });
  
  // Update session store with kanban metadata
  await gateway.rpc("sessions.patch", {
    key: result.sessionKey,
    patch: {
      kanbanColumn: "draft",
      kanbanTitle: taskDescription.slice(0, 50),
      kanbanDescription: taskDescription,
    },
  });
  
  return result.sessionKey;
}
```

#### 5.2 Workflow States
```
┌─────────┐
│  Draft  │ (User created, not started)
└────┬────┘
     ↓
┌─────────┐
│  Todo   │ (Assigned to agent, waiting to execute)
└────┬────┘
     ↓
┌──────────────┐
│ In Progress  │ (Agent is actively working)
└────┬─────────┘
     ↓
┌─────────┐
│ Review  │ (Agent completed, user reviewing deliverable)
└────┬────┘
     ↓
┌─────────┐
│  Done   │ (Approved, archived)
└─────────┘
```

---

### Phase 6: Storage & Persistence

#### 6.1 Where Task State Lives
```
~/.openclaw/agents/<agentId>/sessions/
├── sessions.json               # Session metadata (includes kanban state)
│   └── {
│       "kanban:12345": {
│         "sessionId": "...",
│         "kanbanColumn": "in-progress",      # NEW
│         "kanbanTitle": "Fix login bug",     # NEW
│         "kanbanDescription": "...",         # NEW
│         "deliverableUrl": "...",            # NEW
│         "inputTokens": 5000,
│         "outputTokens": 2000,
│         "totalTokens": 7000,
│         "estimatedCost": 0.15,
│         ...
│       }
│     }
│
└── kanban_12345.jsonl         # Transcript (messages + usage)
    └── {"role": "user", "content": "..."}
        {"role": "assistant", "content": "...", "usage": {...}}
        ...
```

#### 6.2 SessionEntry Extension
Extend `src/config/sessions.ts` types:
```typescript
export type SessionEntry = {
  // ... existing fields ...
  
  // Kanban tracking (NEW)
  kanbanColumn?: "draft" | "todo" | "in-progress" | "review" | "done";
  kanbanTitle?: string;
  kanbanDescription?: string;
  kanbanCreatedAt?: number;
  kanbanStartedAt?: number;
  kanbanCompletedAt?: number;
  
  // Deliverables (NEW)
  deliverableUrl?: string;
  deliverableType?: "text" | "code" | "file" | "url";
  deliverablePreview?: string;
};
```

---

## RPC Methods to Add/Extend

### New Gateway RPC Methods

```typescript
// 1. List all tasks with agent + metrics
export const dashboardListTasks: GatewayRequestHandler = async ({
  params,
  respond,
  context,
}) => {
  // Aggregate sessions from all agents with their metadata
  const tasks = await Promise.all(
    agents.map(async (agent) => ({
      ...agent,
      sessions: await context.deps.loadSessions(agent.id),
    }))
  );
  respond(true, { tasks });
};

// 2. Get detailed metrics for a single task
export const dashboardTaskDetail: GatewayRequestHandler = async ({
  params,
  respond,
  context,
}) => {
  const { sessionKey } = params;
  const transcript = await loadSessionTranscript(sessionKey);
  const metrics = extractTaskMetrics(transcript);
  const usage = await loadSessionCostSummary(sessionKey);
  respond(true, { transcript, metrics, usage });
};

// 3. Move task to different kanban column
export const dashboardTaskMove: GatewayRequestHandler = async ({
  params,
  respond,
  context,
}) => {
  const { sessionKey, toColumn, timestamp } = params;
  const update: Partial<SessionEntry> = {
    kanbanColumn: toColumn,
    updatedAt: Date.now(),
  };
  if (toColumn === "in-progress") update.kanbanStartedAt = timestamp;
  if (toColumn === "done") update.kanbanCompletedAt = timestamp;
  
  await updateSessionStoreEntry({ sessionKey, update });
  respond(true, { ok: true });
};

// 4. Create new task
export const dashboardTaskCreate: GatewayRequestHandler = async ({
  params,
  respond,
  context,
}) => {
  const { agentId, title, description } = params;
  const sessionId = randomUUID();
  const sessionKey = `kanban:${Date.now()}`;
  
  // Initialize session
  const store = loadSessionStore(storePath);
  store[sessionKey] = {
    sessionId,
    updatedAt: Date.now(),
    kanbanColumn: "draft",
    kanbanTitle: title,
    kanbanDescription: description,
  };
  await saveSessionStore(storePath, store);
  
  respond(true, { sessionId, sessionKey });
};

// 5. Update task metadata
export const dashboardTaskUpdate: GatewayRequestHandler = async ({
  params,
  respond,
  context,
}) => {
  const { sessionKey, kanbanTitle, deliverableUrl } = params;
  const patch: Partial<SessionEntry> = {};
  if (kanbanTitle) patch.kanbanTitle = kanbanTitle;
  if (deliverableUrl) patch.deliverableUrl = deliverableUrl;
  patch.updatedAt = Date.now();
  
  await updateSessionStoreEntry({ sessionKey, update: patch });
  respond(true, { ok: true });
};
```

---

## Frontend Component Structure

```
src/control-ui/
├── index.html                     # Main dashboard entry
├── main.ts                        # App initialization
├── gateway-client.ts              # WebSocket RPC client
│
├── app.ts                         # Main app state + render
├── app-state.ts                   # Dashboard state management
│   ├── agents (Agent[])
│   ├── tasks (Task[])
│   ├── selectedTask (Task | null)
│   ├── refreshing (bool)
│   └── metrics (TaskMetrics)
│
├── components/
│   ├── agent-list.ts              # Left panel: 6 agents
│   │   ├── AgentCard
│   │   ├── AgentStatus
│   │   └── AgentSkills
│   │
│   ├── kanban-board.ts            # Right panel: Kanban columns
│   │   ├── KanbanColumn
│   │   ├── TaskCard
│   │   └── DragDropManager
│   │
│   └── transparency-panel.ts      # Bottom/right: Metrics
│       ├── MetricsSection
│       ├── TokenBreakdown
│       ├── CostAnalysis
│       └── ToolCallsList
│
├── metrics/
│   ├── extractor.ts               # Parse transcripts → metrics
│   ├── calculator.ts              # Compute costs + token breakdown
│   └── formatter.ts               # Format for display
│
├── styles/
│   ├── dashboard.css              # Grid layout + responsive
│   ├── agents.css
│   ├── kanban.css
│   └── metrics.css
│
└── utils/
    ├── polling.ts                 # Periodic refresh
    ├── debounce.ts
    └── format.ts
```

---

## Key Implementation Considerations

### 1. Real-Time Updates
- **Polling Strategy**: Poll `sessions.list` every 2-3 seconds for task updates
- **WebSocket Events**: Subscribe to `agent` events for running task progress
- **Debouncing**: Debounce UI updates to prevent flickering

### 2. Metrics Accuracy
- **Per-Call Tracking**: Each assistant message has `usage: { input, output, cacheRead, cacheWrite }`
- **Cost Calculation**: Multiply usage by model pricing config from `agents.models-config.ts`
- **Cache Impact**: Monitor `cacheRead` vs fresh input for cost savings visibility

### 3. Performance
- **Lazy Loading**: Load full transcripts only when task is selected
- **Memoization**: Cache `extractTaskMetrics()` results per session
- **Virtualized Kanban**: Use virtual list for 100+ tasks

### 4. State Persistence
- Store dashboard UI state (selected agent, expanded columns) in `localStorage`
- Rely on OpenClaw's `sessions.json` for task state (no separate DB needed)

---

## Configuration Requirements

Add to `openclaw.json` or config schema:

```json
{
  "dashboard": {
    "enabled": true,
    "port": 18790,
    "agents": {
      "list": ["main", "research", "code", "writing", "design", "data"],
      "specializations": {
        "main": "General Purpose",
        "research": "Research & Analysis",
        "code": "Code Development",
        "writing": "Content Writing",
        "design": "Design & UI",
        "data": "Data Processing"
      }
    },
    "kanban": {
      "columns": ["draft", "todo", "in-progress", "review", "done"],
      "pollMs": 2000,
      "maxTasksPerAgent": 50
    },
    "metrics": {
      "trackTokens": true,
      "trackCosts": true,
      "trackLatency": true,
      "historicalDays": 30
    }
  }
}
```

---

## Example Usage Flow

### 1. User creates task
```
[Dashboard] → Create Task Button
             → Input: "Fix login authentication bug"
             → Assign to: "code" agent
             → Task created in "Draft" column
             → Session created with sessionKey=kanban:timestamp
```

### 2. User moves task to Todo
```
[Kanban Board] → Drag "Fix login..." from Draft → Todo
                → Update sessionKey with kanbanColumn=todo
                → Task ready for agent execution
```

### 3. Agent starts working (auto-triggered or manual)
```
[Code Agent] → Receives task from session
             → Starts executing (moves to "In Progress" auto)
             → LLM calls incrementally tracked
             → Token usage accumulated in session.json
             → Real-time status pushes to dashboard
```

### 4. Agent completes with deliverable
```
[Code Agent] → Completes implementation
             → Uploads code to PR/artifact store
             → Sets deliverableUrl in session
             → Task moved to "Review"
             → Dashboard shows: "23 LLM calls, 456,789 tokens, $3.45"
```

### 5. User reviews & approves
```
[Transparency Panel] → Shows full metrics breakdown
                    → User reviews deliverable link
                    → Approves → moves to "Done"
                    → Metrics archived for historical tracking
```

---

## Testing & Validation

### Unit Tests
- `extractTaskMetrics()` correctness
- Cost calculation against known pricing
- Kanban state transitions

### Integration Tests
- Task creation → session persistence
- Metrics accuracy from real agent runs
- RPC method responses

### E2E Tests
- Full workflow: Create → Assign → Work → Review → Done
- Real-time metric updates during agent execution
- Multi-agent concurrent task handling

---

## Future Enhancements

1. **Analytics Dashboard**: Historical token/cost trends, agent productivity metrics
2. **Task Templates**: Reusable task descriptions with skill pre-selection
3. **Notifications**: Real-time Slack/Discord alerts on task completion
4. **Advanced Filtering**: Filter tasks by date, agent, cost, status
5. **Webhooks**: Trigger external systems on task state changes
6. **Leaderboard**: Agent performance ranking by speed, cost, quality
7. **Cost Limits**: Per-agent or task-level spending caps with warnings
8. **Audit Trail**: Full history of metric changes + decisions

---

## API Reference

| Method | Params | Returns |
|--------|--------|---------|
| `agents.list` | - | `{ agents: AgentSummary[] }` |
| `sessions.list` | `{ agentIdFilter?, activeMinutesMin?, limit? }` | `{ sessions: SessionEntry[] }` |
| `sessions.patch` | `{ key, patch }` | `{ ok: boolean }` |
| `sessions.preview` | `{ key, lines? }` | `{ transcript: Message[] }` |
| `usage.cost` | - | `{ totals, daily[], models[] }` |
| `agent` | `{ agentId, message, sessionKey }` | `{ result, sessionId }` |
| `dashboard.tasks.list` | - | `{ tasks: TaskWithMetrics[] }` |
| `dashboard.task.detail` | `{ sessionKey }` | `{ metrics, transcript, usage }` |
| `dashboard.task.move` | `{ sessionKey, toColumn, timestamp? }` | `{ ok }` |
| `dashboard.task.create` | `{ agentId, title, description }` | `{ sessionKey, sessionId }` |

---

## Example Session Entry (After Dashboard Use)

```json
{
  "sessionKey": "kanban:1703001600000",
  "sessionId": "sess-abc123",
  "agentId": "code",
  "kanbanColumn": "review",
  "kanbanTitle": "Fix login authentication bug", 
  "kanbanDescription": "Update OAuth integration to support...",
  "kanbanCreatedAt": 1703001600000,
  "kanbanStartedAt": 1703001700000,
  "kanbanCompletedAt": 1703003600000,
  "deliverableUrl": "https://github.com/repo/pull/42",
  "deliverableType": "code",
  "inputTokens": 145678,
  "outputTokens": 89123,
  "totalTokens": 234801,
  "totalTokensFresh": true,
  "contextTokens": 200000,
  "modelProvider": "anthropic",
  "model": "claude-opus-4.5",
  "estimatedCost": 3.45,
  "compactionCount": 2,
  "updatedAt": 1703003600000,
  "origin": {
    "label": "Dashboard Task",
    "provider": "dashboard"
  }
}
```

---

## Summary: What You Can Build

✅ **Full Transparency** on:
- Individual LLM call count per task
- Token usage breakdown (input/output/cache)
- Cost estimation per task & agent
- Tool usage analytics

✅ **Real-Time Monitoring** of:
- Agent status & current task
- Task progress with live metrics
- Queue depth per agent

✅ **Simple Kanban Workflow** for:
- Task lifecycle (Draft → Done)
- Multi-agent assignment
- Deliverable tracking

✅ **No Extra Infrastructure** - Everything leverages:
- Existing `sessions.json` for persistence
- Existing `agent` RPC for execution
- Existing `usage.cost` RPC for metrics
- Existing Gateway protocol for real-time communication

All you need is the frontend dashboard + a few new RPC methods!
