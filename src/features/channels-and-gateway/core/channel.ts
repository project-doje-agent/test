import type { Agent } from "../../../agent.js";
import type { SessionManager } from "../../../session.js";

export interface ChannelMessage {
  channel: string;
  conversationId: string;
  text: string;
  userId?: string | undefined;
  attachments?: unknown[] | undefined;
}

export interface DeliveryMessage {
  channel: string;
  conversationId: string;
  text: string;
  metadata?: Record<string, unknown> | undefined;
}

export interface ChannelAdapter {
  name: string;
  pull(): Promise<ChannelMessage | undefined>;
  send(message: DeliveryMessage): Promise<void>;
}

export class InMemoryChannel implements ChannelAdapter {
  readonly sent: DeliveryMessage[] = [];
  private readonly inbound: ChannelMessage[] = [];

  constructor(readonly name: string) {}

  async receive(message: ChannelMessage): Promise<void> {
    this.inbound.push(message);
  }

  async pull(): Promise<ChannelMessage | undefined> {
    return this.inbound.shift();
  }

  async send(message: DeliveryMessage): Promise<void> {
    this.sent.push(message);
  }
}

export interface ChannelRouterConfig {
  channels: ChannelAdapter[];
  agents: Agent[];
  sessions: SessionManager;
}

export class ChannelRouter {
  private readonly agents = new Map<string, Agent>();

  constructor(private readonly config: ChannelRouterConfig) {
    for (const agent of config.agents) {
      this.agents.set(agent.name, agent);
    }
  }

  async drain(): Promise<void> {
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const channel of this.config.channels) {
        const message = await channel.pull();
        if (!message) {
          continue;
        }
        progressed = true;
        await this.route(channel, message);
      }
    }
  }

  private async route(channel: ChannelAdapter, message: ChannelMessage): Promise<void> {
    const binding = this.config.sessions.resolve(message.channel, message.conversationId);
    if (!binding) {
      throw new Error(`No session binding for ${message.channel}:${message.conversationId}`);
    }

    const agent = this.agents.get(binding.agentName);
    if (!agent) {
      throw new Error(`Agent not found for channel route: ${binding.agentName}`);
    }

    const result = await agent.run(message.text, { threadId: binding.threadId });
    await channel.send({
      channel: message.channel,
      conversationId: message.conversationId,
      text: result.output
    });
  }
}
