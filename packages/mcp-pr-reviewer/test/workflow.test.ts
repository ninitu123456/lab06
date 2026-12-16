import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod/v4';

const StepSchema = z.object({
  name: z.string().optional(),
  uses: z.string().optional(),
  run: z.string().optional(),
  with: z.record(z.string(), z.unknown()).optional(),
  env: z.record(z.string(), z.unknown()).optional(),
});
const JobSchema = z.object({
  if: z.string().optional(),
  permissions: z.record(z.string(), z.string()),
  env: z.record(z.string(), z.unknown()).optional(),
  steps: z.array(StepSchema),
});
const WorkflowSchema = z.object({
  on: z.record(z.string(), z.unknown()),
  permissions: z.record(z.string(), z.string()),
  jobs: z.object({ preview: JobSchema, review: JobSchema, comment: JobSchema }).strict(),
});

const source = readFileSync(new URL('../../../.github/workflows/pr-review.yml', import.meta.url), 'utf8');
const workflow = WorkflowSchema.parse(parse(source));
const { preview, review, comment } = workflow.jobs;
const checkoutRefs = (job: z.infer<typeof JobSchema>) =>
  job.steps.filter((step) => step.uses?.startsWith('actions/checkout@')).map((step) => step.with?.ref);

describe('pr-review.yml guardrails', () => {
  it('runs on pull_request only, so forks get no secrets', () => {
    expect(Object.keys(workflow.on)).toEqual(['pull_request']);
  });

  it('gives each job the least privilege, and never write access to the code', () => {
    expect(workflow.permissions).toEqual({});
    expect(preview.permissions).toEqual({ contents: 'read' });
    expect(review.permissions).toEqual({ contents: 'read', 'pull-requests': 'read' });
    expect(comment.permissions).toEqual({ contents: 'read', 'pull-requests': 'write' });
  });

  it('runs pull request code only in the job that holds no secret and no token', () => {
    expect(JSON.stringify(preview)).not.toMatch(/secrets\.|github\.token/);
    const baseOnly = ['${{ github.event.pull_request.base.sha }}'];
    expect(checkoutRefs(review)).toEqual(baseOnly);
    expect(checkoutRefs(comment)).toEqual(baseOnly);
  });

  it('does not leave the token behind in the checkout', () => {
    for (const job of [preview, review, comment]) {
      for (const step of job.steps.filter((item) => item.uses?.startsWith('actions/checkout@'))) {
        expect(step.with?.['persist-credentials']).toBe(false);
      }
    }
  });

  it('hands the Gemini key to the review step alone', () => {
    const holders = [preview, review, comment]
      .flatMap((job) => job.steps)
      .filter((step) => JSON.stringify(step).includes('secrets.'));
    expect(holders.map((step) => step.run)).toEqual(['npm run review']);
    expect(source.match(/secrets\.\w+/g)).toEqual(['secrets.GEMINI_API_KEY']);
  });

  it('skips the comment for forks', () => {
    expect(comment.if).toContain('github.event.pull_request.head.repo.full_name == github.repository');
  });

  it('never pastes pull request text into a shell script', () => {
    const scripts = [preview, review, comment].flatMap((job) => job.steps.map((step) => step.run ?? ''));
    expect(scripts.filter((script) => script.includes('${{'))).toEqual([]);
  });
});
