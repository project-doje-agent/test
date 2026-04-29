import { randomUUID } from "node:crypto";
import { denyAllPolicy } from "../../../adapters.js";
import type { BudgetTracker } from "../../../budget.js";
import { AgentFlowError } from "../../../errors.js";
import type { HookBus } from "../../../hooks.js";
import type {
  AgentEvent,
  AgentRunOptions,
  AgentRunResult,
  Message,
  ModelAdapter,
  PolicyAdapter,
  ReplayStoreAdapter,
  StateStoreAdapter,
  TelemetryAdapter,
  ToolCall,
  ToolDefinition,
  ToolResult
} from "../../../types.js";

export interface AgentConfig {
  name: string;
  instructions?: string | undefined;
  model: ModelAdapter;
  tools?: ToolDefinition[];
  policy?: PolicyAdapter;
  eventBus?: { publish(event: AgentEvent): Promise<void> };
  telemetry?: TelemetryAdapter;
  stateStore?: StateStoreAdapter;
  maxToolRounds?: number;
  parallelTools?: boolean;
  replay?: ReplayStoreAdapter;
  hooks?: HookBus;
  budget?: BudgetTracker;
}

export class Agent {
  readonly name: string;
  readonly instructions: string | undefined;
  readonly model: ModelAdapter;
  readonly tools: ToolDefinition[];
  private readonly toolByName: Map<string, ToolDefinition>;
  readonly policy: PolicyAdapter;
  private readonly eventBus: { publish(event: AgentEvent): Promise<void> } | undefined;
  private readonly telemetry: TelemetryAdapter | undefined;
  private readonly stateStore: StateStoreAdapter | undefined;
  private readonly maxToolRounds: number;
  private readonly parallelTools: boolean;
  private readonly replay: ReplayStoreAdapter | undefined;
  private readonly hooks: HookBus | undefined;
  private readonly budget: BudgetTracker | undefined;

  constructor(config: AgentConfig) {
    this.name = config.name;
    this.instructions = config.instructions;
    this.model = config.model;
    this.tools = config.tools ?? [];
    this.toolByName = new Map(this.tools.map((tool) => [tool.name, tool]));
    this.policy = config.policy ?? denyAllPolicy();
    this.eventBus = config.eventBus;
    this.telemetry = config.telemetry;
    this.stateStore = config.stateStore;
    this.maxToolRounds = config.maxToolRounds ?? 8;
    this.parallelTools = config.parallelTools ?? false;
    this.replay = config.replay;
    this.hooks = config.hooks;
    this.budget = config.budget;
  }

  async run(input: string, options: AgentRunOptions = {}): Promise<AgentRunResult> {
    const runId = randomUUID();
    throwIfAborted(options.signal);
    const messages: Message[] = [...(options.messages ?? []), { role: "user", content: input }];
    const trace: AgentEvent[] = [];
    const toolResults: ToolResult[] = [];
    const emit = async (type: AgentEvent["type"], data?: unknown): Promise<void> => {
      const event: AgentEvent = {
        type,
        runId,
        agentName: this.name,
        timestamp: new Date().toISOString(),
        data
      };
      trace.push(event);
      await this.eventBus?.publish(event);
      await this.telemetry?.record(event);
      await options.onEvent?.(event);
    };

    await this.stateStore?.set({
      runId,
      agentName: this.name,
      status: "running",
      threadId: options.threadId,
      input,
      updatedAt: new Date().toISOString()
    });

    try {
      await emit("run.started", { input });

      let output = "";
      const maxSteps = options.maxSteps ?? this.maxToolRounds;
      for (let round = 0; round < maxSteps; round += 1) {
        throwIfAborted(options.signal);
        await this.hooks?.emit("preModel", { agentName: this.name, input: { round, messages } });
        this.budget?.recordModelCall();
        await emit("model.started", { round });
        const modelRequest = {
          agentName: this.name,
          instructions: this.instructions,
          messages,
          tools: this.tools,
          runId,
          threadId: options.threadId,
          signal: options.signal
        };
        let response;
        if (typeof this.model.stream === "function") {
          let accumulated = "";
          for await (const delta of this.model.stream(modelRequest)) {
            if (!delta) continue;
            accumulated += delta;
            await emit("model.delta", { round, delta });
          }
          response = { content: accumulated };
        } else {
          response = await this.model.generate(modelRequest);
        }
        throwIfAborted(options.signal);
        await emit("model.completed", { round, content: response.content });
        await this.hooks?.emit("postModel", { agentName: this.name, output: response.content });

        const parts = Array.isArray(response.content) ? response.content : [response.content];
        const calls = parts.filter(isToolCall);
        const text = parts.filter((part): part is string => typeof part === "string").join("");

        if (text.length > 0) {
          output = text;
          messages.push({ role: "assistant", content: text });
        }

        if (calls.length === 0) {
          await emit("run.completed", { output });
          await this.hooks?.emit("onRunComplete", { agentName: this.name, output });
          const result = { runId, output, messages, toolResults, trace: { events: trace } };
          await this.replay?.record({
            runId,
            agentName: this.name,
            input,
            output,
            messages,
            toolResults,
            events: trace
          });
          await this.stateStore?.set({
            runId,
            agentName: this.name,
            status: "completed",
            threadId: options.threadId,
            input,
            output,
            updatedAt: new Date().toISOString()
          });
          return result;
        }

        const executeCall = async (call: ToolCall): Promise<ToolResult> => {
          const tool = this.toolByName.get(call.tool);
          if (!tool) {
            throw new Error(`Tool not found: ${call.tool}`);
          }

          const decision = await this.policy.checkTool(call, {
            runId,
            threadId: options.threadId,
            agentName: this.name
          });
          if (!decision.allowed) {
            await emit("tool.blocked", { call, reason: decision.reason });
            throw new AgentFlowError("TOOL_BLOCKED", decision.reason ?? `Tool blocked: ${call.tool}`, {
              phase: "tool",
              retryable: false,
              details: { tool: call.tool }
            });
          }

          throwIfAborted(options.signal);
          this.budget?.recordToolCall();
          await this.hooks?.emit("preToolUse", { toolName: call.tool, input: call.input });
          await emit("tool.started", { call });
          let toolOutput: unknown;
          try {
            toolOutput = await tool.execute(call.input, {
              runId,
              threadId: options.threadId,
              agentName: this.name,
              emit: async (event) => {
                trace.push(event);
                await this.eventBus?.publish(event);
                await this.telemetry?.record(event);
                await options.onEvent?.(event);
              }
            });
          } catch (error) {
            throw new AgentFlowError("TOOL_FAILED", `Tool failed: ${call.tool}`, {
              phase: "tool",
              retryable: false,
              cause: error,
              details: { tool: call.tool }
            });
          }
          await emit("tool.completed", { tool: call.tool, output: toolOutput });
          await this.hooks?.emit("postToolUse", { toolName: call.tool, output: toolOutput });
          return { tool: call.tool, output: toolOutput };
        };

        const roundResults =
          options.parallelTools ?? this.parallelTools
            ? await Promise.all(calls.map((call) => executeCall(call)))
            : [];
        if (!(options.parallelTools ?? this.parallelTools)) {
          for (const call of calls) {
            roundResults.push(await executeCall(call));
          }
        }

        for (const toolResult of roundResults) {
          toolResults.push(toolResult);
          messages.push({
            role: "tool",
            name: toolResult.tool,
            content: JSON.stringify(toolResult.output)
          });
        }
      }

      throw new Error(`Exceeded max tool rounds: ${maxSteps}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.hooks?.emit("onRunFailed", { agentName: this.name, error: message });
      await emit("run.failed", { error: message });
      await this.stateStore?.set({
        runId,
        agentName: this.name,
        status: "failed",
        threadId: options.threadId,
        input,
        error: message,
        updatedAt: new Date().toISOString()
      });
      throw error;
    }
  }

  diagnostics(): { toolCount: number; toolLookupMode: "map" } {
    return {
      toolCount: this.toolByName.size,
      toolLookupMode: "map"
    };
  }
}

export function defineAgent(config: AgentConfig): Agent {
  return new Agent(config);
}

function isToolCall(value: string | ToolCall): value is ToolCall {
  return typeof value === "object" && value !== null && typeof value.tool === "string";
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new AgentFlowError("ABORTED", "Run aborted", { phase: "runtime", retryable: true });
  }
}
