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

import { K8s, Router } from '@kinvolk/headlamp-plugin/lib';
import {
  EmptyContent,
  PageGrid,
  SectionBox,
  StatusLabel,
  useThrottle,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box, CircularProgress, Typography } from '@mui/material';
import React, { useMemo } from 'react';
import { useHistory } from 'react-router-dom';
import { CrdNotInstalled } from './components/common';
import { MetricCardsGrid, RulesAttentionSection, StatusHeader } from './components/landing';
import { NodeReadinessRule } from './resources';
import {
  getControllerHealth,
  getRuleStats,
  isForbiddenError,
  isNotFoundError,
  isRulePendingSync,
  nrcRouteNames,
  nrcRoutePaths,
} from './utils';

/**
 * Landing Page component providing fleet-wide overview cards and health orientation.
 * Displays high-level summary cards for Total Rules, Rules with Taints Present,
 * Rules with Evaluation Errors, and Rules Pending Sync, as well as a list of rules needing attention.
 *
 * @returns Rendered JSX LandingPage component.
 */
export default function LandingPage() {
  const [rawRules, rulesError] = NodeReadinessRule.useList();
  const rules = useThrottle(rawRules, 1000);

  // 1. Primary controller health check: Query the leader election Lease object
  // directly by name (`ba65f13e.readiness.node.x-k8s.io`, defined in cmd/main.go upstream).
  // Using a fieldSelector allows a single targeted query across namespaces without fetching
  // unrelated cluster leases, verifying active heartbeat renewals against lease duration.
  const [leases, leaseError] = K8s.ResourceClasses.Lease.useList({
    fieldSelector: 'metadata.name=ba65f13e.readiness.node.x-k8s.io',
  });

  // 2. Fallback controller health check: Query deployments matching standard NRC app labels
  // (`app.kubernetes.io/name in (...)`) used when RBAC restricts reading the leader lease.
  // Using a labelSelector ensures we only retrieve potential controller deployments across
  // all namespaces rather than listing every cluster deployment. The returned deployments
  // undergo client-side container image and command verification in getControllerHealth
  // before checking replica readiness.
  const [deployments, deploymentError] = K8s.ResourceClasses.Deployment.useList({
    labelSelector:
      'app.kubernetes.io/name in (node-readiness-controller,nrrcontroller,nrr-controller-manager)',
  });
  const history = useHistory();

  // Periodically refresh current timestamp so lease expiry is re-evaluated even when watch streams are idle
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  // When Headlamp is restricted to specific allowed namespaces, namespaced useList queries
  // cannot inspect cluster-wide controller leases/deployments and return empty [] without error.
  // In that scenario, omit the controller badge to avoid falsely displaying "Not Detected".
  const hasRestrictedNamespaces = (K8s.cluster?.getAllowedNamespaces?.()?.length ?? 0) > 0;

  const controllerHealth = getControllerHealth({
    leases,
    leaseError,
    deployments,
    deploymentError,
    now,
    hasRestrictedNamespaces,
  });

  const {
    totalRules,
    rulesWithTaintsPresent,
    rulesWithEvaluationErrors,
    pendingSyncRules,
    rulesNeedingAttention,
  } = useMemo(() => {
    if (!rules) {
      return {
        totalRules: 0,
        rulesWithTaintsPresent: 0,
        rulesWithEvaluationErrors: 0,
        pendingSyncRules: 0,
        rulesNeedingAttention: [] as NonNullable<typeof rules>,
      };
    }

    let taintCount = 0;
    let errorCount = 0;
    let pendingCount = 0;
    const attention: NonNullable<typeof rules> = [];

    for (const rule of rules) {
      const stats = getRuleStats(rule);
      const hasTaintPresent =
        !stats.isDryRun && typeof stats.unsatisfied === 'number' && stats.unsatisfied > 0;
      const hasEvaluationErrors = stats.failed > 0;
      const pendingSync = isRulePendingSync(rule);

      if (hasTaintPresent) taintCount += 1;
      if (hasEvaluationErrors) errorCount += 1;
      if (pendingSync) pendingCount += 1;
      if (hasEvaluationErrors || hasTaintPresent || pendingSync) {
        attention.push(rule);
      }
    }

    return {
      totalRules: rules.length,
      rulesWithTaintsPresent: taintCount,
      rulesWithEvaluationErrors: errorCount,
      pendingSyncRules: pendingCount,
      rulesNeedingAttention: attention,
    };
  }, [rules]);

  if (rulesError) {
    const isForbidden = isForbiddenError(rulesError);
    const isNotFound = isNotFoundError(rulesError);

    if (!isForbidden && !isNotFound) {
      return (
        <PageGrid>
          <SectionBox title="Node Readiness Controller">
            <Box mb={3} display="flex" alignItems="center" gap={1.5}>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  fontSize: '0.75rem',
                }}
              >
                API Status:
              </Typography>
              <StatusLabel status="error">API Unavailable</StatusLabel>
            </Box>
            <Box m={4}>
              <EmptyContent color="error">
                <Typography variant="h6">Unable to load Node Readiness Rules</Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  {String(
                    (rulesError as any)?.message ||
                      'The request failed. Please check your connection and try again.'
                  )}
                </Typography>
              </EmptyContent>
            </Box>
          </SectionBox>
        </PageGrid>
      );
    }

    return (
      <PageGrid>
        <SectionBox title="Node Readiness Controller">
          <Box mb={2} display="flex" alignItems="center" gap={1.5}>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
                fontSize: '0.75rem',
              }}
            >
              API Status:
            </Typography>
            <StatusLabel status={isForbidden ? 'warning' : 'error'}>
              {isForbidden ? 'Permission Denied' : 'Not Installed'}
            </StatusLabel>
          </Box>
          <CrdNotInstalled
            isForbidden={isForbidden}
            title={
              isForbidden
                ? 'Permission Denied: Cannot Read Node Readiness Rules'
                : 'Node Readiness Controller CRDs not installed'
            }
            description={
              isForbidden
                ? 'Your Kubernetes user or service account lacks read permissions for readiness.node.x-k8s.io/nodereadinessrules.'
                : 'Please refer to the Node Readiness Controller installation documentation to set up CRDs.'
            }
          />
        </SectionBox>
      </PageGrid>
    );
  }

  if (rules === null) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="50vh">
        <CircularProgress />
        <Typography variant="h6" sx={{ ml: 2, color: 'text.secondary' }}>
          Loading Node Readiness Rules...
        </Typography>
      </Box>
    );
  }

  const handleExploreRules = () => {
    try {
      const url = Router?.createRouteURL?.(nrcRouteNames.rulesList);
      if (url) {
        history.push(url);
        return;
      }
    } catch {
      // fallback
    }
    history.push(nrcRoutePaths.rulesList);
  };

  const handleRuleClick = (ruleName: string) => {
    try {
      const url = Router?.createRouteURL?.(nrcRouteNames.ruleDetail, { name: ruleName });
      if (url) {
        history.push(url);
        return;
      }
    } catch {
      // fallback
    }
    history.push(`/nrc/rules/${encodeURIComponent(ruleName)}`);
  };

  return (
    <PageGrid>
      <SectionBox title="Node Readiness Controller">
        <StatusHeader
          totalRules={totalRules}
          controllerHealth={controllerHealth}
          onExploreRules={handleExploreRules}
        />

        <MetricCardsGrid
          totalRules={totalRules}
          rulesWithTaintsPresent={rulesWithTaintsPresent}
          rulesWithEvaluationErrors={rulesWithEvaluationErrors}
          pendingSyncRules={pendingSyncRules}
          onCardClick={handleExploreRules}
        />

        <RulesAttentionSection
          totalRules={totalRules}
          rulesNeedingAttention={rulesNeedingAttention}
          onRuleClick={handleRuleClick}
        />
      </SectionBox>
    </PageGrid>
  );
}
