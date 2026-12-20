import { describe, expect, it } from 'vitest';
import { initialPulseState, pulseReducer } from './pulseReducer';

describe('pulseReducer', () => {
  it('updates the dossier filter immutably', () => {
    const next = pulseReducer(initialPulseState, { type: 'dossierFilter/status', status: 'verified' });
    expect(next.dossierFilter).toEqual({ status: 'verified', query: '' });
    expect(initialPulseState.dossierFilter.status).toBe('all');
  });

  it('returns the SAME state object for no-op actions (no extra renders)', () => {
    expect(pulseReducer(initialPulseState, { type: 'dossierFilter/status', status: 'all' })).toBe(initialPulseState);
    expect(pulseReducer(initialPulseState, { type: 'dossierFilter/query', query: '' })).toBe(initialPulseState);
  });

  it('records a signed petition only once', () => {
    const once = pulseReducer(initialPulseState, { type: 'petition/signed', petitionId: 'p1' });
    const twice = pulseReducer(once, { type: 'petition/signed', petitionId: 'p1' });
    expect(twice).toBe(once);
    expect(twice.signedPetitionIds).toEqual(['p1']);
  });

  it('gives every announcement a new id so repeated messages are re-read', () => {
    const a = pulseReducer(initialPulseState, { type: 'announce', message: 'Đã lưu' });
    const b = pulseReducer(a, { type: 'announce', message: 'Đã lưu' });
    expect(b.announcement).toEqual({ id: 2, message: 'Đã lưu' });
  });

  it('resets the filter', () => {
    const filtered = pulseReducer(initialPulseState, { type: 'dossierFilter/query', query: 'abc' });
    expect(pulseReducer(filtered, { type: 'dossierFilter/reset' }).dossierFilter).toEqual(initialPulseState.dossierFilter);
  });
});