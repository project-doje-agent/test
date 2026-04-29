import type { Agent } from "../../../agent.js";

export interface WorkflowStepResult {
  name: string;
  output: string;
}

export interface WorkflowRunResult {
  output: string;
  steps: WorkflowStepResult[];
}

export class Workflow {
  private readonly steps: Array<{ name: string; agent: Agent }> = [];

  constructor(readonly name: string) {}

  step(name: string, agent: Agent): this {
    this.steps.push({ name, agent });
    return this;
  }

  async run(input: string): Promise<WorkflowRunResult> {
    let current = input;
    const results: WorkflowStepResult[] = [];

    for (const step of this.steps) {
      const result = await step.agent.run(current);
      current = result.output;
      results.push({ name: step.name, output: result.output });
    }

    return { output: current, steps: results };
  }
}

export function defineWorkflow(name: string): Workflow {
  return new Workflow(name);
}
