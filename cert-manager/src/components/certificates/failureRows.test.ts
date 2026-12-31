import { describe, expect, it, vi } from 'vitest';
import { failureRows } from './failureRows';

vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({
  localeDate: (date: string) => `formatted-${date}`,
}));

const t = (key: string) => key;

describe('failureRows', () => {
  it('hides both rows when the certificate has not failed', () => {
    const rows = failureRows({ conditions: [] }, t);
    expect(rows.map(row => row.hide)).toEqual([true, true]);
  });

  it('hides both rows when there is no status', () => {
    const rows = failureRows(undefined, t);
    expect(rows.map(row => row.hide)).toEqual([true, true]);
  });

  it('shows the last failure time and the number of failed attempts', () => {
    const rows = failureRows(
      {
        conditions: [],
        lastFailureTime: '2026-11-30T14:40:31Z',
        failedIssuanceAttempts: 3,
      },
      t
    );
    expect(rows).toEqual([
      {
        name: 'Last Failure Time',
        value: 'formatted-2026-11-30T14:40:31Z',
        hide: false,
      },
      { name: 'Failed Issuance Attempts', value: '3', hide: false },
    ]);
  });
});
