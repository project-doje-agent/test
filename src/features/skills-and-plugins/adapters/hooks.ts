export interface PreToolUseEvent {
  toolName: string;
  input: unknown;
}

export interface PostToolUseEvent {
  toolName: string;
  output: unknown;
}

export interface HookEvents {
  onLoad: { pluginName: string };
  preModel: { agentName: string; input: unknown };
  postModel: { agentName: string; output: unknown };
  preToolUse: PreToolUseEvent;
  postToolUse: PostToolUseEvent;
  onRunComplete: { agentName: string; output: string };
  onRunFailed: { agentName: string; error: string };
}

type HookName = keyof HookEvents;
type HookHandler<K extends HookName> = (event: HookEvents[K]) => Promise<void> | void;

export class HookBus {
  private readonly handlers: { [K in HookName]: Array<HookHandler<K>> } = {
    onLoad: [],
    preModel: [],
    postModel: [],
    preToolUse: [],
    postToolUse: [],
    onRunComplete: [],
    onRunFailed: []
  };

  on<K extends HookName>(name: K, handler: HookHandler<K>): this {
    this.handlers[name].push(handler);
    return this;
  }

  async runPreToolUse(event: PreToolUseEvent): Promise<void> {
    await this.run("preToolUse", event);
  }

  async runPostToolUse(event: PostToolUseEvent): Promise<void> {
    await this.run("postToolUse", event);
  }

  async emit<K extends HookName>(name: K, event: HookEvents[K]): Promise<void> {
    await this.run(name, event);
  }

  private async run<K extends HookName>(name: K, event: HookEvents[K]): Promise<void> {
    for (const handler of this.handlers[name]) {
      await handler(event);
    }
  }
}
