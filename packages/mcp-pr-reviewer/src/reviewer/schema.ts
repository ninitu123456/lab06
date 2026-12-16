import { z } from 'zod/v4';

export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SUBMIT_REVIEW = 'submit_review';

export const FindingSchema = z.object({
  measured_id: z
    .string()
    .max(100)
    .nullish()
    .describe('Id of the measured issue this finding explains. Omit for problems found by reading the diff.'),
  kind: z.enum(['regression', 'suggestion']).describe('regression: this pull request makes something worse'),
  severity: z.enum(SEVERITIES),
  file: z.string().max(300).nullish().describe('Path exactly as in the diff'),
  line: z.number().int().positive().nullish().describe('Line number in the new version, as printed in the patch'),
  title: z.string().min(1).max(200).describe('The problem, in Vietnamese'),
  recommendation: z.string().min(1).max(600).describe('A concrete fix, in Vietnamese'),
});
export type Finding = z.infer<typeof FindingSchema>;

export const ReviewSchema = z.object({
  summary: z.string().min(1).max(800).describe('Two or three sentences in Vietnamese for the maintainer'),
  findings: z.array(FindingSchema).max(20),
});
export type ModelReview = z.infer<typeof ReviewSchema>;

/** Gemini nhận JSON Schema nhưng không nhận khoá `$schema`. */
export function toParameters(schema: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(schema).filter(([key]) => key !== '$schema'));
}

export const submitReviewDeclaration = {
  type: 'function',
  name: SUBMIT_REVIEW,
  description: 'Finish the review. Call it exactly once, after reading the diff.',
  parameters: toParameters(z.toJSONSchema(ReviewSchema)),
} as const;
