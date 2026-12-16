import { describe, expect, it } from 'vitest';
import { findMeasuredIssues } from '../src/reviewer/measurements.js';
import { snapshot, type Values } from './helpers.js';

const kinds = (head: Values, base?: Values) =>
  findMeasuredIssues({ head: snapshot(head), ...(base ? { base: snapshot(base) } : {}) }).map(({ id, kind, severity }) => [id, kind, severity]);

describe('findMeasuredIssues', () => {
  it('calls a rule a regression only when the pull request adds elements that break it', () => {
    expect(kinds({ rules: { 'button-name': 1 } }, {})).toEqual([['a11y:button-name', 'regression', 'critical']]);
    expect(kinds({ rules: { 'button-name': 3 } }, { rules: { 'button-name': 2 } })).toEqual([['a11y:button-name', 'regression', 'critical']]);
    expect(kinds({ rules: { 'button-name': 2 } }, { rules: { 'button-name': 2 } })).toEqual([['a11y:button-name', 'existing', 'critical']]);
  });

  it('names the WCAG criterion the way people write it', () => {
    const [issue] = findMeasuredIssues({ head: snapshot({ rules: { 'button-name': 1 } }) });
    expect(issue?.recommendation).toBe('Sửa theo tiêu chí WCAG 4.1.2.');
  });

  it('never claims a regression without a base build to compare with', () => {
    expect(kinds({ rules: { 'button-name': 1 }, inp: 900 })).toEqual([
      ['a11y:button-name', 'existing', 'critical'],
      ['vitals:inp', 'existing', 'high'],
    ]);
  });

  it('ignores the noise of CI machines', () => {
    expect(kinds({ lcp: 900, inp: 88, cls: 0.04 }, { lcp: 700, inp: 40, cls: 0 })).toEqual([]);
    expect(kinds({ lcp: 2_300 }, { lcp: 1_950 })).toEqual([]);
  });

  it('reports a real slowdown, more severe once it passes the good threshold', () => {
    expect(kinds({ inp: 160 }, { inp: 40 })).toEqual([['vitals:inp', 'regression', 'medium']]);
    expect(kinds({ lcp: 3_000, cls: 0.2 }, { lcp: 1_000, cls: 0 })).toEqual([
      ['vitals:lcp', 'regression', 'high'],
      ['vitals:cls', 'regression', 'high'],
    ]);
  });

  it('skips metrics the page could not produce', () => {
    expect(kinds({ inp: null }, { inp: 40 })).toEqual([]);
    expect(kinds({ inp: 60 }, { inp: null })).toEqual([]);
  });
});
