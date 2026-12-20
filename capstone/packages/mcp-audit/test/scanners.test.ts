import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanApiGuards } from '../src/scanners/apiGuards.js';
import { scanForbiddenPatterns } from '../src/scanners/forbiddenPatterns.js';
import { scanWebMcpConsent } from '../src/scanners/webmcpConsent.js';
import { PLANTED } from './helpers.js';

const CAPSTONE_APPS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../apps');

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'pulse-audit-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('scanForbiddenPatterns', () => {
  it('detects planted forbidden code and dependencies', async () => {
    await writeFile(path.join(dir, 'main.tsx'), `${PLANTED.reactDomRender}\nconst x = data as any;\n`);
    await writeFile(path.join(dir, 'api.ts'), `export const BASE = '${PLANTED.herokuUrl}';\n`);
    await writeFile(
      path.join(dir, 'package.json'),
      JSON.stringify({ dependencies: { [PLANTED.gridfsDependency]: '^1.1.1', express: '^5.0.0' } }, null, 2),
    );
    const rules = (await scanForbiddenPatterns(dir)).map((f) => f.rule).sort();
    expect(rules).toEqual(['explicit-any', 'forbidden-dependency', 'heroku-url', 'react-dom-render']);
  });

  it('ignores test files (they contain planted defects on purpose)', async () => {
    await writeFile(path.join(dir, 'x.test.ts'), `${PLANTED.reactDomRender}\n`);
    expect(await scanForbiddenPatterns(dir)).toEqual([]);
  });

  it('the real capstone/apps is clean', async () => {
    expect(await scanForbiddenPatterns(CAPSTONE_APPS)).toEqual([]);
  });
});

describe('scanApiGuards', () => {
  it('flags write routes without authGuard and raw req.body', async () => {
    await writeFile(
      path.join(dir, 'posts.ts'),
      [
        "router.get('/', async (_req, res) => res.json([]));",
        "router.delete('/:id', async (req, res) => {",
        '  await repo.remove(req.params.id);',
        '});',
        "router.post('/', authGuard, async (req, res) => {",
        '  await repo.create(req.body);',
        '});',
        "router.patch('/:id', authGuard, async (req, res) => {",
        '  const patch = PatchSchema.parse(req.body);',
        '});',
        'return router;',
      ].join('\n'),
    );
    const { routeCount, findings } = await scanApiGuards(dir);
    expect(routeCount).toBe(3);
    expect(findings.map((f) => `${f.method} ${f.problem} @${f.line}`)).toEqual([
      'DELETE missing-auth-guard @2',
      'POST unvalidated-body @6',
    ]);
  });

  it('the real capstone API routes are all guarded and validated', async () => {
    const report = await scanApiGuards(path.join(CAPSTONE_APPS, 'api', 'src', 'routes'));
    expect(report.routeCount).toBeGreaterThanOrEqual(7);
    expect(report.findings).toEqual([]);
  });
});

describe('scanWebMcpConsent', () => {
  it('flags a write tool that skips consent or asks AFTER writing', async () => {
    const file = path.join(dir, 'tools.ts');
    await writeFile(
      file,
      [
        "defineTool({ name: 'delete_dossier', annotations: {}, async run() { await deps.deleteDossier(id); } }),",
        "defineTool({ name: 'sign_late', annotations: { consequentialHint: true }, async run() {",
        '  await deps.signPetition(id); await deps.confirm(prompt); } }),',
        "defineTool({ name: 'list_x', annotations: { readOnlyHint: true }, async run() { return deps.fetchX(); } }),",
      ].join('\n'),
    );
    const { tools, findings } = await scanWebMcpConsent(file);
    expect(tools.map((t) => [t.name, t.mutating])).toEqual([
      ['delete_dossier', true],
      ['sign_late', true],
      ['list_x', false],
    ]);
    expect(findings).toEqual([
      { tool: 'delete_dossier', problem: 'missing-consequential-hint' },
      { tool: 'delete_dossier', problem: 'write-without-consent' },
      { tool: 'sign_late', problem: 'write-without-consent' },
    ]);
  });

  it('the real WebMCP tools pass: sign_petition asks before signing', async () => {
    await mkdir(dir, { recursive: true });
    const report = await scanWebMcpConsent(path.join(CAPSTONE_APPS, 'web', 'src', 'webmcp', 'tools.ts'));
    expect(report.findings).toEqual([]);
    expect(report.tools.find((t) => t.name === 'sign_petition')).toMatchObject({
      mutating: true,
      consequential: true,
      consentBeforeWrite: true,
    });
  });
});