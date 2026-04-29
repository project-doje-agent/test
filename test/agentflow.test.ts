import { afterEach, describe, expect, test } from "vitest";
import {
  Agent,
  AgentFlowServer,
  EventCollector,
  MemoryStateStore,
  Workflow,
  allowAllPolicy,
  createTool,
  defineAgent,
  defineWorkflow,
  mockModel,
  rejectToolPolicy
} from "../src/index.js";

const servers: AgentFlowServer[] = [];

afterEach(async () => {
  await Promise.all(servers.map((server) => server.close()));
  servers.length = 0;
});

describe("AgentFlow", () => {
  test("runs a provider-neutral agent with a model adapter", async () => {
    const agent = defineAgent({
      name: "writer",
      instructions: "Answer concisely.",
      model: mockModel("hello from a model")
    });

    const result = await agent.run("Say hello");

    expect(result.output).toBe("hello from a model");
    expect(result.trace.events.map((event) => event.type)).toEqual([
      "run.started",
      "model.started",
      "model.completed",
      "run.completed"
    ]);
  });

  test("executes typed tools requested by a model adapter", async () => {
    const add = createTool({
      name: "add",
      description: "Add two numbers.",
      inputSchema: {
        type: "object",
        properties: {
          a: { type: "number" },
          b: { type: "number" }
        },
        required: ["a", "b"]
      },
      execute: async (input: { a: number; b: number }) => input.a + input.b
    });

    const agent = new Agent({
      name: "math",
      model: mockModel([
        { tool: "add", input: { a: 2, b: 5 } },
        "The answer is 7."
      ]),
      tools: [add],
      policy: allowAllPolicy()
    });

    const result = await agent.run("2 + 5?");

    expect(result.output).toBe("The answer is 7.");
    expect(result.toolResults).toEqual([{ tool: "add", output: 7 }]);
  });

  test("blocks unsafe tool execution through a policy adapter", async () => {
    const shell = createTool({
      name: "shell",
      description: "Run a command.",
      inputSchema: { type: "object" },
      execute: async () => "should not run"
    });

    const agent = new Agent({
      name: "guarded",
      model: mockModel([{ tool: "shell", input: { cmd: "rm -rf /" } }]),
      tools: [shell],
      policy: rejectToolPolicy("shell", "shell requires explicit approval")
    });

    await expect(agent.run("delete everything")).rejects.toThrow(
      "shell requires explicit approval"
    );
  });

  test("composes agents into a deterministic workflow", async () => {
    const planner = defineAgent({
      name: "planner",
      model: mockModel("plan: write tests first")
    });
    const builder = defineAgent({
      name: "builder",
      model: mockModel(({ messages }) => `built from ${messages.at(-1)?.content}`)
    });

    const workflow = defineWorkflow("build-flow")
      .step("plan", planner)
      .step("build", builder);

    const result = await workflow.run("make an agent framework");

    expect(result.output).toBe("built from plan: write tests first");
    expect(result.steps.map((step) => step.name)).toEqual(["plan", "build"]);
  });

  test("streams live events to an event bus adapter", async () => {
    const events = new EventCollector();
    const agent = defineAgent({
      name: "streamer",
      model: mockModel("stream complete"),
      eventBus: events
    });

    await agent.run("go");

    expect(events.events.map((event) => event.type)).toContain("run.completed");
  });

  test("persists run state through a state store adapter", async () => {
    const state = new MemoryStateStore();
    const agent = defineAgent({
      name: "stateful",
      model: mockModel("saved"),
      stateStore: state
    });

    const result = await agent.run("remember this", { threadId: "thread-a" });
    const saved = await state.get(result.runId);

    expect(saved?.status).toBe("completed");
    expect(saved?.threadId).toBe("thread-a");
  });

  test("serves agents over HTTP and SSE-compatible event streams", async () => {
    const agent = defineAgent({
      name: "api",
      model: mockModel("http response")
    });
    const server = new AgentFlowServer({ agents: [agent] });
    servers.push(server);
    const address = await server.listen(0);

    const runResponse = await fetch(`${address.url}/agents/api/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "hello" })
    });
    const runBody = await runResponse.json();

    expect(runResponse.status).toBe(200);
    expect(runBody.output).toBe("http response");

    const eventsResponse = await fetch(`${address.url}/agents/api/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "hello" })
    });
    const eventsText = await eventsResponse.text();

    expect(eventsResponse.headers.get("content-type")).toContain(
      "text/event-stream"
    );
    expect(eventsText).toContain("event: run.completed");
  });
});

