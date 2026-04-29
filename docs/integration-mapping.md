# AgentFlow ↔ sibling project integration map

This file tracks where AI provider integrations live in the sibling folders
under `/Users/spear/project/agent/` and how they map onto AgentFlow's
`ModelAdapter` interface.

The goal is **provider-neutral**: every external runtime sits behind the same
`ModelAdapter`, so the runtime, transports, and UI never need to know which
backend is in use.

## Adapter mapping

| Source folder        | What it provides                              | AgentFlow adapter                            | Notes |
|----------------------|-----------------------------------------------|----------------------------------------------|-------|
| (Anthropic API)      | `claude-*` models over HTTPS                  | `AnthropicModel`                             | `features/providers/adapters/anthropic.ts` |
| (OpenAI API)         | `gpt-*`, `o*` models over HTTPS               | `OpenAIModel`                                | `features/providers/adapters/openai.ts`    |
| OpenAI Codex CLI     | `codex exec --json` subprocess                | `CodexCliModel` (`CliProcessModel`)          | stdin prompt, parses JSON stdout |
| `claude-code` (Rust) | `claude -p` subprocess, OAuth/codex bridge    | `ClaudeCodeCliModel`                         | uses `--output-format json`, picks `result` |
| `claude-code-go`     | Go SDK examples                               | `OpenAIModel` or `AnthropicModel`            | Go side talks to Anthropic; we just need the model |
| `claude-code-rust`   | Rust agent SDK + bridge.ts                    | `AnthropicModel`                             | bridge already speaks Anthropic |
| `claurst`            | Rust core w/ `codex_oauth`, provider_id       | `CodexCliModel` + `AnthropicModel`           | OAuth handled outside |
| `claw-code-parity`   | mock anthropic service                        | `AnthropicCompatibleModel`                   | point endpoint at the mock |
| `OpenHarness`        | gateway/models.py                             | `OpenAICompatibleModel`                      | OH gateway is OpenAI-shaped |
| `QwenPaw`            | qwen CLI + console                            | `QwenCliModel`                               | `qwen -p "<prompt>"` |
| `hermes-agent`       | python agent runtime                          | `OpenAICompatibleModel` (HTTP shim)          | wrap as HTTP if needed |
| `hermesclaw`         | proxy / recovery layer                        | `CustomHttpModelAdapter`                     | point through proxy |
| `nanoclaw`           | container agent-runner                        | `CliProcessModel`                            | spawn the runner |
| `openclaw`           | UI + chat-model-ref                           | `AnthropicModel`                             | model selection only |
| `clawsec`            | advisory feed (not a model)                   | n/a                                          | future ToolAdapter |
| Ollama (local)       | local models                                  | `OllamaModel`                                | already shipped |
| vLLM                 | local serving                                 | `VllmModel`                                  | already shipped |

## Resolving by name

`features/providers/adapters/registry.ts` exposes `resolveModel({ kind, options })`.
The web UI (`/api/agents`) and config layer pick a `ModelKind` from a known set:

```
anthropic, openai, openai-codex,
openai-compatible, anthropic-compatible,
ollama, vllm,
cli, cli:codex, cli:claude-code, cli:qwen
```

## CLI subprocess contract

`CliProcessModel` runs a binary, feeds the prompt via stdin (or argv), and
either returns trimmed stdout or parses JSON stdout and extracts a text field.
It honors `AbortSignal` and `timeoutMs`, and merges `process.env` with the
caller-supplied `env` so OAuth/API tokens already on the host are picked up.

This is how AgentFlow stays independent: adopting a new local agent CLI means
one factory call, not a new provider package.

## Web UI ↔ runtime

- Static UI served at `/` and `/ui/*` from `agent/web/`.
- `GET /api/agents` returns the registered agent roster.
- `POST /agents/:name/events` streams `text/event-stream` frames; the React app
  parses `event:`/`data:` blocks and feeds them to the trace panel.
- `WS /agents/:name/ws` is the lower-latency channel for live tool events.

See `docs/architecture.svg` for the layered view.
