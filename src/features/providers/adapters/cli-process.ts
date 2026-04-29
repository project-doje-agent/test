import { spawn } from "node:child_process";
import type { ModelAdapter, ModelRequest, ModelResponse } from "../../../types.js";

export interface CliProcessOptions {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  inputMode?: "stdin-prompt" | "stdin-json" | "arg";
  parseJsonStdout?: boolean;
  extractField?: (parsed: unknown) => string;
  timeoutMs?: number;
  name?: string;
}

/**
 * Run a CLI binary as a model. Used to wrap local agent CLIs (codex, claude-code,
 * qwen-code, hermes, openclaw, etc.) as ModelAdapters without an HTTP layer.
 */
export class CliProcessModel implements ModelAdapter {
  readonly name: string;

  constructor(private readonly options: CliProcessOptions) {
    this.name = options.name ?? `cli:${options.command}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const prompt = renderPrompt(request);
    const stdin = this.buildStdin(prompt, request);
    const args = this.buildArgs(prompt);

    const stdout = await runProcess(this.options, args, stdin, request.signal);
    if (this.options.parseJsonStdout) {
      const parsed = safeJson(stdout);
      const text = this.options.extractField
        ? this.options.extractField(parsed)
        : pickText(parsed) ?? stdout;
      return { content: text, raw: parsed ?? stdout };
    }
    return { content: stdout.trim(), raw: stdout };
  }

  /**
   * Stream stdout incrementally. For JSON-parsing CLIs we accumulate and emit
   * the parsed text once at the end (most CLIs flush a single JSON object on
   * close); for plain CLIs we yield each chunk as a delta.
   */
  async *stream(request: ModelRequest): AsyncIterable<string> {
    const prompt = renderPrompt(request);
    const stdin = this.buildStdin(prompt, request);
    const args = this.buildArgs(prompt);

    if (this.options.parseJsonStdout) {
      const stdout = await runProcess(this.options, args, stdin, request.signal);
      const parsed = safeJson(stdout);
      const text = this.options.extractField
        ? this.options.extractField(parsed)
        : pickText(parsed) ?? stdout;
      if (text) yield text;
      return;
    }

    for await (const chunk of streamProcess(this.options, args, stdin, request.signal)) {
      yield chunk;
    }
  }

  private buildStdin(prompt: string, request: ModelRequest): string | undefined {
    if (this.options.inputMode === "arg") return undefined;
    if (this.options.inputMode === "stdin-json") {
      return JSON.stringify({ instructions: request.instructions, messages: request.messages });
    }
    return prompt;
  }

  private buildArgs(prompt: string): string[] {
    const base = this.options.args ?? [];
    return this.options.inputMode === "arg" ? [...base, prompt] : base;
  }
}

export class CodexCliModel extends CliProcessModel {
  constructor(options: Partial<CliProcessOptions> = {}) {
    super({
      command: options.command ?? "codex",
      args: options.args ?? ["exec", "--json"],
      inputMode: options.inputMode ?? "stdin-prompt",
      parseJsonStdout: options.parseJsonStdout ?? true,
      extractField: options.extractField ?? ((parsed: unknown) => pickText(parsed) ?? ""),
      name: options.name ?? "cli:codex",
      ...(options.cwd !== undefined && { cwd: options.cwd }),
      ...(options.env !== undefined && { env: options.env }),
      ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs })
    });
  }
}

export class ClaudeCodeCliModel extends CliProcessModel {
  constructor(options: Partial<CliProcessOptions> = {}) {
    super({
      command: options.command ?? "claude",
      args: options.args ?? ["-p", "--output-format", "json"],
      inputMode: options.inputMode ?? "arg",
      parseJsonStdout: options.parseJsonStdout ?? true,
      extractField:
        options.extractField ??
        ((parsed: unknown) => {
          if (parsed && typeof parsed === "object" && "result" in parsed) {
            const result = (parsed as { result?: unknown }).result;
            if (typeof result === "string") return result;
          }
          return pickText(parsed) ?? "";
        }),
      name: options.name ?? "cli:claude-code",
      ...(options.cwd !== undefined && { cwd: options.cwd }),
      ...(options.env !== undefined && { env: options.env }),
      ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs })
    });
  }
}

export class QwenCliModel extends CliProcessModel {
  constructor(options: Partial<CliProcessOptions> = {}) {
    super({
      command: options.command ?? "qwen",
      args: options.args ?? ["-p"],
      inputMode: options.inputMode ?? "arg",
      parseJsonStdout: false,
      name: options.name ?? "cli:qwen-code",
      ...(options.cwd !== undefined && { cwd: options.cwd }),
      ...(options.env !== undefined && { env: options.env }),
      ...(options.timeoutMs !== undefined && { timeoutMs: options.timeoutMs })
    });
  }
}

function renderPrompt(request: ModelRequest): string {
  const parts: string[] = [];
  if (request.instructions) parts.push(request.instructions);
  for (const message of request.messages) {
    parts.push(`${message.role}: ${message.content}`);
  }
  return parts.join("\n\n");
}

function pickText(parsed: unknown): string | undefined {
  if (!parsed || typeof parsed !== "object") return undefined;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.text === "string") return obj.text;
  if (typeof obj.output === "string") return obj.output;
  if (typeof obj.content === "string") return obj.content;
  if (typeof obj.result === "string") return obj.result;
  return undefined;
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    const lastBrace = value.lastIndexOf("{");
    if (lastBrace >= 0) {
      try {
        return JSON.parse(value.slice(lastBrace));
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

async function* streamProcess(
  options: CliProcessOptions,
  args: string[],
  stdin: string | undefined,
  signal: AbortSignal | undefined
): AsyncIterable<string> {
  const child = spawn(options.command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...(options.env ?? {}) },
    stdio: ["pipe", "pipe", "pipe"]
  });

  let timer: NodeJS.Timeout | undefined;
  if (options.timeoutMs) timer = setTimeout(() => child.kill("SIGTERM"), options.timeoutMs);
  if (signal) {
    const onAbort = () => child.kill("SIGTERM");
    signal.addEventListener("abort", onAbort, { once: true });
    child.once("close", () => signal.removeEventListener("abort", onAbort));
  }

  if (stdin !== undefined) child.stdin.write(stdin);
  child.stdin.end();

  const stderrChunks: Buffer[] = [];
  child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));

  try {
    for await (const chunk of child.stdout as unknown as AsyncIterable<Buffer>) {
      yield chunk.toString("utf8");
    }
  } finally {
    if (timer) clearTimeout(timer);
  }

  const code: number = await new Promise((resolve) => child.once("close", (c) => resolve(c ?? 0)));
  if (code !== 0) {
    const stderr = Buffer.concat(stderrChunks).toString("utf8");
    throw new Error(`${options.command} exited with code ${code}: ${stderr}`);
  }
}

function runProcess(
  options: CliProcessOptions,
  args: string[],
  stdin: string | undefined,
  signal: AbortSignal | undefined
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(options.command, args, {
      cwd: options.cwd,
      env: { ...process.env, ...(options.env ?? {}) },
      stdio: ["pipe", "pipe", "pipe"]
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let timer: NodeJS.Timeout | undefined;

    if (options.timeoutMs) {
      timer = setTimeout(() => child.kill("SIGTERM"), options.timeoutMs);
    }
    if (signal) {
      const onAbort = () => child.kill("SIGTERM");
      signal.addEventListener("abort", onAbort, { once: true });
      child.once("close", () => signal.removeEventListener("abort", onAbort));
    }

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));

    child.on("error", (error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      const stderr = Buffer.concat(stderrChunks).toString("utf8");
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`${options.command} exited with code ${code}: ${stderr || stdout}`));
      }
    });

    if (stdin !== undefined) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}
