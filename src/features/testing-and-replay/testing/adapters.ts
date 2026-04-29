import type {
  AgentEvent,
  EventBusAdapter,
  ModelAdapter,
  ModelRequest,
  ModelResponse,
  PolicyAdapter,
  PolicyContext,
  PolicyDecision,
  RunState,
  StateStoreAdapter,
  ToolCall
} from "../../../types.js";

export class EventCollector implements EventBusAdapter {
  readonly events: AgentEvent[] = [];

  async publish(event: AgentEvent): Promise<void> {
    this.events.push(event);
  }
}

export class MemoryStateStore implements StateStoreAdapter {
  private readonly states = new Map<string, RunState>();

  async set(state: RunState): Promise<void> {
    this.states.set(state.runId, state);
  }

  async get(runId: string): Promise<RunState | undefined> {
    return this.states.get(runId);
  }
}

export function allowAllPolicy(): PolicyAdapter {
  return {
    async checkTool(): Promise<PolicyDecision> {
      return { allowed: true };
    }
  };
}

export function denyAllPolicy(reason = "Tool blocked by default policy"): PolicyAdapter {
  return {
    async checkTool(): Promise<PolicyDecision> {
      return { allowed: false, reason };
    }
  };
}

export function rejectToolPolicy(toolName: string, reason: string): PolicyAdapter {
  return {
    async checkTool(call: ToolCall): Promise<PolicyDecision> {
      if (call.tool === toolName) {
        return { allowed: false, reason };
      }

      return { allowed: true };
    }
  };
}

export type MockModelScript =
  | string
  | ToolCall
  | Array<string | ToolCall>
  | ((request: ModelRequest) => string | ToolCall | Array<string | ToolCall>);

export function mockModel(script: MockModelScript): ModelAdapter {
  let index = 0;
  return {
    name: "mock",
    async generate(request: ModelRequest): Promise<ModelResponse> {
      const content =
        typeof script === "function"
          ? script(request)
          : Array.isArray(script)
            ? script[Math.min(index++, script.length - 1)]
            : script;
      if (content === undefined) {
        throw new Error("Mock model script is empty");
      }
      return { content };
    }
  };
}

export class CustomHttpModelAdapter implements ModelAdapter {
  readonly name: string;

  constructor(
    private readonly endpoint: string,
    options: { name?: string; headers?: Record<string, string> } = {}
  ) {
    this.name = options.name ?? "custom-http";
    this.headers = options.headers ?? {};
  }

  private readonly headers: Record<string, string>;

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...this.headers
      },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      throw new Error(`Model endpoint failed with ${response.status}`);
    }

    const body = (await response.json()) as { content?: unknown };
    if (typeof body.content !== "string" && !isToolCall(body.content)) {
      throw new Error("Model endpoint must return string content or a tool call");
    }

    return { content: body.content };
  }
}

function isToolCall(value: unknown): value is ToolCall {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ToolCall).tool === "string" &&
    "input" in value
  );
}

export function unusedPolicyContext(_: PolicyContext): void {
  return undefined;
}
