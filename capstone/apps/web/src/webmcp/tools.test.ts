import { describe, expect, it, vi } from 'vitest';
import type { Dossier, Petition } from '../types/contracts';
import { createPulseTools, type PulseTool, type ToolDeps } from './tools';

const dossier = (id: string, title: string, status: Dossier['status']): Dossier => ({
  _id: id,
  title,
  summary: 'Dữ liệu mẫu',
  status,
  evidence: [{ id: 'e1', label: 'Ảnh' }],
  authorUid: 'uid-1',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
});

const DOSSIERS = [
  dossier('a'.repeat(24), 'Hồ sơ trận chung kết', 'open'),
  dossier('b'.repeat(24), 'Nhật ký telemetry', 'verified'),
];
const PETITION: Petition = {
  _id: 'c'.repeat(24),
  title: 'Công khai bằng chứng',
  description: '',
  signatureCount: 10,
  goal: 100,
};

function makeDeps(overrides: Partial<ToolDeps> = {}): ToolDeps {
  return {
    fetchDossiers: async () => DOSSIERS,
    fetchPetitions: async () => [PETITION],
    signPetition: vi.fn(async () => ({ ...PETITION, signatureCount: 11 })),
    isSignedIn: () => true,
    userLabel: () => 'tu@example.com',
    navigate: vi.fn(),
    confirm: vi.fn(async () => true),
    ...overrides,
  };
}

function getTool(tools: PulseTool[], name: string): PulseTool {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`missing tool ${name}`);
  return tool;
}

describe('tool registry', () => {
  it('exposes 5 tools with JSON Schema inputs; the only write tool is marked consequential', () => {
    const tools = createPulseTools(makeDeps());
    expect(tools.map((tool) => tool.name)).toEqual([
      'list_dossiers',
      'list_petitions',
      'get_man_dan_crisis',
      'navigate_to',
      'sign_petition',
    ]);
    for (const tool of tools) expect(tool.inputSchema).toMatchObject({ type: 'object' });
    expect(getTool(tools, 'sign_petition').annotations).toEqual({ consequentialHint: true });
    expect(getTool(tools, 'list_dossiers').annotations).toMatchObject({ readOnlyHint: true, untrustedContentHint: true });
  });
});

describe('read tools', () => {
  it('list_dossiers applies defaults, filters (accent-insensitive) and limits', async () => {
    const tool = getTool(createPulseTools(makeDeps()), 'list_dossiers');
    expect(await tool.execute({})).toMatchObject({ ok: true, data: { total: 2 } });
    expect(await tool.execute({ query: 'chung ket' })).toMatchObject({
      ok: true,
      data: { total: 1, dossiers: [{ title: 'Hồ sơ trận chung kết', url: `/dossier/${'a'.repeat(24)}` }] },
    });
    expect(await tool.execute({ status: 'verified', limit: 1 })).toMatchObject({ ok: true, data: { total: 1 } });
  });

  it('returns a recoverable error instead of throwing on invalid input', async () => {
    const tool = getTool(createPulseTools(makeDeps()), 'list_dossiers');
    const result = await tool.execute({ status: 'deleted', limit: 999 });
    expect(result.ok).toBe(false);
  });

  it('get_man_dan_crisis reports the real tracker data', async () => {
    const tool = getTool(createPulseTools(makeDeps()), 'get_man_dan_crisis');
    expect(await tool.execute({})).toMatchObject({
      ok: true,
      data: { club: 'Man Dan FC', currentLosingStreak: 5, isSecondFromBottom: true },
    });
  });

  it('navigate_to only accepts known pages', async () => {
    const deps = makeDeps();
    const tool = getTool(createPulseTools(deps), 'navigate_to');
    expect(await tool.execute({ page: 'tracker' })).toEqual({ ok: true, data: { navigatedTo: '/tracker' } });
    expect(deps.navigate).toHaveBeenCalledWith('/tracker');
    expect((await tool.execute({ page: 'https://evil.example.com' })).ok).toBe(false);
  });
});

describe('sign_petition (write tool behind consent)', () => {
  const input = { petitionId: PETITION._id };

  it('refuses when the user is not signed in, without asking for consent', async () => {
    const deps = makeDeps({ isSignedIn: () => false });
    const result = await getTool(createPulseTools(deps), 'sign_petition').execute(input);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('NOT_SIGNED_IN') });
    expect(deps.confirm).not.toHaveBeenCalled();
  });

  it('does NOT sign when the user declines', async () => {
    const deps = makeDeps({ confirm: vi.fn(async () => false) });
    const result = await getTool(createPulseTools(deps), 'sign_petition').execute(input);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('USER_DECLINED') });
    expect(deps.signPetition).not.toHaveBeenCalled();
  });

  it('signs only after consent, showing the petition title in the dialog', async () => {
    const deps = makeDeps();
    const result = await getTool(createPulseTools(deps), 'sign_petition').execute(input);
    expect(deps.confirm).toHaveBeenCalledWith(
      expect.objectContaining({ details: expect.arrayContaining(['Petition: Công khai bằng chứng']) }),
      undefined,
    );
    expect(deps.signPetition).toHaveBeenCalledWith(PETITION._id);
    expect(result).toEqual({ ok: true, data: { signed: true, petitionId: PETITION._id, signatureCount: 11 } });
  });

  it('rejects unknown or malformed ids before asking', async () => {
    const deps = makeDeps();
    const tool = getTool(createPulseTools(deps), 'sign_petition');
    expect((await tool.execute({ petitionId: 'f'.repeat(24) })).ok).toBe(false);
    expect((await tool.execute({ petitionId: 'nope' })).ok).toBe(false);
    expect(deps.confirm).not.toHaveBeenCalled();
  });
});