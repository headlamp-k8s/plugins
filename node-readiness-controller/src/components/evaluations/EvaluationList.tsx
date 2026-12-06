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

import {
  Link,
  ResourceListView,
  SectionBox,
  StatusLabel,
  useThrottle,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, Tooltip, Typography } from '@mui/material';
import React, { useEffect, useMemo, useSyncExternalStore } from 'react';
import { NodeReadinessEvaluation } from '../../resources';
import {
  type EvaluationSummary,
  getActiveTaints,
  getEvaluationStateInfo,
  getEvaluationSummary,
  normalizeListResult,
  nrcRouteNames,
  resolveCrdErrorState,
} from '../../utils';
import { type NodeAuthController, useCanGetNodes } from '../../utils/useCanGetNodes';
import { ActiveTaintChips, CrdNotInstalled } from '../common';

const evaluationSummaryCache = new WeakMap<NodeReadinessEvaluation, EvaluationSummary>();
const evaluationTaintsCache = new WeakMap<NodeReadinessEvaluation, string[]>();

function getCachedEvaluationSummary(evalItem: NodeReadinessEvaluation): EvaluationSummary {
  const cached = evaluationSummaryCache.get(evalItem);
  if (cached) {
    return cached;
  }
  const computed = getEvaluationSummary(evalItem);
  evaluationSummaryCache.set(evalItem, computed);
  return computed;
}

function getCachedActiveTaints(evalItem: NodeReadinessEvaluation): string[] {
  const cached = evaluationTaintsCache.get(evalItem);
  if (cached) {
    return cached;
  }
  const computed = getActiveTaints(evalItem.rules ?? evalItem.status?.rules ?? []);
  evaluationTaintsCache.set(evalItem, computed);
  return computed;
}

function EvaluationNameCell({
  evalItem,
  nodeAuth,
}: {
  evalItem: NodeReadinessEvaluation;
  nodeAuth: NodeAuthController;
}) {
  const name = evalItem.metadata?.name || '';
  const targetNode = evalItem.nodeName || name;
  const cluster = evalItem.cluster;

  const canViewNode = useSyncExternalStore(
    nodeAuth.subscribe,
    () => nodeAuth.canGetNode(cluster, targetNode),
    () => false
  );

  useEffect(() => {
    if (!canViewNode && targetNode) {
      nodeAuth.requestNodeAuth(cluster, targetNode);
    }
  }, [canViewNode, cluster, nodeAuth, targetNode]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
      <Tooltip title={name}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '220px',
          }}
        >
          <Link
            routeName={nrcRouteNames.evaluationDetail}
            params={{ name }}
            activeCluster={cluster}
            aria-label={`View readiness evaluation for ${name}`}
          >
            {name}
          </Link>
        </Typography>
      </Tooltip>
      {canViewNode && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25 }}>
          <Link
            routeName="node"
            params={{ name: targetNode }}
            activeCluster={cluster}
            aria-label={`View Kubernetes node ${targetNode}`}
          >
            View Node ({targetNode})
          </Link>
        </Typography>
      )}
    </Box>
  );
}

/**
 * Cluster-level list view component displaying all NodeReadinessEvaluation custom resources.
 * Renders a canonical Headlamp ResourceListView table showing node name, overall readiness state,
 * rule satisfaction ratio, and creation age, conforming to Design Doc §5.4.
 *
 * @returns Rendered JSX ResourceListView component.
 */
export default function EvaluationList() {
  const listResult = NodeReadinessEvaluation.useList();
  const {
    items: evaluations,
    errors: evaluationsErrors,
    isLoading,
    hasAnyClusterSuccess,
  } = normalizeListResult<NodeReadinessEvaluation>(listResult);
  const throttledEvaluations = useThrottle(evaluations, 1000);

  const clusters = useMemo(
    () =>
      Array.isArray(throttledEvaluations) ? throttledEvaluations.map(item => item.cluster) : [],
    [throttledEvaluations]
  );
  const nodeAuth = useCanGetNodes(clusters);

  const columns = useMemo(
    () => [
      {
        id: 'name',
        label: 'Name',
        getValue: (evalItem: NodeReadinessEvaluation) => evalItem.metadata?.name || '',
        render: (evalItem: NodeReadinessEvaluation) => (
          <EvaluationNameCell evalItem={evalItem} nodeAuth={nodeAuth} />
        ),
      },
      {
        id: 'state',
        label: 'State',
        filterVariant: 'select' as const,
        filterSelectOptions: [
          { label: 'Available', value: 'Available' },
          { label: 'NotAvailable', value: 'NotAvailable' },
          { label: 'Pending', value: 'Pending' },
        ],
        getValue: (evalItem: NodeReadinessEvaluation) => evalItem.state || 'Pending',
        render: (evalItem: NodeReadinessEvaluation) => {
          const stateInfo = getEvaluationStateInfo(evalItem.state);
          return <StatusLabel status={stateInfo.severity}>{stateInfo.label}</StatusLabel>;
        },
      },
      {
        id: 'rulesStatus',
        label: 'Rules Status',
        filterVariant: 'select' as const,
        filterSelectOptions: [
          { label: 'OK (All Satisfied)', value: 'OK' },
          { label: 'Not Ready', value: 'Not Ready' },
          { label: 'No Rules Applicable', value: 'No Rules Applicable' },
          { label: 'Pending', value: 'Pending' },
        ],
        getValue: (evalItem: NodeReadinessEvaluation) => {
          const summary = getCachedEvaluationSummary(evalItem);
          if (summary.isPending) return 'Pending';
          if (summary.total === 0) return 'No Rules Applicable';
          return summary.satisfied === summary.total ? 'OK' : 'Not Ready';
        },
        render: (evalItem: NodeReadinessEvaluation) => {
          const summary = getCachedEvaluationSummary(evalItem);
          return <StatusLabel status={summary.statusSeverity}>{summary.statusLabel}</StatusLabel>;
        },
      },
      {
        id: 'activeTaints',
        label: 'Active Taints',
        getValue: (evalItem: NodeReadinessEvaluation) => {
          const activeTaints = getCachedActiveTaints(evalItem);
          return activeTaints.length > 0 ? activeTaints.join(', ') : 'None';
        },
        render: (evalItem: NodeReadinessEvaluation) => (
          <ActiveTaintChips
            taints={getCachedActiveTaints(evalItem)}
            maxVisible={2}
            fontWeight={500}
            emptyFallback={
              <Typography variant="body2" color="text.secondary">
                None
              </Typography>
            }
          />
        ),
      },
      'age' as const,
    ],
    [nodeAuth]
  );

  const crdErrorState = resolveCrdErrorState(
    evaluationsErrors,
    {
      resourceName: 'NodeReadinessEvaluation',
      forbiddenTitle: 'Permission Denied: Cannot Read Node Readiness Evaluations',
      forbiddenDescription:
        'Your Kubernetes user or service account lacks read permissions for readiness.node.x-k8s.io/nodereadinessevaluations.',
      mixedTitle: 'Node Readiness Evaluations Unavailable',
      mixedDescription:
        'Selected clusters either lack NodeReadinessEvaluation CRDs or your user lacks read permissions for readiness.node.x-k8s.io/nodereadinessevaluations.',
      notFoundTitle: 'NodeReadinessEvaluation CRD Not Installed',
      notFoundDescription:
        'NodeReadinessEvaluation CRDs are not installed on this cluster. This feature requires a release of Node Readiness Controller with NRE support enabled (v0.7.0+).',
    },
    { isLoading, hasAnyClusterSuccess }
  );

  if (crdErrorState) {
    return (
      <SectionBox title="Node Readiness Evaluations">
        <CrdNotInstalled
          isForbidden={crdErrorState.isForbidden}
          resourceName="NodeReadinessEvaluation"
          title={crdErrorState.title}
          description={crdErrorState.description}
        />
      </SectionBox>
    );
  }

  return (
    <ResourceListView
      title="Node Readiness Evaluations"
      data={throttledEvaluations}
      errors={evaluationsErrors}
      id="nrc-node-evaluations"
      headerProps={{ titleSideActions: [] }}
      enableRowActions={false}
      enableRowSelection={false}
      columns={columns}
    />
  );
}
