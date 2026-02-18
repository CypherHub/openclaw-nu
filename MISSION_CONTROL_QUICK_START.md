# Mission Control Dashboard — Quick Start Guide

## Overview

A real-time dashboard for managing multi-agent tasks with full LLM transparency.

**Features:**
- 6 agents (left sidebar) with specializations
- Kanban board (5 columns: Draft → Done)
- Real-time metrics: LLM calls, token usage, cost estimation
- Task assignment, progress tracking, deliverable management

## Architecture

```
Frontend (React/Vanilla TS)
    ↓
WebSocket RPC Gateway
    ↓
OpenClaw Services (agents, sessions, usage tracking)
    ↓
Disk State (~/.openclaw/agents/*/sessions/)
```

## Files Created

### 1. **MISSION_CONTROL_DASHBOARD.md** (This Repo)
Complete architectural guide with:
- System design & data flow
- RPC methods to implement
- Component structure
- Implementation roadmap
- Example session data

### 2. **src/control-ui/gateway-client.ts**
Gateway WebSocket RPC client with methods:
- `connect()` — Handshake with gateway
- `listAgents()` — Get all agents
- `listSessions()` — Get all tasks
- `getMaskMetrics()` — Get LLM usage for a task
- `moveTaskToColumn()` — Drag-and-drop move
- `createTask()` — New task creation
- Event subscriptions for real-time updates

### 3. **src/control-ui/metrics/extractor.ts**
Parse session transcripts to extract:
- LLM call count
- Token breakdown (input/output/cache)
- Cost estimation
- Tool usage analytics

### 4. **src/control-ui/app-state.ts**
State management (DashboardStore):
- Reactive state updates
- Agent & task loading
- Real-time subscriptions
- Kanban state sync

## Quick Start (5 Steps)

### Step 1: Start the Gateway
```bash
cd /workspaces/openclaw-nu
pnpm install
pnpm build
pnpm openclaw gateway --port 18789
```

### Step 2: Create the Dashboard HTML
```html
<!-- src/control-ui/index.html -->
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Mission Control Dashboard</title>
  <link rel="stylesheet" href="styles/dashboard.css">
</head>
<body>
  <div id="root"></div>
  <script type="module" src="main.ts"></script>
</body>
</html>
```

### Step 3: Initialize Dashboard
```typescript
// src/control-ui/main.ts
import { initDashboardStore } from "./app-state.js";
import { renderDashboard } from "./app-render.js";

async function main() {
  const store = initDashboardStore("ws://localhost:18789");
  await store.connect();
  await store.loadAgents();
  await store.loadTasks();

  renderDashboard(store);

  // Re-render on state changes
  store.subscribe(() => {
    renderDashboard(store);
  });
}

main().catch(console.error);
```

### Step 4: Create Basic Components
```typescript
// src/control-ui/app-render.ts
import { DashboardStore } from "./app-state.js";

export function renderDashboard(store: DashboardStore) {
  const state = store.getState();
  
  // 3-column layout
  const html = `
    <div class="dashboard">
      <!-- Left: Agent List -->
      <div class="agents-panel">${renderAgentList(state.agents)}</div>
      
      <!-- Center: Kanban Board -->
      <div class="kanban-board">${renderKanban(state.tasks)}</div>
      
      <!-- Right: Metrics -->
      <div class="metrics-panel">${renderMetrics(store)}</div>
    </div>
  `;
  
  document.getElementById("root")!.innerHTML = html;
}

function renderAgentList(agents: any[]) {
  return agents.map((agent) => `
    <div class="agent-card">
      <div class="agent-emoji">${agent.emoji || "🤖"}</div>
      <div class="agent-name">${agent.name}</div>
      <div class="agent-status">Ready</div>
    </div>
  `).join("");
}

function renderKanban(tasks: any[]) {
  const columns = ["draft", "todo", "in-progress", "review", "done"];
  return columns.map((col) => {
    const tasksInCol = tasks.filter((t) => t.column === col);
    return `
      <div class="kanban-column" data-column="${col}">
        <h3>${col}</h3>
        ${tasksInCol.map((task) => `
          <div class="task-card" draggable="true" data-task-id="${task.id}">
            <strong>${task.title}</strong>
            <p>${task.agentId}</p>
            <small>💰 ${task.estimatedCost ?? 0}</small>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}

function renderMetrics(store: DashboardStore) {
  const task = store.getSelectedTask();
  const metrics = store.getState().selectedTaskMetrics;
  
  if (!task || !metrics) {
    return "<p>Select a task to see metrics</p>";
  }
  
  return `
    <div class="metrics">
      <h3>${task.title}</h3>
      <div class="metric">
        <label>LLM Calls:</label>
        <span>${metrics.llmCallCount}</span>
      </div>
      <div class="metric">
        <label>Tokens:</label>
        <span>${metrics.tokenBreakdown.totalInput + metrics.tokenBreakdown.totalOutput}</span>
      </div>
      <div class="metric">
        <label>Cost:</label>
        <span>$${metrics.costBreakdown.totalCost.toFixed(2)}</span>
      </div>
    </div>
  `;
}
```

### Step 5: Add CSS
```css
/* src/control-ui/styles/dashboard.css */

.dashboard {
  display: grid;
  grid-template-columns: 300px 1fr 350px;
  gap: 2rem;
  padding: 2rem;
  height: 100vh;
  font-family: system-ui, -apple-system, sans-serif;
}

.agents-panel {
  border: 1px solid #ddd;
  overflow-y: auto;
  padding: 1rem;
}

.agent-card {
  padding: 1rem;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  margin-bottom: 1rem;
  cursor: pointer;
  transition: all 200ms;
}

.agent-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  border-color: #007bff;
}

.agent-emoji {
  font-size: 2rem;
  text-align: center;
  margin-bottom: 0.5rem;
}

.kanban-board {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 1rem;
  overflow-x: auto;
}

.kanban-column {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1rem;
  background: #f9f9f9;
  min-height: 500px;
}

.task-card {
  background: white;
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 1rem;
  margin-bottom: 1rem;
  cursor: move;
  transition: all 200ms;
}

.task-card:hover {
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
}

.metrics-panel {
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 1rem;
  overflow-y: auto;
  background: #f9f9f9;
}

.metric {
  display: flex;
  justify-content: space-between;
  padding: 0.75rem 0;
  border-bottom: 1px solid #e0e0e0;
}

.metric label {
  font-weight: 600;
  color: #333;
}

.metric span {
  font-family: monospace;
  color: #007bff;
}
```

## Building the Dashboard (Next Steps)

### Phase 1 (Done): Setup
- ✅ Create `src/control-ui/` structure
- ✅ Implement gateway client
- ✅ Add state management
- ✅ Basic component rendering

### Phase 2: Implement Features
1. **Agent List** → Display all agents with status/specialization
2. **Kanban Rendering** → 5 columns with drag-and-drop
3. **Task Metrics** → Extract transcript + display LLM stats
4. **Real-time Updates** → WebSocket subscriptions + polling

### Phase 3: Polish
1. Responsive design
2. Error handling & loading states
3. Keyboard shortcuts
4. Search/filter tasks
5. Export metrics

### Phase 4: Integration
1. Add RPC methods to `src/gateway/server-methods/dashboard.ts`
2. Extend `SessionEntry` type with kanban fields
3. Wire up database persistence

## Testing the Dashboard

```bash
# Build the project
pnpm build

# Start gateway
pnpm openclaw gateway --port 18789 &

# Serve dashboard (if using a simple HTTP server)
cd src/control-ui
python -m http.server 8080

# Open browser
open http://localhost:8080
```

## Example: Creating a Task via Dashboard

```typescript
// User fills form: title="Fix login bug", agent="code"
const sessionKey = await store.createTask(
  "code",
  "Fix login bug",
  "Update OAuth provider to support multi-factor..."
);

// Dashboard automatically:
// 1. Creates session in sessions.json
// 2. Adds kanban metadata (column=draft)
// 3. Loads in "Draft" column
// 4. User can drag to "Todo" → "In Progress"
// 5. Agent executes, accumulates metrics
// 6. User reviews in "Review" column
// 7. Moves to "Done"
```

## Key Advantages Over Alternatives

| Feature | Mission Control | Alt UI | Notes |
|---------|-----------------|--------|-------|
| Real-time metrics | ✅ | ❌ | LLM calls, tokens, cost |
| Multi-agent view | ✅ | ❌ | 6 agents in one dashboard |
| Kanban workflow | ✅ | ❌ | Draft→Done progression |
| Cost tracking | ✅ | ❌ | Per-task & per-agent |
| No extra DB | ✅ | ❌ | Leverages sessions.json |
| Gateway-native | ✅ | ❌ | WebSocket RPC, real-time |

## Files Reference

| File | Purpose | Status |
|------|---------|--------|
| `MISSION_CONTROL_DASHBOARD.md` | Full architecture guide | ✅ Done |
| `src/control-ui/gateway-client.ts` | WebSocket RPC client | ✅ Done |
| `src/control-ui/metrics/extractor.ts` | Metrics parsing | ✅ Done |
| `src/control-ui/app-state.ts` | State management | ✅ Done |
| `src/control-ui/app-render.ts` | Component rendering | 📝 TODO |
| `src/gateway/server-methods/dashboard.ts` | Gateway RPC methods | 📝 TODO |
| `src/control-ui/styles/dashboard.css` | Styling | 📝 TODO |
| `src/control-ui/index.html` | HTML entry | 📝 TODO |

## Next: Full Implementation

To implement the complete dashboard:

1. **Extend Session Types** (`src/config/sessions.ts`)
   - Add kanban fields
   
2. **Add Gateway RPC Methods** (`src/gateway/server-methods/dashboard.ts`)
   - Implement 5 new methods (create, move, detail, list, update)

3. **Build React Components** (or vanilla TS)
   - Agent list with real-time status
   - Drag-and-drop kanban
   - Metrics panel with charting

4. **Wire Event Listeners**
   - Listen to `agent` events for progress
   - Update task metrics in real-time

## Support

- Full guide: See `MISSION_CONTROL_DASHBOARD.md` in this repo
- API docs: `src/gateway/protocol/schema/`
- Examples: Test files in `src/gateway/*.e2e.test.ts`

Happy building! 🚀
