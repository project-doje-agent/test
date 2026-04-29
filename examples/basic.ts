import {
  AgentFlowServer,
  allowAllPolicy,
  createTool,
  defineAgent,
  defineWorkflow,
  mockModel
} from "../src/index.js";

const summarize = createTool({
  name: "summarize",
  description: "Summarize text into one sentence.",
  inputSchema: {
    type: "object",
    properties: { text: { type: "string" } },
    required: ["text"]
  },
  execute: async (input: { text: string }) => input.text.split(".")[0] ?? input.text
});

const researcher = defineAgent({
  name: "researcher",
  instructions: "Gather the core point.",
  model: mockModel([
    { tool: "summarize", input: { text: "AgentFlow is independent. It is adapter-first." } },
    "AgentFlow is independent."
  ]),
  tools: [summarize],
  policy: allowAllPolicy()
});

const writer = defineAgent({
  name: "writer",
  instructions: "Turn notes into a concise answer.",
  model: mockModel(({ messages }) => `Final: ${messages.at(-1)?.content}`)
});

const workflow = defineWorkflow("research-and-write")
  .step("research", researcher)
  .step("write", writer);

const result = await workflow.run("Explain AgentFlow");
console.log(result.output);

const server = new AgentFlowServer({ agents: [researcher, writer] });
const address = await server.listen(3333);
console.log(`AgentFlow server listening at ${address.url}`);

