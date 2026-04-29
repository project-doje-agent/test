import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CliProcessModel,
  CodexCliModel,
  ClaudeCodeCliModel,
  QwenCliModel,
  resolveModel,
  KNOWN_MODEL_KINDS
} from "../src/features/providers/adapters/index.js";

let dir: string;

function shim(name: string, body: string): string {
  const p = path.join(dir, name);
  writeFileSync(p, `#!/usr/bin/env bash\n${body}\n`, "utf8");
  chmodSync(p, 0o755);
  return p;
}

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "agentflow-cli-"));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("cli adapters", () => {
  it("CliProcessModel returns trimmed stdout when not parsing JSON", async () => {
    const cmd = shim("echo-stdin.sh", `cat | tr -d '\\n' | awk '{print "ok:"$0}'`);
    const model = new CliProcessModel({ command: cmd, inputMode: "stdin-prompt" });
    const result = await model.generate({
      agentName: "t",
      messages: [{ role: "user", content: "hello" }],
      tools: [],
      runId: "r1"
    });
    expect(typeof result.content).toBe("string");
    expect(result.content as string).toContain("ok:");
    expect(result.content as string).toContain("hello");
  });

  it("CodexCliModel parses JSON stdout via extractField", async () => {
    const cmd = shim("codex-fake.sh", `cat >/dev/null; echo '{"text":"codex says hi"}'`);
    const model = new CodexCliModel({ command: cmd });
    const result = await model.generate({
      agentName: "t",
      messages: [{ role: "user", content: "ping" }],
      tools: [],
      runId: "r2"
    });
    expect(result.content).toBe("codex says hi");
  });

  it("ClaudeCodeCliModel extracts the .result field from JSON", async () => {
    const cmd = shim(
      "claude-fake.sh",
      `echo '{"result":"claude reply","type":"result","subtype":"success"}'`
    );
    const model = new ClaudeCodeCliModel({ command: cmd, args: [] });
    const result = await model.generate({
      agentName: "t",
      messages: [{ role: "user", content: "ping" }],
      tools: [],
      runId: "r3"
    });
    expect(result.content).toBe("claude reply");
  });

  it("QwenCliModel passes the prompt as an argv string", async () => {
    const cmd = shim("qwen-fake.sh", `echo "qwen got: $*"`);
    const model = new QwenCliModel({ command: cmd, args: [] });
    const result = await model.generate({
      agentName: "t",
      messages: [{ role: "user", content: "lookup" }],
      tools: [],
      runId: "r4"
    });
    expect(result.content as string).toContain("qwen got:");
    expect(result.content as string).toContain("lookup");
  });

  it("CliProcessModel surfaces non-zero exit codes", async () => {
    const cmd = shim("fail.sh", `echo 'boom' >&2; exit 7`);
    const model = new CliProcessModel({ command: cmd });
    await expect(
      model.generate({
        agentName: "t",
        messages: [{ role: "user", content: "x" }],
        tools: [],
        runId: "r5"
      })
    ).rejects.toThrow(/exited with code 7/);
  });

  it("resolveModel produces the right adapter for each known kind", () => {
    for (const kind of KNOWN_MODEL_KINDS) {
      const adapter = resolveModel({
        kind,
        options: kind.startsWith("cli") ? { command: "/bin/true" } : {}
      });
      expect(adapter.name).toBeTypeOf("string");
      expect(typeof adapter.generate).toBe("function");
    }
  });
});
