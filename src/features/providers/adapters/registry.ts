import type { ModelAdapter } from "../../../types.js";
import { AnthropicModel, type AnthropicOptions } from "./anthropic.js";
import { OpenAIModel, OpenAICodexModel, type OpenAIOptions } from "./openai.js";
import {
  ClaudeCodeCliModel,
  CliProcessModel,
  CodexCliModel,
  QwenCliModel,
  type CliProcessOptions
} from "./cli-process.js";
import {
  AnthropicCompatibleModel,
  OllamaModel,
  OpenAICompatibleModel,
  VllmModel
} from "./providers.js";

export type ModelKind =
  | "anthropic"
  | "openai"
  | "openai-codex"
  | "openai-compatible"
  | "anthropic-compatible"
  | "ollama"
  | "vllm"
  | "cli"
  | "cli:codex"
  | "cli:claude-code"
  | "cli:qwen";

export interface ResolveModelOptions {
  kind: ModelKind;
  // Discriminated by kind. Kept loose to avoid a giant union.
  options?: AnthropicOptions &
    OpenAIOptions &
    Partial<CliProcessOptions> & {
      endpoint?: string;
      model?: string;
      apiKey?: string;
    };
}

/**
 * One-shot factory: pick a model adapter by kind. Useful for the web UI / config
 * surfaces where the user picks a provider from a dropdown.
 */
export function resolveModel(spec: ResolveModelOptions): ModelAdapter {
  const opts = spec.options ?? {};
  switch (spec.kind) {
    case "anthropic":
      return new AnthropicModel(opts as AnthropicOptions);
    case "openai":
      return new OpenAIModel(opts as OpenAIOptions);
    case "openai-codex":
      return new OpenAICodexModel(opts as OpenAIOptions);
    case "openai-compatible":
      return new OpenAICompatibleModel({
        endpoint: opts.endpoint ?? "http://localhost:8000/v1/chat/completions",
        model: opts.model ?? "default",
        ...(opts.apiKey !== undefined && { apiKey: opts.apiKey })
      });
    case "anthropic-compatible":
      return new AnthropicCompatibleModel({
        endpoint: opts.endpoint ?? "http://localhost:8000/v1/messages",
        model: opts.model ?? "default",
        ...(opts.apiKey !== undefined && { apiKey: opts.apiKey })
      });
    case "ollama":
      return new OllamaModel({
        endpoint: opts.endpoint ?? "http://localhost:11434/api/generate",
        model: opts.model ?? "llama3"
      });
    case "vllm":
      return new VllmModel({
        endpoint: opts.endpoint ?? "http://localhost:8000/v1/chat/completions",
        model: opts.model ?? "default"
      });
    case "cli":
      return new CliProcessModel(opts as CliProcessOptions);
    case "cli:codex":
      return new CodexCliModel(opts);
    case "cli:claude-code":
      return new ClaudeCodeCliModel(opts);
    case "cli:qwen":
      return new QwenCliModel(opts);
    default: {
      const exhaustive: never = spec.kind;
      throw new Error(`Unknown model kind: ${exhaustive as string}`);
    }
  }
}

export const KNOWN_MODEL_KINDS: ModelKind[] = [
  "anthropic",
  "openai",
  "openai-codex",
  "openai-compatible",
  "anthropic-compatible",
  "ollama",
  "vllm",
  "cli",
  "cli:codex",
  "cli:claude-code",
  "cli:qwen"
];
