import type { ToolDefinition } from "../../../types.js";

export function createTool<Input = unknown, Output = unknown>(
  definition: ToolDefinition<Input, Output>
): ToolDefinition<Input, Output> {
  return definition;
}
