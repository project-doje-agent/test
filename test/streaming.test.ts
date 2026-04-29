import { describe, it, expect } from "vitest";
import { Agent } from "../src/agent.js";
import type { ModelAdapter, ModelRequest, AgentEvent } from "../src/types.js";

class StreamingMock implements ModelAdapter {
  name = "mock-stream";
  constructor(private readonly chunks: string[]) {}
  async generate() {
    return { content: this.chunks.join("") };
  }
  async *stream(_request: ModelRequest) {
    for (const chunk of this.chunks) {
      yield chunk;
    }
  }
}

describe("model streaming", () => {
  it("emits model.delta events when the adapter exposes stream()", async () => {
    const agent = new Agent({
      name: "streamer",
      instructions: "be brief",
      model: new StreamingMock(["hello ", "world", "!"])
    });

    const events: AgentEvent[] = [];
    const result = await agent.run("ping", { onEvent: (event) => events.push(event) });

    const deltas = events.filter((event) => event.type === "model.delta");
    expect(deltas.length).toBe(3);
    expect(deltas.map((event) => (event.data as { delta: string }).delta)).toEqual([
      "hello ",
      "world",
      "!"
    ]);
    expect(result.output).toBe("hello world!");
  });

  it("falls back to generate() when stream() is absent", async () => {
    class NonStreaming implements ModelAdapter {
      name = "nonstream";
      async generate() {
        return { content: "complete" };
      }
    }
    const agent = new Agent({
      name: "fallback",
      instructions: "be brief",
      model: new NonStreaming()
    });
    const events: AgentEvent[] = [];
    const result = await agent.run("ping", { onEvent: (event) => events.push(event) });
    expect(events.some((event) => event.type === "model.delta")).toBe(false);
    expect(result.output).toBe("complete");
  });
});
