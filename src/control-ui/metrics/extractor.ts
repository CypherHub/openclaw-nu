/**
 * Task Metrics Extraction & Calculation
 * Parses session transcripts to extract LLM usage, costs, and tool calls
 */

export interface LlmCall {
  timestamp: number;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cost: number;
  stopReason?: string;
}

export interface ToolCall {
  name: string;
  count: number;
  successCount: number;
  errorCount: number;
}

export interface TokenBreakdown {
  systemPrompt: number;
  conversationHistory: number;
  tools: number;
  injectedFiles: number;
  totalInput: number;
  totalOutput: number;
  totalCacheRead: number;
  totalCacheWrite: number;
}

export interface CostBreakdown {
  inputCost: number;
  outputCost: number;
  cacheReadCost: number;
  cacheWriteCost: number;
  totalCost: number;
}

export interface TaskMetrics {
  llmCallCount: number;
  llmCallHistory: LlmCall[];
  tokenBreakdown: TokenBreakdown;
  costBreakdown: CostBreakdown;
  toolCalls: ToolCall[];
  avgLatencyMs: number;
  maxLatencyMs: number;
  minLatencyMs: number;
}

/**
 * Model pricing configuration (per 1M tokens)
 */
const MODEL_PRICING: Record<string, Record<string, any>> = {
  anthropic: {
    "claude-opus-4.5": {
      input: 15,
      output: 75,
      cacheRead: 1.5,
      cacheWrite: 30,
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

/**
 * Estimate cost for a given number of tokens
 * @param tokens Token count
 * @param provider Model provider (anthropic, openai, etc)
 * @param model Model name
 * @param tokenType Type of token (input, output, cacheRead, cacheWrite)
 * @returns Cost in USD
 */
export function estimateTokenCost(
  tokens: number,
  provider: string,
  model: string,
  tokenType: "input" | "output" | "cacheRead" | "cacheWrite",
): number {
  const pricing = MODEL_PRICING[provider]?.[model]?.[tokenType];
  if (!pricing) {
    console.warn(`No pricing found for ${provider}/${model}`);
    return 0;
  }
  // pricing is in $ per 1M tokens
  return (tokens / 1_000_000) * pricing;
}

/**
 * Extract metrics from a session transcript
 */
export function extractTaskMetrics(transcript: any[]): TaskMetrics {
  const llmCalls: LlmCall[] = [];
  const toolCallsMap = new Map<string, { success: number; error: number }>();
  const latencies: number[] = [];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalCacheWriteTokens = 0;
  let totalCost = 0;

  // Track system prompt & file injection tokens (approximation)
  let systemPromptTokens = 0;
  let injectedFileTokens = 0;

  // Process each message in transcript
  for (const entry of transcript) {
    // Count LLM calls
    if (entry.role === "assistant" && entry.usage) {
      const inputTokens = entry.usage.input ?? 0;
      const outputTokens = entry.usage.output ?? 0;
      const cacheReadTokens = entry.usage.cacheRead ?? 0;
      const cacheWriteTokens = entry.usage.cacheWrite ?? 0;

      totalInputTokens += inputTokens;
      totalOutputTokens += outputTokens;
      totalCacheReadTokens += cacheReadTokens;
      totalCacheWriteTokens += cacheWriteTokens;

      // Calculate cost for this call
      const inputCost = estimateTokenCost(
        inputTokens,
        entry.provider,
        entry.model,
        "input",
      );
      const outputCost = estimateTokenCost(
        outputTokens,
        entry.provider,
        entry.model,
        "output",
      );
      const cacheReadCost = estimateTokenCost(
        cacheReadTokens,
        entry.provider,
        entry.model,
        "cacheRead",
      );
      const cacheWriteCost = estimateTokenCost(
        cacheWriteTokens,
        entry.provider,
        entry.model,
        "cacheWrite",
      );

      const callCost = inputCost + outputCost + cacheReadCost + cacheWriteCost;
      totalCost += callCost;

      llmCalls.push({
        timestamp: entry.timestamp ?? Date.now(),
        model: entry.model,
        provider: entry.provider,
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        cost: callCost,
        stopReason: entry.stop_reason,
      });

      // Track latency if available
      if (entry.latencyMs) {
        latencies.push(entry.latencyMs);
      }
    }

    // Count tool calls
    if (entry.tool_calls) {
      for (const tc of entry.tool_calls) {
        const toolName = tc.function?.name ?? "unknown";
        const current = toolCallsMap.get(toolName) ?? { success: 0, error: 0 };

        // Check if tool had an error (look ahead in transcript for tool result)
        const isError = false; // Simplified; would need to check tool_results
        if (isError) {
          current.error++;
        } else {
          current.success++;
        }

        toolCallsMap.set(toolName, current);
      }
    }

    // Approximate system prompt tokens (first message)
    if (entry.role === "system") {
      systemPromptTokens = Math.ceil((entry.content?.length ?? 0) / 4); // ~4 chars per token
    }

    // Detect injected files
    if (entry.injected_files) {
      injectedFileTokens += entry.injected_files.reduce(
        (sum: number, f: any) => sum + (f.tokens ?? 0),
        0,
      );
    }
  }

  const toolCalls: ToolCall[] = Array.from(toolCallsMap.entries()).map(
    ([name, counts]) => ({
      name,
      count: counts.success + counts.error,
      successCount: counts.success,
      errorCount: counts.error,
    }),
  );

  const avgLatencyMs =
    latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;
  const maxLatencyMs = Math.max(...latencies, 0);
  const minLatencyMs = latencies.length > 0 ? Math.min(...latencies) : 0;

  return {
    llmCallCount: llmCalls.length,
    llmCallHistory: llmCalls,
    tokenBreakdown: {
      systemPrompt: systemPromptTokens,
      conversationHistory:
        totalInputTokens -
        systemPromptTokens -
        injectedFileTokens -
        totalCacheReadTokens,
      tools: 0, // Would require parsing tool schema tokens
      injectedFiles: injectedFileTokens,
      totalInput: totalInputTokens,
      totalOutput: totalOutputTokens,
      totalCacheRead: totalCacheReadTokens,
      totalCacheWrite: totalCacheWriteTokens,
    },
    costBreakdown: {
      inputCost: estimateTokenCost(totalInputTokens, "anthropic", "claude-opus-4.5", "input"),
      outputCost: estimateTokenCost(
        totalOutputTokens,
        "anthropic",
        "claude-opus-4.5",
        "output",
      ),
      cacheReadCost: estimateTokenCost(
        totalCacheReadTokens,
        "anthropic",
        "claude-opus-4.5",
        "cacheRead",
      ),
      cacheWriteCost: estimateTokenCost(
        totalCacheWriteTokens,
        "anthropic",
        "claude-opus-4.5",
        "cacheWrite",
      ),
      totalCost,
    },
    toolCalls,
    avgLatencyMs,
    maxLatencyMs,
    minLatencyMs,
  };
}

/**
 * Format token count for display
 */
export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`;
  }
  return String(tokens);
}

/**
 * Format cost for display
 */
export function formatCost(cost: number): string {
  if (cost < 0.01) {
    return `$${cost.toFixed(4)}`;
  }
  return `$${cost.toFixed(2)}`;
}

/**
 * Format duration for display
 */
export function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const minutes = seconds / 60;
  return `${minutes.toFixed(1)}m`;
}
