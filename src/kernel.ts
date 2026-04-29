import { EventCollector, MemoryStateStore } from "./adapters.js";
import { ApprovalQueue } from "./governance.js";
import { ModelRouter } from "./models.js";
import { Registry, ToolRegistry } from "./registry.js";
import { Scheduler } from "./scheduler.js";
import { InMemorySkillRegistry, PluginRegistry } from "./skills.js";
import { HookBus } from "./hooks.js";
import { InMemoryMemoryStore } from "./memory.js";
import { WorkQueue } from "./workers.js";
import type { Agent } from "./agent.js";
import type { ToolDefinition } from "./types.js";

export class AgentFlowKernel {
  readonly agents = new Registry<Agent>();
  readonly tools = new ToolRegistry<ToolDefinition>();
  readonly models = new ModelRouter();
  readonly skills = new InMemorySkillRegistry();
  readonly memory = new InMemoryMemoryStore();
  readonly state = new MemoryStateStore();
  readonly events = new EventCollector();
  readonly scheduler = new Scheduler();
  readonly hooks = new HookBus();
  readonly approvals = new ApprovalQueue();
  readonly workers = new WorkQueue();
  readonly plugins = new PluginRegistry();
}
