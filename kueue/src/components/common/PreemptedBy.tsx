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

import { Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import { Workload } from '../../resources/workload';
import type { PreemptorReference } from '../../resources/workloadFormatters';
import { renderOwnerReferenceLinks } from './KueueResourceLinks';

interface PreemptedByProps {
  preemptor: PreemptorReference;
  /** Namespace of the preempted Workload. */
  namespace?: string;
  cluster?: string;
}

/**
 * Link to the Workload that preempted another one, and to the job behind it.
 * It can be in any namespace, so look across the cluster first and, when that is
 * denied, in the preempted Workload's own namespace.
 */
export default function PreemptedBy({ preemptor, namespace, cluster }: PreemptedByProps) {
  const [workloads, error] = usePreemptorWorkloads(preemptor, cluster);

  if (error) {
    return <PreemptedByInNamespace preemptor={preemptor} namespace={namespace} cluster={cluster} />;
  }

  return (
    <PreemptorLinks
      preemptor={preemptor}
      workloads={workloads}
      notFound="A Workload that no longer exists"
    />
  );
}

function PreemptedByInNamespace({ preemptor, namespace, cluster }: PreemptedByProps) {
  const [workloads, error] = usePreemptorWorkloads(preemptor, cluster, namespace);

  return (
    <PreemptorLinks
      preemptor={preemptor}
      workloads={error ? [] : workloads}
      notFound="A Workload in a namespace you cannot list, or one that no longer exists"
    />
  );
}

/** List only the Workloads of the preempting job, using the label Kueue sets on them. */
function usePreemptorWorkloads(
  preemptor: PreemptorReference,
  cluster?: string,
  namespace?: string
) {
  return Workload.useList({
    cluster,
    namespace,
    labelSelector: `kueue.x-k8s.io/job-uid=${preemptor.jobUid}`,
  });
}

function PreemptorLinks(props: {
  preemptor: PreemptorReference;
  workloads: Workload[] | null;
  notFound: string;
}) {
  const { preemptor, workloads, notFound } = props;

  if (!workloads) {
    return <>Loading...</>;
  }

  // A job can have several Workloads, so the label alone does not identify the preemptor.
  const workload = workloads.find(item => item.metadata.uid === preemptor.uid);

  if (!workload) {
    return <>{notFound}</>;
  }

  const { name, namespace, ownerReferences } = workload.metadata;

  return (
    <>
      <Link kubeObject={workload}>{`${namespace}/${name}`}</Link>
      {!!ownerReferences?.length && (
        <> ({renderOwnerReferenceLinks(ownerReferences, namespace, workload.cluster)})</>
      )}
    </>
  );
}
