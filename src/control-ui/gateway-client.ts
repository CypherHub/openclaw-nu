/**
 * Gateway Client for Mission Control Dashboard
 * Handles WebSocket connection to OpenClaw Gateway
 * Implements real-time RPC calls and event subscriptions
 */

import { EventEmitter } from "events";

export type GatewayConnectParams = {
  minProtocol: number;
  maxProtocol: number;
  client: {
    id: string;
    displayName?: string;
    version: string;
    platform: string;
    mode: string;
  };
};

export type RpcRequest = {
  type: "req";
  id: string;
  method: string;
  params?: unknown;
};

export type RpcResponse = {
  type: "res";
  id: string;
  ok: boolean;
  payload?: unknown;
  error?: {
    code: string;
    message: string;
  };
};

export type SystemEvent = {
  type: "event";
  event: string;
  payload?: unknown;
};

export class DashboardGatewayClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private connected = false;
  private requestId = 0;
  private pendingRequests = new Map<
    string,
    { resolve: (v: unknown) => void; reject: (e: Error) => void; timeout: NodeJS.Timeout }
  >();

  constructor(private gatewayUrl: string, private token?: string) {
    super();
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.gatewayUrl);

      this.ws.onopen = () => {
        // Send handshake
        const handshake: RpcRequest = {
          type: "req",
          id: this.nextRequestId(),
          method: "connect",
          params: {
            minProtocol: 1,
            maxProtocol: 1,
            client: {
              id: `dashboard-${Date.now()}`,
              displayName: "Mission Control Dashboard",
              version: "1.0.0",
              platform: "browser",
              mode: "ui",
            },
            auth: this.token ? { token: this.token } : undefined,
          },
        };
        this.ws!.send(JSON.stringify(handshake));
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "res") {
            const pending = this.pendingRequests.get(msg.id);
            if (pending) {
              clearTimeout(pending.timeout);
              this.pendingRequests.delete(msg.id);
              if (msg.ok) {
                pending.resolve(msg.payload);
              } else {
                pending.reject(new Error(msg.error?.message ?? "RPC error"));
              }
            }
            // If this is the connect response
            if (msg.ok && !this.connected) {
              this.connected = true;
              resolve();
            }
          } else if (msg.type === "event") {
            // Emit system events to subscribers
            this.emit("system-event", msg.event, msg.payload);
          }
        } catch (err) {
          console.error("Failed to parse message:", err);
        }
      };

      this.ws.onerror = (err) => {
        reject(new Error(`WebSocket error: ${err}`));
      };

      this.ws.onclose = () => {
        this.connected = false;
        this.emit("disconnected");
      };
    });
  }

  private nextRequestId(): string {
    return `req-${++this.requestId}`;
  }

  async rpc<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (!this.ws || !this.connected) {
      throw new Error("Not connected to gateway");
    }

    return new Promise((resolve, reject) => {
      const id = this.nextRequestId();
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`RPC timeout for ${method}`));
      }, 15000);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      const request: RpcRequest = {
        type: "req",
        id,
        method,
        params,
      };

      this.ws!.send(JSON.stringify(request));
    }) as Promise<T>;
  }

  // ============ Dashboard RPC Methods ============

  async listAgents() {
    return this.rpc<{ agents: any[] }>("agents.list");
  }

  async listSessions(filters?: {
    agentIdFilter?: string;
    activeMinutesMin?: number;
    limit?: number;
  }) {
    return this.rpc<{ sessions: any[] }>("sessions.list", filters);
  }

  async patchSession(
    key: string,
    patch: {
      kanbanColumn?: string;
      kanbanTitle?: string;
      deliverableUrl?: string;
    },
  ) {
    return this.rpc<{ ok: boolean }>("sessions.patch", { key, patch });
  }

  async getTaskMetrics(sessionKey: string) {
    return this.rpc<{ metrics: any; transcript: any }>(
      "dashboard.task.detail",
      { sessionKey },
    );
  }

  async moveTaskToColumn(sessionKey: string, column: string) {
    return this.rpc<{ ok: boolean }>("dashboard.task.move", {
      sessionKey,
      toColumn: column,
      timestamp: Date.now(),
    });
  }

  async getCostSummary() {
    return this.rpc<any>("usage.cost", {});
  }

  async createTask(
    agentId: string,
    title: string,
    description: string,
  ) {
    return this.rpc<{ sessionKey: string; sessionId: string }>(
      "dashboard.task.create",
      { agentId, title, description },
    );
  }

  async executeTaskImmediately(sessionKey: string, agentId: string) {
    // Manually run the agent for this session
    // (or auto-trigger when moved to "todo" column)
    const sessionEntry = await this.rpc<any>("sessions.preview", { key: sessionKey });
    return this.rpc<any>("agent", {
      agentId,
      sessionKey,
      message: sessionEntry?.task || "Continue working on this task",
    });
  }

  // ============ Event Subscriptions ============

  onAgentEvent(handler: (event: any) => void) {
    this.on("system-event", (eventName, payload) => {
      if (eventName === "agent") {
        handler(payload);
      }
    });
  }

  onPresenceUpdate(handler: (presence: any) => void) {
    this.on("system-event", (eventName, payload) => {
      if (eventName === "presence") {
        handler(payload);
      }
    });
  }

  onHealthUpdate(handler: (health: any) => void) {
    this.on("system-event", (eventName, payload) => {
      if (eventName === "health") {
        handler(payload);
      }
    });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
      this.connected = false;
    }
  }
}

// ============ Singleton Instance ============

let instance: DashboardGatewayClient | null = null;

export function getGatewayClient(
  gatewayUrl: string,
  token?: string,
): DashboardGatewayClient {
  if (!instance) {
    instance = new DashboardGatewayClient(gatewayUrl, token);
  }
  return instance;
}
