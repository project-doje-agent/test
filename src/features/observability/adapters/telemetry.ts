import type { AgentEvent, TelemetryAdapter } from "../../../types.js";

export class InMemoryTelemetry implements TelemetryAdapter {
  readonly events: AgentEvent[] = [];
  readonly lines: string[] = [];

  async record(event: AgentEvent): Promise<void> {
    this.events.push(event);
  }

  toOpenTelemetry(): Array<{ name: string; attributes: Record<string, unknown> }> {
    return [
      ...this.events.map((event) => ({
        name: event.type,
        attributes: { runId: event.runId, agentName: event.agentName, data: event.data }
      })),
      ...this.lines.map((line) => {
        const event = JSON.parse(line) as AgentEvent;
        return {
          name: event.type,
          attributes: { runId: event.runId, agentName: event.agentName, data: event.data }
        };
      })
    ];
  }
}

export class ConsoleJsonTelemetry implements TelemetryAdapter {
  constructor(private readonly output: { write(line: string): void } = process.stdout) {}

  async record(event: AgentEvent): Promise<void> {
    this.output.write(`${JSON.stringify(event)}\n`);
  }
}
