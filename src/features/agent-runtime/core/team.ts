import type { Agent } from "../../../agent.js";

export class SubagentRunner {
  private readonly agents = new Map<string, Agent>();

  constructor(agents: Agent[]) {
    for (const agent of agents) this.agents.set(agent.name, agent);
  }

  async run(role: string, input: string): Promise<{ role: string; output: string }> {
    const agent = this.agents.get(role);
    if (!agent) throw new Error(`Subagent not found: ${role}`);
    const result = await agent.run(input);
    return { role, output: result.output };
  }

  async runMany(roles: string[], input: string): Promise<Array<{ role: string; output: string }>> {
    return Promise.all(roles.map((role) => this.run(role, input)));
  }
}

export class TeamWorkflow {
  private readonly roles: string[] = [];

  constructor(readonly name: string, private readonly runner: SubagentRunner) {}

  sequence(role: string): this {
    this.roles.push(role);
    return this;
  }

  async run(input: string): Promise<{ output: string; steps: Array<{ role: string; output: string }> }> {
    let current = input;
    const steps: Array<{ role: string; output: string }> = [];
    for (const role of this.roles) {
      const result = await this.runner.run(role, current);
      steps.push(result);
      current = result.output;
    }
    return { output: current, steps };
  }
}
