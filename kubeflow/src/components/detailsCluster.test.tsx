import { render } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KatibExperimentsDetail } from './katib/KatibExperimentsDetail';
import { PipelineExperimentsDetail } from './pipelines/PipelineExperimentsDetail';
import { PipelinesDetail } from './pipelines/PipelinesDetail';
import { PipelineVersionsDetail } from './pipelines/PipelineVersionsDetail';
import { ScheduledSparkApplicationsDetail } from './spark/ScheduledSparkApplicationsDetail';
import { SparkApplicationsDetail } from './spark/SparkApplicationsDetail';
import {
  ClusterTrainingRuntimesDetail,
  TrainingRuntimesDetail,
} from './training/TrainingRuntimeDetails';
import { TrainJobsDetail } from './training/TrainJobsDetail';

/** One data hook call a page made: which class, which hook, and the cluster it asked for. */
type Call = {
  kind: string;
  hook: 'useList' | 'useGet' | 'DetailsGrid' | 'SectionPage';
  cluster?: string;
};

const calls = vi.hoisted(() => [] as Call[]);

/**
 * A stand-in resource class that records the cluster each hook is called with. Lists come
 * back empty and gets come back unloaded, so the pages render without any objects.
 */
const resourceClass = vi.hoisted(() => (kind: string) => ({
  kind,
  useList: (opts?: { cluster?: string }) => {
    calls.push({ kind, hook: 'useList', cluster: opts?.cluster });
    return [[], null];
  },
  useGet: (_name: string, _namespace?: string, opts?: { cluster?: string }) => {
    calls.push({ kind, hook: 'useGet', cluster: opts?.cluster });
    return [null, null];
  },
  create: (json: unknown) => ({ jsonData: json, runtimePatches: [] }),
}));

// The first cluster of a multi-cluster URL, which is the object's cluster on a details route.
vi.mock('@kinvolk/headlamp-plugin/lib/Utils', () => ({ getCluster: () => 'train-a' }));
vi.mock('react-router-dom', () => ({ useParams: () => ({ namespace: 'ml', name: 'mnist' }) }));
vi.mock('@kinvolk/headlamp-plugin/lib', () => ({
  K8s: {
    ResourceClasses: {
      Job: resourceClass('Job'),
      Pod: resourceClass('Pod'),
      PodMetrics: resourceClass('PodMetrics'),
    },
  },
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('@kinvolk/headlamp-plugin/lib/components/common', () => {
  const Stub = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    ActionButton: Stub,
    ConditionsTable: Stub,
    DateLabel: Stub,
    DeleteButton: Stub,
    EditButton: Stub,
    HoverInfoLabel: Stub,
    LightTooltip: Stub,
    Link: Stub,
    NameValueTable: Stub,
    ObjectEventList: Stub,
    SectionBox: Stub,
    SimpleTable: Stub,
    Tabs: Stub,
    // Record which cluster the page loads its main object from.
    DetailsGrid: (props: { resourceType: { kind: string }; cluster?: string }) => {
      calls.push({ kind: props.resourceType.kind, hook: 'DetailsGrid', cluster: props.cluster });
      return null;
    },
  };
});

vi.mock('../resources/trainJob', () => ({
  TrainJobClass: resourceClass('TrainJob'),
  JobSetClass: resourceClass('JobSet'),
}));
vi.mock('../resources/trainingRuntime', () => ({
  TrainingRuntimeClass: resourceClass('TrainingRuntime'),
  ClusterTrainingRuntimeClass: resourceClass('ClusterTrainingRuntime'),
}));
vi.mock('../resources/sparkApplication', () => ({
  SparkApplicationClass: resourceClass('SparkApplication'),
  ScheduledSparkApplicationClass: resourceClass('ScheduledSparkApplication'),
}));
vi.mock('../resources/katibExperiment', () => ({
  KatibExperimentClass: resourceClass('KatibExperiment'),
}));
vi.mock('../resources/katibTrial', () => ({ KatibTrialClass: resourceClass('KatibTrial') }));
vi.mock('../resources/pipeline', () => ({ PipelineClass: resourceClass('Pipeline') }));
vi.mock('../resources/pipelineVersion', () => ({
  PipelineVersionClass: resourceClass('PipelineVersion'),
}));
vi.mock('../resources/pipelineExperiment', () => ({
  PipelineExperimentClass: resourceClass('PipelineExperiment'),
}));
vi.mock('../resources/pipelineRun', () => ({ PipelineRunClass: resourceClass('PipelineRun') }));

// Page chrome and actions that don't load data.
vi.mock('./common/SectionPage', () => ({
  SectionPage: ({ cluster, children }: { cluster?: string; children?: React.ReactNode }) => {
    calls.push({ kind: 'SectionPage', hook: 'SectionPage', cluster });
    return <>{children}</>;
  },
}));
vi.mock('./common/KubeflowLogsViewer', () => ({}));
vi.mock('./common/KubeflowDiffViewerAction', () => ({ KubeflowDiffViewerAction: () => null }));
vi.mock('./common/KubeflowJsonViewerAction', () => ({ KubeflowJsonViewerAction: () => null }));
vi.mock('./katib/KatibRbacSection', () => ({ KatibRbacSection: () => null }));
vi.mock('./spark/SparkRbacSection', () => ({ SparkRbacSection: () => null }));
vi.mock('./training/TrainJobSuspendButton', () => ({ TrainJobSuspendButton: () => null }));

/** The clusters every data hook and the details grid were called with. */
function clustersUsed() {
  return [...new Set(calls.map(call => call.cluster))];
}

/** Calls that didn't pass a cluster, so they would list from every selected cluster. */
function unscoped() {
  return calls.filter(
    call => call.hook !== 'DetailsGrid' && call.hook !== 'SectionPage' && !call.cluster
  );
}

describe('Kubeflow details pages', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it.each<[string, () => React.ReactElement]>([
    ['TrainJob', () => <TrainJobsDetail />],
    ['TrainingRuntime', () => <TrainingRuntimesDetail />],
    ['ClusterTrainingRuntime', () => <ClusterTrainingRuntimesDetail />],
    ['SparkApplication', () => <SparkApplicationsDetail />],
    ['ScheduledSparkApplication', () => <ScheduledSparkApplicationsDetail />],
    ['Katib Experiment', () => <KatibExperimentsDetail />],
    ['Pipeline', () => <PipelinesDetail />],
    ['PipelineVersion', () => <PipelineVersionsDetail />],
    ['Pipeline Experiment', () => <PipelineExperimentsDetail />],
  ])('%s: loads related objects only from the object cluster', (_, page) => {
    render(page());

    expect(calls.some(call => call.hook === 'useList')).toBe(true);
    expect(unscoped()).toEqual([]);
    // Pages that don't pass a cluster to DetailsGrid load the object from the URL's
    // first cluster, which is this same cluster.
    expect(clustersUsed().filter(Boolean)).toEqual(['train-a']);
  });

  it.each<[string, (node: unknown) => React.ReactElement]>([
    ['TrainJob', node => <TrainJobsDetail node={node} />],
    ['SparkApplication', node => <SparkApplicationsDetail node={node} />],
    ['Katib Experiment', node => <KatibExperimentsDetail node={node} />],
    ['Pipeline', node => <PipelinesDetail node={node} />],
  ])(
    '%s in the Map side panel: loads the object and related objects from its cluster',
    (_, page) => {
      // The Map hands over the object with its own cluster, which needn't be the URL's first.
      render(
        page({ kubeObject: { cluster: 'train-b', metadata: { namespace: 'ml', name: 'mnist' } } })
      );

      expect(calls.some(call => call.hook === 'DetailsGrid')).toBe(true);
      expect(calls.some(call => call.hook === 'SectionPage')).toBe(true);
      expect(clustersUsed()).toEqual(['train-b']);
    }
  );
});
