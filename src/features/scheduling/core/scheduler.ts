export interface ScheduledJob {
  id: string;
  schedule: { everyMs: number };
  task: () => Promise<void> | void;
}

interface JobState {
  job: ScheduledJob;
  lastRunAt?: number;
}

export class Scheduler {
  private readonly jobs = new Map<string, JobState>();

  add(job: ScheduledJob): this {
    this.jobs.set(job.id, { job });
    return this;
  }

  async runDue(now = new Date()): Promise<string[]> {
    const ran: string[] = [];
    const current = now.getTime();

    for (const state of this.jobs.values()) {
      if (state.lastRunAt === undefined || current - state.lastRunAt >= state.job.schedule.everyMs) {
        await state.job.task();
        state.lastRunAt = current;
        ran.push(state.job.id);
      }
    }

    return ran;
  }
}
