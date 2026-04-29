import { AgentFlowError } from "../../../errors.js";

export interface BudgetLimits {
  maxModelCalls?: number;
  maxToolCalls?: number;
}

export interface BudgetSnapshot {
  modelCalls: number;
  toolCalls: number;
  limits: BudgetLimits;
}

export class BudgetTracker {
  private modelCalls = 0;
  private toolCalls = 0;

  constructor(private readonly limits: BudgetLimits = {}) {}

  recordModelCall(): void {
    if (this.limits.maxModelCalls !== undefined && this.modelCalls >= this.limits.maxModelCalls) {
      throw new AgentFlowError("BUDGET_EXCEEDED", "Model call budget exceeded", {
        phase: "model",
        retryable: false,
        details: { ...this.snapshot() }
      });
    }
    this.modelCalls += 1;
  }

  recordToolCall(): void {
    if (this.limits.maxToolCalls !== undefined && this.toolCalls >= this.limits.maxToolCalls) {
      throw new AgentFlowError("BUDGET_EXCEEDED", "Tool call budget exceeded", {
        phase: "tool",
        retryable: false,
        details: { ...this.snapshot() }
      });
    }
    this.toolCalls += 1;
  }

  snapshot(): BudgetSnapshot {
    return {
      modelCalls: this.modelCalls,
      toolCalls: this.toolCalls,
      limits: this.limits
    };
  }
}
