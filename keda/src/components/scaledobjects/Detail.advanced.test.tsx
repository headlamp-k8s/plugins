import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScaledObjectDetail } from './Detail';

type TableRow = {
  name: React.ReactNode;
  value: React.ReactNode;
};

type ExtraSection = {
  id: string;
  section: React.ReactNode;
};

const currentItem = vi.hoisted(() => ({ value: null as unknown }));

vi.mock('react-router-dom', () => ({
  useParams: () => ({ namespace: 'default', name: 'test-so' }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Deployment: {
        kind: 'Deployment',
        useGet: () => [null],
      },
      StatefulSet: {
        kind: 'StatefulSet',
        useGet: () => [null],
      },
    },
  },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => ({
  ConditionsSection: () => null,
  DetailsGrid: ({ extraSections }: { extraSections: (item: unknown) => ExtraSection[] | null }) => {
    const sections = extraSections(currentItem.value) ?? [];
    return (
      <>
        {sections.map(entry => (
          <div key={entry.id}>{entry.section}</div>
        ))}
      </>
    );
  },
  Link: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  NameValueTable: ({ rows }: { rows: TableRow[] }) => (
    <div>
      {rows.map((row, index) => (
        <div key={index}>
          <span>{row.name}</span>
          <span>{row.value}</span>
        </div>
      ))}
    </div>
  ),
  OwnedPodsSection: () => null,
  SectionBox: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
    <section>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  ),
}));

vi.mock('../../resources/scaledobject', () => ({
  ScaledObject: {
    apiVersion: 'keda.sh/v1alpha1',
    useGet: () => [currentItem.value],
  },
  ScalingModifierMetricType: {
    AVERAGEVALUE: 'AverageValue',
    VALUE: 'Value',
  },
}));

vi.mock('../common/CommonComponents', () => ({
  KedaInstallCheck: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  TriggersSection: () => null,
}));

vi.mock('../common/ScalingActions', () => ({
  hasPausedReplicas: () => false,
  isPaused: () => false,
  PausedReplicasAction: () => null,
  PauseScalingAction: () => null,
  ResumeScalingAction: () => null,
}));

/** Builds a minimal ScaledObject fixture with the given `spec.advanced` payload. */
function makeScaledObject(advanced: Record<string, unknown>) {
  return {
    metadata: { name: 'test-so', namespace: 'default' },
    scaleTargetKind: 'Deployment',
    scaleTargetName: 'demo-app',
    pollingInterval: 30,
    cooldownPeriod: 300,
    initialCooldownPeriod: 0,
    minReplicaCount: 1,
    maxReplicaCount: 10,
    spec: {
      scaleTargetRef: { name: 'demo-app' },
      advanced,
      triggers: [],
    },
    status: {},
    jsonData: {},
  };
}

describe('ScaledObjectDetail', () => {
  beforeEach(() => {
    currentItem.value = null;
  });

  it('renders Advanced Configuration without crashing when scalingModifiers is omitted', () => {
    currentItem.value = makeScaledObject({
      restoreToOriginalReplicaCount: true,
      horizontalPodAutoscalerConfig: {
        name: 'custom-hpa',
      },
    });

    render(<ScaledObjectDetail namespace="default" name="test-so" />);

    expect(screen.getByText('Advanced Configuration')).toBeInTheDocument();
    expect(screen.getByText('Restore To Original Replica Count')).toBeInTheDocument();
    expect(screen.getByText('custom-hpa')).toBeInTheDocument();
    expect(screen.queryByText('Scaling Modifiers')).not.toBeInTheDocument();
  });

  it('omits Scaling Modifiers when scalingModifiers is an empty object', () => {
    currentItem.value = makeScaledObject({
      restoreToOriginalReplicaCount: false,
      scalingModifiers: {},
    });

    render(<ScaledObjectDetail namespace="default" name="test-so" />);

    expect(screen.getByText('Advanced Configuration')).toBeInTheDocument();
    expect(screen.queryByText('Scaling Modifiers')).not.toBeInTheDocument();
  });

  it('renders Scaling Modifiers when spec.advanced.scalingModifiers is populated', () => {
    currentItem.value = makeScaledObject({
      scalingModifiers: {
        target: 5,
        activationTarget: 1,
        metricType: 'Value',
        formula: 'cpu + memory',
      },
    });

    render(<ScaledObjectDetail namespace="default" name="test-so" />);

    expect(screen.getByText('Scaling Modifiers')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('cpu + memory')).toBeInTheDocument();
  });
});
