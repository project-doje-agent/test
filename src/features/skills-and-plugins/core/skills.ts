export interface Skill {
  name: string;
  description: string;
  body: string;
  metadata?: Record<string, unknown>;
}

export interface SkillManifest {
  name: string;
  description: string;
  triggers: string[];
  requiredTools: string[];
  files: string[];
  installHooks: string[];
}

export class InMemorySkillRegistry {
  private readonly skills = new Map<string, Skill>();

  register(skill: Skill): this {
    this.skills.set(skill.name, skill);
    return this;
  }

  get(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  list(): Skill[] {
    return [...this.skills.values()];
  }

  async loadMarkdown(markdown: string): Promise<Skill> {
    const lines = markdown.trim().split(/\r?\n/);
    const title = lines.find((line) => line.startsWith("# "))?.replace(/^#\s+/, "").trim();
    if (!title) {
      throw new Error("Skill markdown must start with a level-one title");
    }
    const description =
      lines.find((line) => line.trim() && !line.startsWith("#"))?.trim() ?? "";
    const manifest = parseManifest(markdown, title, description);
    const skill = { name: manifest.name, description: manifest.description, body: markdown, metadata: { manifest } };
    this.register(skill);
    return skill;
  }
}

export interface Plugin {
  name: string;
  onLoad?(): Promise<void> | void;
  onSkillInstall?(event: { skillName: string }): Promise<void> | void;
  onRun?(event: { input: string }): Promise<void> | void;
}

export class PluginRegistry {
  private readonly plugins: Plugin[] = [];

  register(plugin: Plugin): this {
    this.plugins.push(plugin);
    return this;
  }

  async loadAll(): Promise<void> {
    for (const plugin of this.plugins) {
      await plugin.onLoad?.();
    }
  }

  async installSkill(event: { skillName: string }): Promise<void> {
    for (const plugin of this.plugins) {
      await plugin.onSkillInstall?.(event);
    }
  }

  async run(event: { input: string }): Promise<void> {
    for (const plugin of this.plugins) {
      await plugin.onRun?.(event);
    }
  }
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function parseManifest(markdown: string, title: string, description: string): SkillManifest {
  const frontmatter = markdown.match(/^---\n([\s\S]*?)\n---/);
  const values = new Map<string, string>();
  if (frontmatter) {
    for (const line of frontmatter[1]?.split(/\r?\n/) ?? []) {
      const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (match) values.set(match[1] ?? "", match[2] ?? "");
    }
  }
  const name = values.get("name") ?? slug(title);
  return {
    name,
    description: values.get("description") ?? description,
    triggers: csv(values.get("triggers")),
    requiredTools: csv(values.get("requiredTools")),
    files: csv(values.get("files")),
    installHooks: csv(values.get("installHooks"))
  };
}

function csv(value: string | undefined): string[] {
  return value ? value.split(",").map((item) => item.trim()).filter(Boolean) : [];
}
