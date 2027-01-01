import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useVeleroData } from './useVeleroData';

/** Options each list hook was called with, in call order. */
const listCalls = vi.hoisted(() => ({ schedules: [] as unknown[], backups: [] as unknown[] }));

vi.mock('../resources/velero', () => ({
  VeleroSchedule: {
    useList: (opts: unknown) => {
      listCalls.schedules.push(opts);
      return [[], null];
    },
  },
  VeleroBackup: {
    useList: (opts: unknown) => {
      listCalls.backups.push(opts);
      return [[], null];
    },
  },
}));
vi.mock('../config', () => ({ useVeleroNamespace: () => 'velero' }));
// The first cluster of a multi-cluster URL.
vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({ getCluster: () => 'prod' }));

function Probe(props: { namespace?: string; cluster?: string }) {
  useVeleroData(props.namespace, props.cluster);
  return null;
}

describe('useVeleroData', () => {
  beforeEach(() => {
    listCalls.schedules.length = 0;
    listCalls.backups.length = 0;
  });

  it('lists only from the given cluster', () => {
    render(<Probe cluster="dev" />);

    expect(listCalls.schedules[0]).toEqual({ namespace: 'velero', cluster: 'dev' });
    expect(listCalls.backups[0]).toMatchObject({ namespace: 'velero', cluster: 'dev' });
  });

  it('pins a namespace override to the current cluster when no cluster is given', () => {
    render(<Probe namespace="backups" />);

    expect(listCalls.schedules[0]).toEqual({ namespace: 'backups', cluster: 'prod' });
  });

  it('lists from every selected cluster when neither is given', () => {
    render(<Probe />);

    expect(listCalls.schedules[0]).toEqual({ namespace: 'velero' });
  });
});
