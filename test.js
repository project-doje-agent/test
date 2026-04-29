import { Agent, AgentFlowServer, mockModel } from "agentflow";
const agent = new Agent({ name: "demo", instructions: "be brief", model: mockModel("hello!") });
const server = new AgentFlowServer({ agents: [agent] });
const { url } = await server.listen(3000);
console.log(url); // http://127.0.0.1:3000  → React UI
