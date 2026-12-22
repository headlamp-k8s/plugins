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

import { Icon } from '@iconify/react';
import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { type ComponentType, useMemo } from 'react';
import { ClusterTriggerAuthenticationDetail } from './components/clustertriggerauthentication/Detail';
import { ScaledJobDetail } from './components/scaledjobs/Detail';
import { ScaledObjectDetail } from './components/scaledobjects/Detail';
import { TriggerAuthenticationDetail } from './components/triggerauthentication/Detail';
import { ClusterTriggerAuthentication } from './resources/clusterTriggerAuthentication';
import { ScaledJob } from './resources/scaledjob';
import { ScaledObject } from './resources/scaledobject';
import { TriggerAuthentication } from './resources/triggerAuthentication';

export const makeKubeToKubeEdge = (from: any, to: any): any => ({
  id: `${from.metadata.uid}-${to.metadata.uid}`,
  source: from.metadata.uid,
  target: to.metadata.uid,
});

type MapDetailProps = {
  namespace?: string;
  name?: string;
  cluster?: string;
};

/** Returns true when two Kubernetes resources belong to the same Headlamp cluster. */
export function sameCluster(a?: { cluster?: string }, b?: { cluster?: string }): boolean {
  return (a?.cluster ?? '') === (b?.cluster ?? '');
}

/** Wraps a KEDA detail component so map nodes open against the node's own cluster. */
function makeDetailsComponent(Detail: ComponentType<MapDetailProps>, isNamespaced = true) {
  return function KedaNodeDetails({ node }: { node: any }) {
    const metadata = node.kubeObject?.jsonData?.metadata ?? node.kubeObject?.metadata;
    if (!metadata?.name) {
      return null;
    }

    return (
      <Detail
        name={metadata.name}
        namespace={isNamespaced ? metadata.namespace : undefined}
        cluster={node.kubeObject?.cluster}
      />
    );
  };
}

const TriggerAuthenticationNodeDetails = makeDetailsComponent(TriggerAuthenticationDetail);
const ClusterTriggerAuthenticationNodeDetails = makeDetailsComponent(
  ClusterTriggerAuthenticationDetail,
  false
);
const ScaledObjectNodeDetails = makeDetailsComponent(ScaledObjectDetail);
const ScaledJobNodeDetails = makeDetailsComponent(ScaledJobDetail);

export const findAuthenticationEdges = (
  sourceObject: ScaledObject | ScaledJob,
  triggerAuthentications: TriggerAuthentication[],
  clusterTriggerAuthentications: ClusterTriggerAuthentication[]
) => {
  const edges = [];
  const { triggers } = sourceObject.spec;

  if (!triggers || !triggerAuthentications || !clusterTriggerAuthentications) {
    return edges;
  }

  triggers.forEach(trigger => {
    if (trigger.authenticationRef) {
      const authRefKind = trigger.authenticationRef.kind || TriggerAuthentication.kind;
      const authRefName = trigger.authenticationRef.name;

      let auth = null;
      if (authRefKind === TriggerAuthentication.kind) {
        auth = triggerAuthentications.find(
          auth =>
            sameCluster(auth, sourceObject) &&
            auth.metadata.namespace === sourceObject.metadata.namespace &&
            auth.metadata.name === authRefName
        );
      } else if (authRefKind === ClusterTriggerAuthentication.kind) {
        auth = clusterTriggerAuthentications.find(
          auth => sameCluster(auth, sourceObject) && auth.metadata.name === authRefName
        );
      }

      if (auth) {
        edges.push(makeKubeToKubeEdge(sourceObject, auth));
      }
    }
  });

  return edges;
};

export function findScaledObjectEdges(
  scaledObjects: ScaledObject[],
  triggerAuthentications: TriggerAuthentication[],
  clusterTriggerAuthentications: ClusterTriggerAuthentication[],
  hpas: any[]
) {
  const edges = [];

  scaledObjects?.forEach(scaledObject => {
    const scaledObjectNamespace = scaledObject.metadata.namespace;
    const scaledObjectName = scaledObject.metadata.name;
    const { scaleTargetRef: scaledObjectTargetRef } = scaledObject.spec;

    const authEdges = findAuthenticationEdges(
      scaledObject,
      triggerAuthentications,
      clusterTriggerAuthentications
    );
    edges.push(...authEdges);

    if (scaledObjectTargetRef && scaledObjectTargetRef.name) {
      const relatedHPA = hpas?.find(hpa => {
        const hpaNamespace = hpa.jsonData?.metadata?.namespace || hpa.metadata?.namespace;
        const hpaOwnerRefs =
          hpa.jsonData?.metadata?.ownerReferences || hpa.metadata?.ownerReferences;

        return (
          sameCluster(hpa, scaledObject) &&
          hpaNamespace === scaledObjectNamespace &&
          hpaOwnerRefs?.find(
            ownerRef =>
              ownerRef.apiVersion === ScaledObject.apiVersion &&
              ownerRef.kind === ScaledObject.kind &&
              ownerRef.name === scaledObjectName
          )
        );
      });

      if (relatedHPA) {
        edges.push(makeKubeToKubeEdge(scaledObject, relatedHPA));
      }
    }
  });

  return edges;
}

export function findScaledJobEdges(
  scaledJobs: ScaledJob[],
  triggerAuthentications: TriggerAuthentication[],
  clusterTriggerAuthentications: ClusterTriggerAuthentication[],
  jobs: any[]
) {
  const edges = [];

  scaledJobs?.forEach(scaledJob => {
    const scaledJobNamespace = scaledJob.metadata.namespace;
    const { jobTargetRef } = scaledJob.spec;

    const authEdges = findAuthenticationEdges(
      scaledJob,
      triggerAuthentications,
      clusterTriggerAuthentications
    );
    edges.push(...authEdges);

    if (jobTargetRef && jobTargetRef.template && jobTargetRef.template.spec) {
      const relatedJobs = jobs?.filter(
        job =>
          sameCluster(job, scaledJob) &&
          job.metadata.namespace === scaledJobNamespace &&
          job.metadata.ownerReferences?.some(
            ownerRef =>
              ownerRef.kind === ScaledJob.kind && ownerRef.name === scaledJob.metadata.name
          )
      );

      relatedJobs?.forEach(job => {
        edges.push(makeKubeToKubeEdge(scaledJob, job));
      });
    }
  });

  return edges;
}

const triggerAuthenticationSource = {
  id: 'keda-trigger-authentications',
  label: 'triggerauthentications',
  icon: <Icon icon="mdi:shield-key" width="100%" height="100%" color="rgb(50, 108, 229)" />,
  useData() {
    const [triggerAuthentications] = TriggerAuthentication.useList();

    return useMemo(() => {
      if (!triggerAuthentications) return null;

      const nodes = triggerAuthentications?.map(it => ({
        id: it.metadata.uid,
        kubeObject: it,
        weight: 1000,
        detailsComponent: TriggerAuthenticationNodeDetails,
      }));

      return {
        nodes,
      };
    }, [triggerAuthentications]);
  },
};

const clusterTriggerAuthenticationSource = {
  id: 'keda-cluster-trigger-authentications',
  label: 'clustertriggerauthentications',
  icon: <Icon icon="mdi:shield-key" width="100%" height="100%" color="rgb(50, 108, 229)" />,
  useData() {
    const [clusterTriggerAuthentications] = ClusterTriggerAuthentication.useList();

    return useMemo(() => {
      if (!clusterTriggerAuthentications) return null;

      const nodes = clusterTriggerAuthentications?.map(it => ({
        id: it.metadata.uid,
        kubeObject: it,
        weight: 1000,
        detailsComponent: ClusterTriggerAuthenticationNodeDetails,
      }));

      return {
        nodes,
      };
    }, [clusterTriggerAuthentications]);
  },
};

const scaledObjectSource = {
  id: 'keda-scaled-objects',
  label: 'scaledobjects',
  icon: <Icon icon="mdi:lightning-bolt" width="100%" height="100%" color="rgb(50, 108, 229)" />,
  useData() {
    const [scaledObjects] = ScaledObject.useList();
    const [triggerAuthentications] = TriggerAuthentication.useList();
    const [clusterTriggerAuthentications] = ClusterTriggerAuthentication.useList();
    const [hpas] = K8s.ResourceClasses.HorizontalPodAutoscaler.useList();

    return useMemo(() => {
      if (!scaledObjects) return null;

      const nodes = scaledObjects?.map(it => ({
        id: it.metadata.uid,
        kubeObject: it,
        weight: 2000,
        detailsComponent: ScaledObjectNodeDetails,
      }));

      const edges = findScaledObjectEdges(
        scaledObjects,
        triggerAuthentications,
        clusterTriggerAuthentications,
        hpas
      );

      return {
        nodes,
        edges,
      };
    }, [scaledObjects, triggerAuthentications, clusterTriggerAuthentications, hpas]);
  },
};

const scaledJobSource = {
  id: 'keda-scaled-jobs',
  label: 'scaledjobs',
  icon: <Icon icon="mdi:lightning-bolt" width="100%" height="100%" color="rgb(50, 108, 229)" />,
  useData() {
    const [scaledJobs] = ScaledJob.useList();
    const [triggerAuthentications] = TriggerAuthentication.useList();
    const [clusterTriggerAuthentications] = ClusterTriggerAuthentication.useList();
    const [jobs] = K8s.ResourceClasses.Job.useList();

    return useMemo(() => {
      if (!scaledJobs) return null;

      const nodes = scaledJobs?.map(it => ({
        id: it.metadata.uid,
        kubeObject: it,
        weight: 2000,
        detailsComponent: ScaledJobNodeDetails,
      }));

      const edges = findScaledJobEdges(
        scaledJobs,
        triggerAuthentications,
        clusterTriggerAuthentications,
        jobs
      );

      return {
        nodes,
        edges,
      };
    }, [scaledJobs, triggerAuthentications, clusterTriggerAuthentications, jobs]);
  },
};

export const kedaSource = {
  id: 'keda',
  label: 'KEDA',
  icon: <Icon icon="mdi:lightning-bolt" width="100%" height="100%" color="rgb(50, 108, 229)" />,
  sources: [
    scaledObjectSource,
    scaledJobSource,
    triggerAuthenticationSource,
    clusterTriggerAuthenticationSource,
  ],
};
