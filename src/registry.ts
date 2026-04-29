export class Registry<T extends { name: string }> {
  private readonly items = new Map<string, T>();

  register(item: T): this {
    this.items.set(item.name, item);
    return this;
  }

  get(name: string): T | undefined {
    return this.items.get(name);
  }

  require(name: string): T {
    const item = this.get(name);
    if (!item) {
      throw new Error(`Registry item not found: ${name}`);
    }
    return item;
  }

  names(): string[] {
    return [...this.items.keys()];
  }

  values(): T[] {
    return [...this.items.values()];
  }
}

export class ToolRegistry<T extends { name: string }> extends Registry<T> {}
