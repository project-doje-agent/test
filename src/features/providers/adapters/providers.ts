import type { Message, ModelAdapter, ModelRequest, ModelResponse } from "../../../types.js";

interface HttpModelOptions {
  endpoint: string;
  model: string;
  apiKey?: string;
  headers?: Record<string, string>;
}

export class OpenAICompatibleModel implements ModelAdapter {
  readonly name: string;

  constructor(private readonly options: HttpModelOptions) {
    this.name = `openai-compatible:${options.model}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const body = await postJson(this.options, {
      model: this.options.model,
      messages: toOpenAIMessages(request.messages, request.instructions)
    });
    return { content: body.choices?.[0]?.message?.content ?? "", raw: body };
  }
}

export class AnthropicCompatibleModel implements ModelAdapter {
  readonly name: string;

  constructor(private readonly options: HttpModelOptions) {
    this.name = `anthropic-compatible:${options.model}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const body = await postJson(this.options, {
      model: this.options.model,
      system: request.instructions,
      messages: request.messages.filter((message) => message.role !== "system")
    });
    const text =
      Array.isArray(body.content)
        ? body.content.map((part: { text?: string }) => part.text ?? "").join("")
        : body.content;
    return { content: text ?? "", raw: body };
  }
}

export class OllamaModel implements ModelAdapter {
  readonly name: string;

  constructor(private readonly options: HttpModelOptions) {
    this.name = `ollama:${options.model}`;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const body = await postJson(this.options, {
      model: this.options.model,
      prompt: request.messages.map((message) => `${message.role}: ${message.content}`).join("\n"),
      stream: false
    });
    return { content: body.response ?? body.message?.content ?? "", raw: body };
  }
}

export class VllmModel extends OpenAICompatibleModel {
  constructor(options: HttpModelOptions) {
    super(options);
  }
}

async function postJson(options: HttpModelOptions, payload: unknown): Promise<any> {
  const response = await fetch(options.endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
      ...(options.headers ?? {})
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`Model endpoint failed with ${response.status}`);
  }
  return response.json();
}

function toOpenAIMessages(messages: Message[], instructions: string | undefined): Message[] {
  return instructions ? [{ role: "system", content: instructions }, ...messages] : messages;
}
