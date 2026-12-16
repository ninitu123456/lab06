import { describe, expect, it } from 'vitest';
import { findMeasuredIssues, type Snapshot } from '../src/reviewer/measurements.js';

interface Values {
  lcp?: number | null;
  inp?: number | null;
  cls?: number | null;
  /** axe rule -> số phần tử vi phạm */
  rules?: Record<string, number>;
}

export const snapshot = ({ lcp = 800, inp = 40, cls = 0, rules = {} }: Values = {}): Snapshot => ({
  audit: {
    url: 'http://127.0.0.1:4173/',
    title: 'Preview',
    violations: Object.entries(rules).map(([rule, node_count]) => ({
      rule,
      impact: 'critical',
      help: `Help for ${rule}`,
      wcag: ['wcag412'],
      node_count,
      nodes: [{ target: 'button.share', html: '<button></button>' }],
    })),
    unnamed_controls: [],
    aria_snapshot: '',
  },
  vitals: {
    url: 'http://127.0.0.1:4173/',
    runs: 3,
    cpu_slowdown: 4,
    lcp_ms: lcp,
    lcp_element: null,
    cls,
    inp_ms: inp,
    inp_element: null,
    interactions: 1,
  },
});

const kinds = (head: Values, base?: Values) =>
  findMeasuredIssues({ head: snapshot(head), ...(base ? { base: snapshot(base) } : {}) }).map(({ id, kind, severity }) => [id, kind, severity]);

describe('findMeasuredIssues', () => {
  it('calls a rule a regression only when the pull request adds elements that break it', () => {
    expect(kinds({ rules: { 'button-name': 1 } }, {})).toEqual([['a11y:button-name', 'regression', 'critical']]);
    expect(kinds({ rules: { 'button-name': 3 } }, { rules: { 'button-name': 2 } })).toEqual([['a11y:button-name', 'regression', 'critical']]);
    expect(kinds({ rules: { 'button-name': 2 } }, { rules: { 'button-name': 2 } })).toEqual([['a11y:button-name', 'existing', 'critical']]);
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
