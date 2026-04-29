export type AgentFlowErrorCode =
  | "ABORTED"
  | "BUDGET_EXCEEDED"
  | "MODEL_FAILED"
  | "TOOL_BLOCKED"
  | "TOOL_FAILED"
  | "NOT_FOUND"
  | "VALIDATION_FAILED";

export interface AgentFlowErrorOptions {
  phase?: string;
  retryable?: boolean;
  cause?: unknown;
  details?: Record<string, unknown>;
}

export class AgentFlowError extends Error {
  readonly code: AgentFlowErrorCode;
  readonly phase: string | undefined;
  readonly retryable: boolean;
  readonly details: Record<string, unknown> | undefined;
  override readonly cause: unknown;

  constructor(code: AgentFlowErrorCode, message: string, options: AgentFlowErrorOptions = {}) {
    super(message);
    this.name = "AgentFlowError";
    this.code = code;
    this.phase = options.phase;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
    this.cause = options.cause;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      phase: this.phase,
      retryable: this.retryable,
      details: this.details
    };
  }
}
