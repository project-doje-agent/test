import type { Message, ModelAdapter, ModelRequest, ModelResponse } from "../../../types.js";

export interface AnthropicOptions {
  apiKey?: string;
  model?: string;
  endpoint?: string;
  version?: string;
  maxTokens?: number;
  headers?: Record<string, string>;
}

export class AnthropicModel implements ModelAdapter {
  readonly name: string;
  private readonly endpoint: string;
  private readonly version: string;
  private readonly maxTokens: number;
  private readonly model: string;
  private readonly apiKey: string | undefined;
  private readonly extraHeaders: Record<string, string>;

  constructor(options: AnthropicOptions = {}) {
    this.model = options.model ?? "claude-opus-4-7";
    this.endpoint = options.endpoint ?? "https://api.anthropic.com/v1/messages";
    this.version = options.version ?? "2023-06-01";
    this.maxTokens = options.maxTokens ?? 4096;
    this.apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;
    this.extraHeaders = options.headers ?? {};
    this.name = `anthropic:${this.model}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const messages = request.messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role, content: message.content }));

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": this.version,
        ...(this.apiKey ? { "x-api-key": this.apiKey } : {}),
        ...this.extraHeaders
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        system: request.instructions,
        messages
      }),
      ...(request.signal ? { signal: request.signal } : {})
    });

    if (!response.ok) {
      throw new Error(`Anthropic request failed: ${response.status} ${await response.text()}`);
    }

    const body = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = (body.content ?? [])
      .map((part) => (part.type === "text" ? part.text ?? "" : ""))
      .join("");

    return { content: text, raw: body };
  }

  async *stream(request: ModelRequest): AsyncIterable<string> {
    const messages = request.messages
      .filter((message) => message.role !== "system")
      .map((message) => ({ role: message.role, content: message.content }));

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "anthropic-version": this.version,
        accept: "text/event-stream",
        ...(this.apiKey ? { "x-api-key": this.apiKey } : {}),
        ...this.extraHeaders
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.maxTokens,
        system: request.instructions,
        messages,
        stream: true
      }),
      ...(request.signal ? { signal: request.signal } : {})
    });

    if (!response.ok || !response.body) {
      throw new Error(`Anthropic stream failed: ${response.status}`);
    }

    for await (const frame of iterateSseFrames(response.body)) {
      const data = frame.data;
      if (!data || data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data) as {
          type?: string;
          delta?: { text?: string; type?: string };
        };
        if (parsed.type === "content_block_delta" && parsed.delta?.type === "text_delta") {
          if (parsed.delta.text) yield parsed.delta.text;
        }
      } catch {
        /* swallow malformed frames */
      }
    }
  }
}

async function* iterateSseFrames(
  body: ReadableStream<Uint8Array>
): AsyncIterable<{ event: string; data: string }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const raw of frames) {
      let event = "message";
      let data = "";
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      yield { event, data };
    }
  }
}

export function toAnthropicMessages(messages: Message[]): Array<{ role: string; content: string }> {
  return messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role, content: message.content }));
}
