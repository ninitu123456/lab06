import { describe, expect, it } from 'vitest';
import {
  createFormState,
  dossierFormReducer,
  EMPTY_VALUES,
  isDirty,
  validateDossier,
  type FormState,
} from './dossierFormMachine';

const evidence = { id: 's3t-pulse/images/a', label: 'Ảnh A', mediaUrl: 'https://res.cloudinary.com/c/image/upload/a.jpg' };

const filled = (): FormState =>
  dossierFormReducer(createFormState(EMPTY_VALUES), { type: 'field', field: 'title', value: 'Hồ sơ trận chung kết' });

describe('validateDossier', () => {
  it('flags a short title and too many evidence items', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ id: `e${i}`, label: `Ảnh ${i}` }));
    expect(validateDossier({ ...EMPTY_VALUES, title: 'ab', evidence: many })).toEqual({
      title: 'Tiêu đề cần từ 3 đến 140 ký tự',
      evidence: 'Tối đa 10 bằng chứng, mỗi mô tả dài 1–120 ký tự',
    });
  });
});

describe('dossierFormReducer', () => {
  it('submit with invalid values stays in editing and records errors', () => {
    const state = dossierFormReducer(createFormState(EMPTY_VALUES), { type: 'submit' });
    expect(state.phase).toBe('editing');
    expect(state.errors.title).toBeDefined();
  });

  it('editing a field clears only that field error', () => {
    const invalid = dossierFormReducer(createFormState(EMPTY_VALUES), { type: 'submit' });
    const next = dossierFormReducer(invalid, { type: 'field', field: 'title', value: 'Đủ dài' });
    expect(next.errors.title).toBeUndefined();
  });

  it('valid submit -> submitting -> saved, and saved values become the new baseline', () => {
    const submitting = dossierFormReducer(filled(), { type: 'submit' });
    expect(submitting.phase).toBe('submitting');

    const saved = dossierFormReducer(submitting, { type: 'resolve', values: submitting.values });
    expect(saved.phase).toBe('saved');
    expect(isDirty(saved)).toBe(false);
  });

  it('ignores edits while submitting (no double submit, no lost input)', () => {
    const submitting = dossierFormReducer(filled(), { type: 'submit' });
    expect(dossierFormReducer(submitting, { type: 'field', field: 'title', value: 'khác' })).toBe(submitting);
    expect(dossierFormReducer(submitting, { type: 'submit' })).toBe(submitting);
  });

  it('reject -> failed with a message; editing again returns to editing', () => {
    const failed = dossierFormReducer(dossierFormReducer(filled(), { type: 'submit' }), {
      type: 'reject',
      message: 'Mất kết nối',
    });
    expect(failed).toMatchObject({ phase: 'failed', submitError: 'Mất kết nối' });
    const editing = dossierFormReducer(failed, { type: 'field', field: 'summary', value: 'thêm' });
    expect(editing).toMatchObject({ phase: 'editing', submitError: null });
  });

  it('resolve/reject outside submitting are ignored', () => {
    const state = filled();
    expect(dossierFormReducer(state, { type: 'reject', message: 'x' })).toBe(state);
  });

  it('adds evidence once and removes it', () => {
    const added = dossierFormReducer(filled(), { type: 'evidence/add', item: evidence });
    expect(dossierFormReducer(added, { type: 'evidence/add', item: evidence })).toBe(added);
    const removed = dossierFormReducer(added, { type: 'evidence/remove', id: evidence.id });
    expect(removed.values.evidence).toEqual([]);
  });

  it('tracks dirty state against the initial values', () => {
    expect(isDirty(createFormState(EMPTY_VALUES))).toBe(false);
    expect(isDirty(filled())).toBe(true);
  });
});