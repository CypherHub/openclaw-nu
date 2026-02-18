/**
 * Mission Control Dashboard - State Management
 * Manages agents, tasks, and UI state
 */

import { DashboardGatewayClient } from "./gateway-client";
import { extractTaskMetrics, TaskMetrics } from "./metrics/extractor";

export interface Agent {
  id: string;
  name: string;
  emoji?: string;
  workspace?: string;
  model?: string;
  skills?: string[];
}

export type KanbanColumn = "draft" | "todo" | "in-progress" | "review" | "done";

export interface Task {
  id: string; // sessionKey
  sessionId: string;
  agentId: string;
  title: string;
  description?: string;
  column: KanbanColumn;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCost?: number;
  deliverableUrl?: string;
}

export interface DashboardState {
  // Connection
  connected: boolean;
  connecting: boolean;
  error: string | null;

  // Data
  agents: Agent[];
  tasks: Task[];
  selectedTaskId: string | null;
  selectedTaskMetrics: TaskMetrics | null;

  // UI State
  refreshing: boolean;
  lastRefreshed: number;
}

export class DashboardStore {
  private state: DashboardState = {
    connected: false,
    connecting: false,
    error: null,
    agents: [],
    tasks: [],
    selectedTaskId: null,
    selectedTaskMetrics: null,
    refreshing: false,
    lastRefreshed: 0,
  };

  private listeners = new Set<() => void>();
  private gateway: DashboardGatewayClient | null = null;
  private pollInterval: NodeJS.Timeout | null = null;

  constructor(private gatewayUrl: string, private token?: string) {}

  // ============ State Management ============

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => listener());
  }

  getState(): Readonly<DashboardState> {
    return { ...this.state };
  }

  // ============ Connection ============

  async connect() {
    this.state.connecting = true;
    this.notifyListeners();

    try {
      this.gateway = new DashboardGatewayClient(this.gatewayUrl, this.token);
      await this.gateway.connect();

      this.state.connected = true;
      this.state.connecting = false;
      this.state.error = null;

      // Set up event listeners
      this.gateway.onAgentEvent((event) => {
        console.log("Agent event:", event);
        // Update task progress in real-time
        this.updateTaskFromEvent(event);
      });

      // Start polling for updates
      this.startPolling();

      this.notifyListeners();
    } catch (err) {
      this.state.connecting = false;
      this.state.error = String(err);
      this.notifyListeners();
      throw err;
    }
  }

  disconnect() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
    if (this.gateway) {
      this.gateway.disconnect();
    }
    this.state.connected = false;
    this.notifyListeners();
  }

  // ============ Data Loading ============

  async loadAgents() {
    if (!this.gateway) return;

    try {
      const result = await this.gateway.listAgents();
      this.state.agents = result.agents.map((a: any) => ({
        id: a.id,
        name: a.name,
        emoji: a.emoji,
        workspace: a.workspace,
        model: a.model,
        skills: a.skills ?? [],
      }));
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to load agents:", err);
    }
  }

  async loadTasks() {
    if (!this.gateway) return;

    try {
      this.state.refreshing = true;
      this.notifyListeners();

      const result = await this.gateway.listSessions();
      const tasks: Task[] = result.sessions.map((s: any) => ({
        id: s.sessionKey,
        sessionId: s.sessionId,
        agentId: s.agentId || "unknown",
        title: s.kanbanTitle || `Task ${s.sessionId.slice(0, 8)}`,
        description: s.kanbanDescription,
        column: s.kanbanColumn || "draft",
        createdAt: s.kanbanCreatedAt || s.createdAt || 0,
        startedAt: s.kanbanStartedAt,
        completedAt: s.kanbanCompletedAt,
        inputTokens: s.inputTokens,
        outputTokens: s.outputTokens,
        totalTokens: s.totalTokens,
        estimatedCost: s.estimatedCost,
        deliverableUrl: s.deliverableUrl,
      }));

      this.state.tasks = tasks;
      this.state.refreshing = false;
      this.state.lastRefreshed = Date.now();
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to load tasks:", err);
      this.state.refreshing = false;
      this.notifyListeners();
    }
  }

  private startPolling() {
    // Poll every 2 seconds
    this.pollInterval = setInterval(() => {
      this.loadTasks();
    }, 2000);
  }

  // ============ Task Management ============

  async selectTask(taskId: string) {
    this.state.selectedTaskId = taskId;
    this.notifyListeners();

    if (!this.gateway) return;

    try {
      const result = await this.gateway.getTaskMetrics(taskId);
      this.state.selectedTaskMetrics = result.metrics;
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to load task metrics:", err);
    }
  }

  async createTask(agentId: string, title: string, description: string) {
    if (!this.gateway) throw new Error("Not connected");

    try {
      const result = await this.gateway.createTask(agentId, title, description);
      // Immediately reload tasks
      await this.loadTasks();
      return result.sessionKey;
    } catch (err) {
      console.error("Failed to create task:", err);
      throw err;
    }
  }

  async moveTask(taskId: string, toColumn: KanbanColumn) {
    if (!this.gateway) throw new Error("Not connected");

    try {
      await this.gateway.moveTaskToColumn(taskId, toColumn);
      // Update local state optimistically
      const task = this.state.tasks.find((t) => t.id === taskId);
      if (task) {
        task.column = toColumn;
        if (toColumn === "in-progress") {
          task.startedAt = Date.now();
        }
        if (toColumn === "done") {
          task.completedAt = Date.now();
        }
      }
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to move task:", err);
      throw err;
    }
  }

  async updateTaskTitle(taskId: string, title: string) {
    if (!this.gateway) throw new Error("Not connected");

    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      await this.gateway.patchSession(taskId, { kanbanTitle: title });
      task.title = title;
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to update task title:", err);
      throw err;
    }
  }

  async addDeliverable(taskId: string, url: string) {
    if (!this.gateway) throw new Error("Not connected");

    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    try {
      await this.gateway.patchSession(taskId, { deliverableUrl: url });
      task.deliverableUrl = url;
      this.notifyListeners();
    } catch (err) {
      console.error("Failed to add deliverable:", err);
      throw err;
    }
  }

  // ============ Real-Time Updates ============

  private updateTaskFromEvent(event: any) {
    // Handle agent completion events to update task metrics
    const task = this.state.tasks.find((t) => t.sessionId === event.sessionId);
    if (!task) return;

    if (event.usage) {
      task.inputTokens = event.usage.input;
      task.outputTokens = event.usage.output;
      task.totalTokens = event.usage.totalTokens;
      task.estimatedCost = event.usage.cost;
    }

    this.notifyListeners();
  }

  // ============ Getters ============

  getTasksByAgent(agentId: string): Task[] {
    return this.state.tasks.filter((t) => t.agentId === agentId);
  }

  getTasksByColumn(column: KanbanColumn): Task[] {
    return this.state.tasks.filter((t) => t.column === column);
  }

  getSelectedTask(): Task | null {
    if (!this.state.selectedTaskId) return null;
    return this.state.tasks.find((t) => t.id === this.state.selectedTaskId) || null;
  }

  getAgentTotalCost(agentId: string): number {
    return this.getTasksByAgent(agentId).reduce(
      (sum, task) => sum + (task.estimatedCost ?? 0),
      0,
    );
  }

  getAgentTokenCount(agentId: string): number {
    return this.getTasksByAgent(agentId).reduce(
      (sum, task) => sum + (task.totalTokens ?? 0),
      0,
    );
  }

  getTotalMetrics() {
    return {
      totalTasks: this.state.tasks.length,
      totalTokens: this.state.tasks.reduce((sum, t) => sum + (t.totalTokens ?? 0), 0),
      totalCost: this.state.tasks.reduce((sum, t) => sum + (t.estimatedCost ?? 0), 0),
      tasksByColumn: {
        draft: this.getTasksByColumn("draft").length,
        todo: this.getTasksByColumn("todo").length,
        "in-progress": this.getTasksByColumn("in-progress").length,
        review: this.getTasksByColumn("review").length,
        done: this.getTasksByColumn("done").length,
      },
    };
  }
}

// Singleton instance
let store: DashboardStore | null = null;

export function initDashboardStore(
  gatewayUrl: string,
  token?: string,
): DashboardStore {
  if (!store) {
    store = new DashboardStore(gatewayUrl, token);
  }
  return store;
}

export function getDashboardStore(): DashboardStore {
  if (!store) {
    throw new Error("Dashboard store not initialized");
  }
  return store;
}
