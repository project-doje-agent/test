import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { AgentRunResult, ModelAdapter, ModelRequest, ModelResponse, ReplayArtifact, ReplayStoreAdapter } from "../../../types.js";

export class ReplayRecorder implements ReplayStoreAdapter {
  private readonly recorded: ReplayArtifact[] = [];

  constructor(private readonly stores: ReplayStoreAdapter[] = []) {}

  async record(artifact: ReplayArtifact): Promise<void> {
    this.recorded.push(structuredClone(artifact));
    await Promise.all(this.stores.map((store) => store.record(artifact)));
  }

  artifacts(): ReplayArtifact[] {
    return this.recorded.map((artifact) => structuredClone(artifact));
  }
}

export class FileReplayStore implements ReplayStoreAdapter {
  constructor(private readonly filePath: string) {}

  async record(artifact: ReplayArtifact): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, `${JSON.stringify(artifact)}\n`);
  }
}

export class ReplayModel implements ModelAdapter {
  readonly name = "replay";

  constructor(private readonly artifact: ReplayArtifact | undefined) {}

  async generate(_: ModelRequest): Promise<ModelResponse> {
    if (!this.artifact) {
      throw new Error("Replay artifact is missing");
    }
    return { content: this.artifact.output };
  }
}

export class ReplayRunner {
  constructor(private readonly model: ReplayModel) {}

  async run(input: { agentName: string; input: string }): Promise<AgentRunResult> {
    const response = await this.model.generate({
      agentName: input.agentName,
      messages: [{ role: "user", content: input.input }],
      tools: [],
      runId: "replay"
    });
    const output = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    return {
      runId: "replay",
      output,
      messages: [
        { role: "user", content: input.input },
        { role: "assistant", content: output }
      ],
      toolResults: [],
      trace: { events: [] }
    };
  }
}
