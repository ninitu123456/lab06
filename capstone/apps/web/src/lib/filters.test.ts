import { describe, expect, it } from 'vitest';
import type { Dossier } from '../types/contracts';
import { filterDossiers, normalizeText } from './filters';

const make = (id: string, title: string, status: Dossier['status']): Dossier => ({
  _id: id,
  title,
  summary: 'Dữ liệu mẫu',
  status,
  evidence: [],
  authorUid: 'uid-1',
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
});

const dossiers = [
  make('a', 'Hồ sơ trận chung kết', 'open'),
  make('b', 'Nhật ký telemetry', 'verified'),
  make('c', 'Đơn khiếu nại đã đóng', 'archived'),
];

describe('normalizeText', () => {
  it('strips Vietnamese diacritics and case', () => {
    expect(normalizeText('  Hồ Sơ ĐÃ Đóng ')).toBe('ho so da dong');
  });
});

describe('filterDossiers', () => {
  it('returns the same array when no filter is active', () => {
    expect(filterDossiers(dossiers, { status: 'all', query: '' })).toBe(dossiers);
  });

  it('filters by status', () => {
    expect(filterDossiers(dossiers, { status: 'verified', query: '' }).map((d) => d._id)).toEqual(['b']);
  });

  it('matches queries without diacritics', () => {
    expect(filterDossiers(dossiers, { status: 'all', query: 'ho so' }).map((d) => d._id)).toEqual(['a']);
    expect(filterDossiers(dossiers, { status: 'all', query: 'don khieu nai' }).map((d) => d._id)).toEqual(['c']);
  });

  it('combines status and query', () => {
    expect(filterDossiers(dossiers, { status: 'open', query: 'telemetry' })).toEqual([]);
  });
});