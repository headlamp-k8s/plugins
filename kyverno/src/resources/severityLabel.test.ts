import { describe, expect, it } from 'vitest';
import { severityLabel } from './severityLabel';

describe('severityLabel', () => {
  it('translates every severity with a literal key', () => {
    const t = (key: string) => `tr:${key}`;
    expect(['critical', 'high', 'medium', 'low', 'info'].map(s => severityLabel(s, t))).toEqual([
      'tr:Critical',
      'tr:High',
      'tr:Medium',
      'tr:Low',
      'tr:Info',
    ]);
  });

  it('returns unknown severities unchanged', () => {
    expect(severityLabel('weird', k => `tr:${k}`)).toBe('weird');
  });
});
