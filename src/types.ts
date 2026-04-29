export type Role = "system" | "user" | "assistant" | "tool";

export interface Message {
  role: Role;
  content: string;
  name?: string | undefined;
}

export interface ToolCall {
  tool: string;
  input: unknown;
}

export type ModelContent = string | ToolCall | Array<string | ToolCall>;

export interface ModelRequest {
  agentName: string;
  instructions?: string | undefined;
  messages: Message[];
  tools: ToolDefinition[];
  runId: string;
  threadId?: string | undefined;
  signal?: AbortSignal | undefined;
}

export interface ModelResponse {
  content: ModelContent;
  raw?: unknown;
}

export interface ModelAdapter {
  name: string;
  generate(request: ModelRequest): Promise<ModelResponse>;
  /**
   * Optional incremental token stream. When present, the kernel uses it to
   * emit `model.delta` events; the final accumulated text is then wrapped
   * into a `ModelResponse` for the rest of the loop.
   */
  stream?(request: ModelRequest): AsyncIterable<string>;
}

export interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  description?: string;
  additionalProperties?: boolean | JsonSchema;
}

export interface ToolDefinition<Input = unknown, Output = unknown> {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  execute(input: Input, context: ToolContext): Promise<Output> | Output;
}

export interface ToolAdapter<Input = unknown, Output = unknown>
  extends ToolDefinition<Input, Output> {}

export interface ToolContext {
  runId: string;
  threadId?: string | undefined;
  agentName: string;
  emit(event: AgentEvent): Promise<void>;
}

export interface PolicyDecision {
  allowed: boolean;
  reason?: string | undefined;
}

export interface PolicyAdapter {
  checkTool(call: ToolCall, context: PolicyContext): Promise<PolicyDecision>;
}

export interface PolicyContext {
  runId: string;
  threadId?: string | undefined;
  agentName: string;
}

export type AgentEventType =
  | "run.started"
  | "model.started"
  | "model.delta"
  | "model.completed"
  | "tool.started"
  | "tool.completed"
  | "tool.blocked"
  | "run.completed"
  | "run.failed";

export interface AgentEvent {
  type: AgentEventType;
  runId: string;
  agentName: string;
  timestamp: string;
  data?: unknown;
}

export interface EventBusAdapter {
  publish(event: AgentEvent): Promise<void>;
}

export interface RunState {
  runId: string;
  agentName: string;
  status: "running" | "completed" | "failed";
  threadId?: string | undefined;
  input: string;
  output?: string | undefined;
  error?: string | undefined;
  updatedAt: string;
}

export interface StateStoreAdapter {
  set(state: RunState): Promise<void>;
  get(runId: string): Promise<RunState | undefined>;
}

export interface MemoryAdapter<Record = unknown, SearchOptions = unknown> {
  put(record: Record): Promise<Record>;
  search(query: string, options?: SearchOptions): Promise<Record[]>;
}

export interface VectorStoreAdapter<VectorRecord = unknown> {
  upsert(record: VectorRecord): Promise<void>;
  query(vector: number[], limit?: number): Promise<VectorRecord[]>;
}

export interface TransportAdapter {
  name: string;
}

export interface DeliveryAdapter<Message = unknown> {
  deliver(message: Message): Promise<void>;
}

export interface SandboxExecRequest {
  command: string;
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

export interface SandboxExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  skipped?: boolean;
}

export interface SandboxAdapter {
  exec(request: string | SandboxExecRequest): Promise<SandboxExecResult>;
}

export interface SecurityPolicyAdapter extends PolicyAdapter {
  scanInput(input: string): PolicyDecision;
}

export interface ReplayArtifact {
  runId: string;
  agentName: string;
  input: string;
  output: string;
  messages: Message[];
  toolResults: ToolResult[];
  events: AgentEvent[];
}

export interface ReplayStoreAdapter {
  record(artifact: ReplayArtifact): Promise<void>;
}

export interface TelemetryAdapter {
  record(event: AgentEvent): Promise<void>;
}

export interface ToolResult {
  tool: string;
  output: unknown;
}

export interface RunTrace {
  events: AgentEvent[];
}

export interface AgentRunOptions {
  threadId?: string | undefined;
  messages?: Message[];
  onEvent?: (event: AgentEvent) => void | Promise<void>;
  signal?: AbortSignal | undefined;
  maxSteps?: number | undefined;
  parallelTools?: boolean | undefined;
}

export interface AgentRunResult {
  runId: string;
  output: string;
  messages: Message[];
  toolResults: ToolResult[];
  trace: RunTrace;
}
