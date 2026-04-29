import type { ModelAdapter, ModelRequest, ModelResponse } from "../../../types.js";

export interface OpenAIOptions {
  apiKey?: string;
  model?: string;
  endpoint?: string;
  organization?: string;
  headers?: Record<string, string>;
}

export class OpenAIModel implements ModelAdapter {
  readonly name: string;
  private readonly endpoint: string;
  private readonly model: string;
  private readonly apiKey: string | undefined;
  private readonly organization: string | undefined;
  private readonly extraHeaders: Record<string, string>;

  constructor(options: OpenAIOptions = {}) {
    this.model = options.model ?? "gpt-4o-mini";
    this.endpoint = options.endpoint ?? "https://api.openai.com/v1/chat/completions";
    this.apiKey = options.apiKey ?? process.env.OPENAI_API_KEY;
    this.organization = options.organization ?? process.env.OPENAI_ORG;
    this.extraHeaders = options.headers ?? {};
    this.name = `openai:${this.model}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const messages = request.instructions
      ? [{ role: "system", content: request.instructions }, ...request.messages]
      : request.messages;

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        ...(this.organization ? { "openai-organization": this.organization } : {}),
        ...this.extraHeaders
      },
      body: JSON.stringify({
        model: this.model,
        messages: messages.map((message) => ({ role: message.role, content: message.content }))
      }),
      ...(request.signal ? { signal: request.signal } : {})
    });

    if (!response.ok) {
      throw new Error(`OpenAI request failed: ${response.status} ${await response.text()}`);
    }

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return { content: body.choices?.[0]?.message?.content ?? "", raw: body };
  }

  async *stream(request: ModelRequest): AsyncIterable<string> {
    const messages = request.instructions
      ? [{ role: "system", content: request.instructions }, ...request.messages]
      : request.messages;

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        ...(this.organization ? { "openai-organization": this.organization } : {}),
        ...this.extraHeaders
      },
      body: JSON.stringify({
        model: this.model,
        stream: true,
        messages: messages.map((m) => ({ role: m.role, content: m.content }))
      }),
      ...(request.signal ? { signal: request.signal } : {})
    });

    if (!response.ok || !response.body) {
      throw new Error(`OpenAI stream failed: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const raw of frames) {
        for (const line of raw.split("\n")) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) yield delta;
          } catch {
            /* skip */
          }
        }
      }
    }
  }
}


export class OpenAICodexModel extends OpenAIModel {
  constructor(options: OpenAIOptions = {}) {
    super({ model: options.model ?? "gpt-5-codex", ...options });
  }
}
