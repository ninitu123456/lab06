import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyPatch, buildPatch, syntaxErrors } from '../src/lib/patch.js';
import { resolveInsideRoot } from '../src/lib/sandbox.js';

const BAD_CARD = [
  "export function Card({ go }: { go: () => void }) {",
  '  return (',
  '    <div className="card">',
  '      <div onClick={go}>❤</div>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

const SEARCH = '<div onClick={go}>❤</div>';
const REPLACE = '<button type="button" aria-label="Thích bài viết" onClick={go}>❤</button>';

describe('buildPatch', () => {
  it('replaces exactly one snippet and returns a unified diff', () => {
    const { updated, diff, linesAdded, linesRemoved } = buildPatch('src/Card.tsx', BAD_CARD, SEARCH, REPLACE);
    expect(updated).toContain(REPLACE);
    expect(updated).not.toContain(SEARCH);
    expect(diff).toContain('--- a/src/Card.tsx');
    expect(diff).toContain('+++ b/src/Card.tsx');
    expect(diff).toContain(`-      ${SEARCH}`);
    expect(diff).toContain(`+      ${REPLACE}`);
    expect({ linesAdded, linesRemoved }).toEqual({ linesAdded: 1, linesRemoved: 1 });
  });

  it('refuses when the snippet is missing or ambiguous', () => {
    expect(() => buildPatch('a.tsx', BAD_CARD, '<span />', 'x')).toThrow('not found');
    expect(() => buildPatch('a.tsx', `${SEARCH}\n${SEARCH}`, SEARCH, REPLACE)).toThrow('matches 2 places');
    expect(() => buildPatch('a.tsx', BAD_CARD, SEARCH, SEARCH)).toThrow('identical');
  });

  it('treats $ sequences in the replacement literally', () => {
    const { updated } = buildPatch('a.ts', "const price = 'X';\n", "'X'", "'$& $1'");
    expect(updated).toBe("const price = '$& $1';\n");
  });
});

describe('syntaxErrors', () => {
  it('accepts valid TSX and reports broken TSX', () => {
    expect(syntaxErrors('Card.tsx', BAD_CARD)).toEqual([]);
    expect(syntaxErrors('Card.tsx', BAD_CARD.replace('</div>\n    </div>', '</span>\n    </div>'))).not.toEqual([]);
  });

  it('skips non-code files', () => {
    expect(syntaxErrors('README.md', '<<< not code')).toEqual([]);
  });
});

describe('resolveInsideRoot (sandbox)', () => {
  const root = path.resolve('/repo');

  it('allows files inside the root', () => {
    expect(resolveInsideRoot('apps/web/src/App.tsx', root)).toBe(path.join(root, 'apps', 'web', 'src', 'App.tsx'));
  });

  it('blocks traversal, env files, .git and node_modules', () => {
    expect(() => resolveInsideRoot('../etc/passwd', root)).toThrow('escapes');
    expect(() => resolveInsideRoot('apps/api/.env', root)).toThrow('env');
    expect(() => resolveInsideRoot('.env.local', root)).toThrow('env');
    expect(() => resolveInsideRoot('.git/config', root)).toThrow('blocked');
    expect(() => resolveInsideRoot('node_modules/react/index.js', root)).toThrow('blocked');
  });
});

describe('applyPatch (writes to disk)', () => {
  let root: string;
  const rel = 'src/components/Card.tsx';

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'a11y-patch-'));
    await mkdir(path.join(root, 'src', 'components'), { recursive: true });
    await writeFile(path.join(root, rel), BAD_CARD);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('writes the fix and returns the diff', async () => {
    const result = await applyPatch({ file: rel, search: SEARCH, replace: REPLACE }, root);
    expect(result).toMatchObject({ file: rel, applied: true, linesAdded: 1, linesRemoved: 1 });
    expect(await readFile(path.join(root, rel), 'utf8')).toContain(REPLACE);
  });

  it('dryRun returns the diff without touching the file', async () => {
    const result = await applyPatch({ file: rel, search: SEARCH, replace: REPLACE, dryRun: true }, root);
    expect(result.applied).toBe(false);
    expect(result.diff).toContain(REPLACE);
    expect(await readFile(path.join(root, rel), 'utf8')).toBe(BAD_CARD);
  });

  it('does not write a patch that breaks TSX syntax', async () => {
    await expect(
      applyPatch({ file: rel, search: SEARCH, replace: '<button onClick={go}>❤</div>' }, root),
    ).rejects.toThrow('break the syntax');
    expect(await readFile(path.join(root, rel), 'utf8')).toBe(BAD_CARD);
  });

  it('refuses paths outside the sandbox and missing files', async () => {
    await expect(applyPatch({ file: '../x.ts', search: 'a', replace: 'b' }, root)).rejects.toThrow('escapes');
    await expect(applyPatch({ file: '.env', search: 'a', replace: 'b' }, root)).rejects.toThrow('env');
    await expect(applyPatch({ file: 'src/missing.tsx', search: 'a', replace: 'b' }, root)).rejects.toThrow();
  });
});