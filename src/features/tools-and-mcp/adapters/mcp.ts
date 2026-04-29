import { createTool } from "../../../tool.js";
import type { JsonSchema, ToolDefinition } from "../../../types.js";

export interface McpToolConfig {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  invoke(input: unknown): Promise<unknown> | unknown;
}

export function createMcpTool(config: McpToolConfig): ToolDefinition {
  return createTool({
    name: config.name,
    description: config.description,
    inputSchema: config.inputSchema,
    execute: async (input) => config.invoke(input)
  });
}
