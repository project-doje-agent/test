export { EventCollector, MemoryStateStore, mockModel } from "../adapters.js";
export { InMemoryChannel } from "../channel.js";
export { InMemoryMemoryStore } from "../memory.js";
export { DryRunSandbox } from "../sandbox.js";
export { ReplayModel, ReplayRecorder, ReplayRunner } from "../replay.js";
export { InMemoryTelemetry } from "../telemetry.js";
export type { ReplayArtifact } from "../types.js";

export function snapshotJson(value: unknown): string {
  return `${JSON.stringify(value, Object.keys(value as Record<string, unknown>).sort(), 2)}\n`;
}
