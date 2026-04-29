import { exec } from "node:child_process";
import { promisify } from "node:util";
import type { SandboxAdapter, SandboxExecRequest, SandboxExecResult } from "../../../types.js";

const execAsync = promisify(exec);

export interface LocalSandboxConfig {
  allowCommands?: RegExp[];
  denyCommands?: RegExp[];
  cwd?: string;
  envAllowlist?: string[];
  timeoutMs?: number;
  outputLimit?: number;
  network?: "inherit" | "disabled";
}

export class LocalSandbox implements SandboxAdapter {
  constructor(private readonly config: LocalSandboxConfig = {}) {}

  async exec(request: string | SandboxExecRequest): Promise<SandboxExecResult> {
    const command = typeof request === "string" ? request : request.command;
    if (this.config.denyCommands?.some((pattern) => pattern.test(command))) {
      throw new Error(`Sandbox command blocked by deny policy: ${command}`);
    }
    if (
      this.config.allowCommands?.length &&
      !this.config.allowCommands.some((pattern) => pattern.test(command))
    ) {
      throw new Error(`Sandbox command blocked by allow policy: ${command}`);
    }

    const cwd = typeof request === "string" ? this.config.cwd : request.cwd ?? this.config.cwd;
    const timeout = typeof request === "string" ? this.config.timeoutMs : request.timeoutMs ?? this.config.timeoutMs;
    const env = filterEnv(typeof request === "string" ? undefined : request.env, this.config.envAllowlist);

    try {
      const { stdout, stderr } = await execAsync(command, { cwd, timeout, env });
      return { exitCode: 0, stdout: limit(stdout, this.config.outputLimit), stderr: limit(stderr, this.config.outputLimit) };
    } catch (error) {
      const failure = error as { code?: number; stdout?: string; stderr?: string };
      return {
        exitCode: failure.code ?? 1,
        stdout: failure.stdout ?? "",
        stderr: failure.stderr ?? ""
      };
    }
  }
}

export class DryRunSandbox implements SandboxAdapter {
  async exec(request: string | SandboxExecRequest): Promise<SandboxExecResult> {
    return {
      exitCode: 0,
      stdout: "",
      stderr: "",
      skipped: true
    };
  }
}

export interface DockerSandboxConfig extends LocalSandboxConfig {
  image: string;
  dryRun?: boolean;
  mounts?: Array<{ source: string; target: string; readonly?: boolean }>;
}

export class DockerSandbox implements SandboxAdapter {
  constructor(private readonly config: DockerSandboxConfig) {}

  async exec(request: string | SandboxExecRequest): Promise<SandboxExecResult> {
    if (this.config.dryRun) {
      return new DryRunSandbox().exec(request);
    }
    const command = typeof request === "string" ? request : request.command;
    const mounts = (this.config.mounts ?? [])
      .map((mount) => `-v ${JSON.stringify(`${mount.source}:${mount.target}${mount.readonly ? ":ro" : ""}`)}`)
      .join(" ");
    return new LocalSandbox(this.config).exec(`docker run --rm ${mounts} ${this.config.image} sh -lc ${JSON.stringify(command)}`);
  }
}

function filterEnv(env: Record<string, string> | undefined, allowlist: string[] | undefined): NodeJS.ProcessEnv | undefined {
  if (!env) return undefined;
  if (!allowlist?.length) return env;
  return Object.fromEntries(Object.entries(env).filter(([key]) => allowlist.includes(key)));
}

function limit(value: string, outputLimit: number | undefined): string {
  return outputLimit === undefined ? value : value.slice(0, outputLimit);
}
