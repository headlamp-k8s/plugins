/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Global mocks for Storybook.
 * Intercepts Headlamp SDK calls and Kubeflow capability checks
 * to provide mock data without cluster access.
 */

import { KatibExperimentClass } from '../../resources/katibExperiment';
import { KatibSuggestionClass } from '../../resources/katibSuggestion';
import { KatibTrialClass } from '../../resources/katibTrial';
import { NotebookClass } from '../../resources/notebook';
import { PipelineClass } from '../../resources/pipeline';
import { PipelineExperimentClass } from '../../resources/pipelineExperiment';
import { PipelineRecurringRunClass } from '../../resources/pipelineRecurringRun';
import { PipelineRunClass } from '../../resources/pipelineRun';
import { PipelineVersionClass } from '../../resources/pipelineVersion';
import { PodDefaultClass } from '../../resources/podDefault';
import { ProfileClass } from '../../resources/profile';
import {
  ScheduledSparkApplicationClass,
  SparkApplicationClass,
} from '../../resources/sparkApplication';
import { ClusterTrainingRuntimeClass, TrainingRuntimeClass } from '../../resources/trainingRuntime';
import { TrainJobClass } from '../../resources/trainJob';
import {
  allKatibExperiments,
  allKatibSuggestions,
  allKatibTrials,
} from '../katib/__fixtures__/mockData';
import { allNotebooks, allPodDefaults, allProfiles } from '../notebooks/__fixtures__/mockData';
import {
  allExperiments,
  allPipelines,
  allRecurringRuns,
  allRuns,
  allVersions,
} from '../pipelines/__fixtures__/mockData';
import {
  allScheduledSparkApplications,
  allSparkApplications,
} from '../spark/__fixtures__/mockData';
import {
  allClusterTrainingRuntimes,
  allTrainingRuntimes,
  allTrainJobs,
} from '../training/__fixtures__/mockData';

// 1. Set global mock flag for hooks to detect Storybook environment
(window as any).HEADLAMP_KUBEFLOW_STORYBOOK_MOCK = true;

// 2. Mock useList for all relevant resource classes
const mockMappings: Record<string, any[]> = {
  Pipeline: allPipelines,
  PipelineVersion: allVersions,
  Run: allRuns,
  RecurringRun: allRecurringRuns,
  Experiment: allExperiments,
  Notebook: allNotebooks,
  PodDefault: allPodDefaults,
  Profile: allProfiles,
  KatibExperiment: allKatibExperiments,
  KatibSuggestion: allKatibSuggestions,
  KatibTrial: allKatibTrials,
  SparkApplication: allSparkApplications,
  ScheduledSparkApplication: allScheduledSparkApplications,
  TrainJob: allTrainJobs,
  TrainingRuntime: allTrainingRuntimes,
  ClusterTrainingRuntime: allClusterTrainingRuntimes,
};

// Reusable mock hook
function createUseListMock(cls: any, items: any[]) {
  return function () {
    const instances = items.map(item => new cls(item));
    return {
      items: instances,
      errors: null,
      error: null,
      clusterResults: {},
      isError: false,
      isLoading: false,
      isFetching: false,
      isSuccess: true,
      *[Symbol.iterator]() {
        yield instances;
        yield null;
      },
    };
  };
}

// Reusable mock get hook
function createUseGetMock(cls: any, items: any[]) {
  return function (name: string, namespace?: string) {
    const item = items.find(
      i => i.metadata.name === name && (!namespace || i.metadata.namespace === namespace)
    );
    const instance = item ? new cls(item) : null;
    return {
      data: instance,
      error: null,
      isError: false,
      isLoading: false,
      isFetching: false,
      isSuccess: true,
      status: 'success',
      *[Symbol.iterator]() {
        yield instance;
        yield null;
      },
    };
  };
}

// Patch the classes
[
  { cls: PipelineClass, name: 'Pipeline' },
  { cls: PipelineVersionClass, name: 'PipelineVersion' },
  { cls: PipelineRunClass, name: 'Run' },
  { cls: PipelineRecurringRunClass, name: 'RecurringRun' },
  { cls: PipelineExperimentClass, name: 'Experiment' },
  { cls: NotebookClass, name: 'Notebook' },
  { cls: PodDefaultClass, name: 'PodDefault' },
  { cls: ProfileClass, name: 'Profile' },
  { cls: KatibExperimentClass, name: 'KatibExperiment' },
  { cls: KatibSuggestionClass, name: 'KatibSuggestion' },
  { cls: KatibTrialClass, name: 'KatibTrial' },
  { cls: SparkApplicationClass, name: 'SparkApplication' },
  { cls: ScheduledSparkApplicationClass, name: 'ScheduledSparkApplication' },
  { cls: TrainJobClass, name: 'TrainJob' },
  { cls: TrainingRuntimeClass, name: 'TrainingRuntime' },
  { cls: ClusterTrainingRuntimeClass, name: 'ClusterTrainingRuntime' },
].forEach(({ cls, name }) => {
  const mockData = mockMappings[name] || [];
  (cls as any).useList = createUseListMock(cls, mockData);
  (cls as any).useGet = createUseGetMock(cls, mockData);
});
