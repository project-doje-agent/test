import type { ChannelMessage, DeliveryMessage } from "../../../channel.js";
import type { TransportAdapter } from "../../../types.js";
import type { Agent } from "../../../agent.js";

export class LocalTransport implements TransportAdapter {
  readonly name = "local";

  constructor(private readonly agents: Agent[]) {}

  async run(agentName: string, input: string): Promise<string> {
    const agent = this.agents.find((candidate) => candidate.name === agentName);
    if (!agent) {
      throw new Error(`Agent not found: ${agentName}`);
    }
    return (await agent.run(input)).output;
  }
}

export class WebhookTransport implements TransportAdapter {
  readonly name = "webhook";

  normalize(kind: "slack" | "discord" | "telegram" | "email" | "generic", payload: any): ChannelMessage {
    if (kind === "slack") {
      return {
        channel: "slack",
        conversationId: String(payload.event?.channel ?? payload.channel ?? ""),
        userId: payload.event?.user ? String(payload.event.user) : undefined,
        text: String(payload.event?.text ?? payload.text ?? "")
      };
    }
    if (kind === "telegram") {
      return {
        channel: "telegram",
        conversationId: String(payload.message?.chat?.id ?? ""),
        userId: payload.message?.from?.id === undefined ? undefined : String(payload.message.from.id),
        text: String(payload.message?.text ?? "")
      };
    }
    if (kind === "discord") {
      return {
        channel: "discord",
        conversationId: String(payload.channel_id ?? ""),
        userId: payload.author?.id === undefined ? undefined : String(payload.author.id),
        text: String(payload.content ?? "")
      };
    }
    if (kind === "email") {
      return {
        channel: "email",
        conversationId: String(payload.from ?? payload.messageId ?? ""),
        userId: payload.from === undefined ? undefined : String(payload.from),
        text: String(payload.text ?? payload.subject ?? "")
      };
    }
    return {
      channel: String(payload.channel ?? "generic"),
      conversationId: String(payload.conversationId ?? payload.id ?? ""),
      userId: payload.userId === undefined ? undefined : String(payload.userId),
      text: String(payload.text ?? "")
    };
  }

  delivery(message: DeliveryMessage): unknown {
    return message;
  }
}
