export interface SessionBinding {
  agentName: string;
  threadId: string;
}

export class SessionManager {
  private readonly bindings = new Map<string, SessionBinding>();

  bindChannel(channel: string, conversationId: string, binding: SessionBinding): this {
    this.bindings.set(this.key(channel, conversationId), binding);
    return this;
  }

  resolve(channel: string, conversationId: string): SessionBinding | undefined {
    return this.bindings.get(this.key(channel, conversationId));
  }

  private key(channel: string, conversationId: string): string {
    return `${channel}:${conversationId}`;
  }
}
