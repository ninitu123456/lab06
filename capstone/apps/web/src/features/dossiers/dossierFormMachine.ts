import {
  DossierInputSchema,
  type Dossier,
  type DossierInput,
  type DossierStatus,
  type EvidenceItem,
} from '../../types/contracts';

export type FormValues = DossierInput;
export type FieldName = keyof FormValues;
export type FieldErrors = Partial<Record<FieldName, string>>;

/**
 * State machine của form:
 *   editing --submit(hợp lệ)--> submitting --resolve--> saved
 *                                          --reject---> failed
 *   editing --submit(lỗi)----> editing (kèm errors)
 *   saved/failed --sửa field--> editing
 * Trong lúc submitting mọi thao tác sửa bị bỏ qua (không double submit, không mất dữ liệu đang gửi).
 */
export type FormPhase = 'editing' | 'submitting' | 'saved' | 'failed';

export interface FormState {
  phase: FormPhase;
  initial: FormValues;
  values: FormValues;
  errors: FieldErrors;
  submitError: string | null;
}

export type FormMachineEvent =
  | { type: 'field'; field: 'title' | 'summary'; value: string }
  | { type: 'status'; value: DossierStatus }
  | { type: 'evidence/add'; item: EvidenceItem }
  | { type: 'evidence/remove'; id: string }
  | { type: 'submit' }
  | { type: 'resolve'; values: FormValues }
  | { type: 'reject'; message: string }
  | { type: 'reset'; values: FormValues };

export const EMPTY_VALUES: FormValues = { title: '', summary: '', status: 'open', evidence: [] };

export function valuesFromDossier(dossier: Dossier): FormValues {
  return { title: dossier.title, summary: dossier.summary, status: dossier.status, evidence: dossier.evidence };
}

export function createFormState(initial: FormValues): FormState {
  return { phase: 'editing', initial, values: initial, errors: {}, submitError: null };
}

const FIELD_MESSAGES: Record<FieldName, string> = {
  title: 'Tiêu đề cần từ 3 đến 140 ký tự',
  summary: 'Tóm tắt tối đa 2000 ký tự',
  status: 'Trạng thái không hợp lệ',
  evidence: 'Tối đa 10 bằng chứng, mỗi mô tả dài 1–120 ký tự',
};

function isFieldName(value: unknown): value is FieldName {
  return value === 'title' || value === 'summary' || value === 'status' || value === 'evidence';
}

/** Cùng schema Zod với lúc gửi -> lỗi phía client khớp lỗi phía API. */
export function validateDossier(values: FormValues): FieldErrors {
  const parsed = DossierInputSchema.safeParse(values);
  if (parsed.success) return {};
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (isFieldName(field) && !errors[field]) errors[field] = FIELD_MESSAGES[field];
  }
  return errors;
}

export function isDirty(state: FormState): boolean {
  return JSON.stringify(state.values) !== JSON.stringify(state.initial);
}

function edit(state: FormState, values: FormValues, clearField?: FieldName): FormState {
  const errors = { ...state.errors };
  if (clearField) delete errors[clearField];
  return { ...state, phase: 'editing', values, errors, submitError: null };
}

export function dossierFormReducer(state: FormState, event: FormMachineEvent): FormState {
  if (state.phase === 'submitting' && event.type !== 'resolve' && event.type !== 'reject') return state;

  switch (event.type) {
    case 'field':
      return edit(state, { ...state.values, [event.field]: event.value }, event.field);

    case 'status':
      return edit(state, { ...state.values, status: event.value }, 'status');

    case 'evidence/add':
      if (state.values.evidence.some((item) => item.id === event.item.id)) return state;
      return edit(state, { ...state.values, evidence: [...state.values.evidence, event.item] }, 'evidence');

    case 'evidence/remove':
      return edit(
        state,
        { ...state.values, evidence: state.values.evidence.filter((item) => item.id !== event.id) },
        'evidence',
      );

    case 'submit': {
      const errors = validateDossier(state.values);
      if (Object.keys(errors).length > 0) return { ...state, phase: 'editing', errors, submitError: null };
      return { ...state, phase: 'submitting', errors: {}, submitError: null };
    }

    case 'resolve':
      if (state.phase !== 'submitting') return state;
      return { ...createFormState(event.values), phase: 'saved' };

    case 'reject':
      if (state.phase !== 'submitting') return state;
      return { ...state, phase: 'failed', submitError: event.message };

    case 'reset':
      return createFormState(event.values);
  }
}