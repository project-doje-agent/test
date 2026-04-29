export type ConfigValue = string | number | boolean | ConfigObject | undefined;
export interface ConfigObject {
  [key: string]: ConfigValue;
}

export interface ConfigLoaderOptions {
  defaults?: ConfigObject;
  envPrefix?: string;
  env?: Record<string, string | undefined>;
  schema?: FeatureConfigSchema;
}

export type FeatureConfigSchema = {
  [key: string]: "string" | "number" | "boolean" | FeatureConfigSchema;
};

export class ConfigLoader {
  constructor(private readonly options: ConfigLoaderOptions = {}) {}

  load(overrides: ConfigObject = {}): ConfigObject {
    const loaded = deepMerge(deepMerge(this.options.defaults ?? {}, this.fromEnv()), overrides);
    if (this.options.schema) validateSchema(loaded, this.options.schema);
    return loaded;
  }

  private fromEnv(): ConfigObject {
    const prefix = this.options.envPrefix ?? "AGENTFLOW_";
    const env = this.options.env ?? process.env;
    const result: ConfigObject = {};
    for (const [key, value] of Object.entries(env)) {
      if (!key.startsWith(prefix) || value === undefined) continue;
      result[toCamel(key.slice(prefix.length).toLowerCase())] = parseEnvValue(value);
    }
    return result;
  }
}

export interface Migration {
  id: string;
  apply(): Promise<void> | void;
}

export class MigrationRunner {
  private readonly migrations: Migration[] = [];
  private readonly appliedIds = new Set<string>();

  add(migration: Migration): this {
    this.migrations.push(migration);
    return this;
  }

  async up(): Promise<string[]> {
    const appliedNow: string[] = [];
    for (const migration of this.migrations) {
      if (this.appliedIds.has(migration.id)) continue;
      await migration.apply();
      this.appliedIds.add(migration.id);
      appliedNow.push(migration.id);
    }
    return appliedNow;
  }

  applied(): string[] {
    return [...this.appliedIds];
  }
}

function deepMerge(base: ConfigObject, next: ConfigObject): ConfigObject {
  const result: ConfigObject = { ...base };
  for (const [key, value] of Object.entries(next)) {
    const existing = result[key];
    result[key] = isObject(existing) && isObject(value) ? deepMerge(existing, value) : value;
  }
  return result;
}

function isObject(value: ConfigValue): value is ConfigObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}

function parseEnvValue(value: string): string | boolean | number {
  if (value === "true") return true;
  if (value === "false") return false;
  const numeric = Number(value);
  return Number.isNaN(numeric) ? value : numeric;
}

function validateSchema(config: ConfigObject, schema: FeatureConfigSchema, path = ""): void {
  for (const [key, expected] of Object.entries(schema)) {
    const value = config[key];
    const fullPath = path ? `${path}.${key}` : key;
    if (typeof expected === "string") {
      if (value !== undefined && typeof value !== expected) {
        throw new Error(`Invalid config at ${fullPath}: expected ${expected}`);
      }
      continue;
    }
    if (value !== undefined && !isObject(value)) {
      throw new Error(`Invalid config at ${fullPath}: expected object`);
    }
    validateSchema((value as ConfigObject | undefined) ?? {}, expected, fullPath);
  }
}
