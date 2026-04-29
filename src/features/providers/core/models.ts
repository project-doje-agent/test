import type { ModelAdapter } from "../../../types.js";

export interface ModelRouteMetadata {
  aliases?: string[];
  tasks?: string[];
  local?: boolean;
  fallbackOrder?: number;
}

export interface ModelResolveRequest {
  name?: string;
  alias?: string;
  task?: string;
  localOnly?: boolean;
}

export class ModelRouter {
  private readonly adapters = new Map<string, ModelAdapter>();
  private readonly metadata = new Map<string, ModelRouteMetadata>();

  register(name: string, adapter: ModelAdapter, metadata: ModelRouteMetadata = {}): this {
    this.adapters.set(name, adapter);
    this.metadata.set(name, metadata);
    return this;
  }

  model(name: string): ModelAdapter {
    const adapter = this.adapters.get(name);
    if (!adapter) {
      throw new Error(`Model adapter not found: ${name}`);
    }
    return adapter;
  }

  names(): string[] {
    return [...this.adapters.keys()];
  }

  resolveName(request: ModelResolveRequest): string {
    if (request.name && this.adapters.has(request.name)) {
      return request.name;
    }

    for (const [name, metadata] of this.metadata.entries()) {
      if (request.alias && metadata.aliases?.includes(request.alias)) {
        return name;
      }
    }

    const candidates = [...this.adapters.keys()]
      .filter((name) => {
        const metadata = this.metadata.get(name) ?? {};
        if (request.localOnly && !metadata.local) return false;
        if (request.task && metadata.tasks?.length && !metadata.tasks.includes(request.task)) return false;
        return true;
      })
      .sort((a, b) => (this.metadata.get(a)?.fallbackOrder ?? 0) - (this.metadata.get(b)?.fallbackOrder ?? 0));

    const name = candidates[0];
    if (!name) {
      throw new Error("No model route matched request");
    }
    return name;
  }

  resolve(request: ModelResolveRequest): ModelAdapter {
    return this.model(this.resolveName(request));
  }
}
