export interface EvalCase {
  id: string;
  input: string;
  expected: string;
  run(): Promise<string> | string;
}

export interface EvalCaseResult {
  id: string;
  input: string;
  expected: string;
  actual: string;
  passed: boolean;
  traceEvents?: string[];
  replayable?: boolean;
}

export interface EvalReport {
  total: number;
  passed: number;
  failed: number;
  cases: EvalCaseResult[];
}

export class EvalHarness {
  async run(cases: EvalCase[]): Promise<EvalReport> {
    const results: EvalCaseResult[] = [];
    for (const item of cases) {
      const actual = await item.run();
      results.push({
        id: item.id,
        input: item.input,
        expected: item.expected,
        actual,
        passed: actual === item.expected
      });
    }
    const passed = results.filter((item) => item.passed).length;
    return { total: results.length, passed, failed: results.length - passed, cases: results };
  }

  async runAgentScenarios(
    cases: Array<{ id: string; input: string; expected: string; agent: { run(input: string): Promise<{ output: string; trace: { events: Array<{ type: string }> } }> } }>
  ): Promise<EvalReport> {
    const results: EvalCaseResult[] = [];
    for (const item of cases) {
      const result = await item.agent.run(item.input);
      results.push({
        id: item.id,
        input: item.input,
        expected: item.expected,
        actual: result.output,
        passed: result.output === item.expected,
        traceEvents: result.trace.events.map((event) => event.type),
        replayable: true
      });
    }
    const passed = results.filter((item) => item.passed).length;
    return { total: results.length, passed, failed: results.length - passed, cases: results };
  }
}
