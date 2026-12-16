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

import { ApiProxy } from '@kinvolk/headlamp-plugin/lib';
import React from 'react';

export interface ResourceAttributes {
  group?: string;
  version?: string;
  resource: string;
  subresource?: string;
  verb: string;
  namespace?: string;
}

export interface UseSubjectAccessReviewOptions {
  user: string;
  resourceAttributes: ResourceAttributes;
  cluster?: string;
}

export interface SubjectAccessReviewResult {
  allowed: boolean | null;
  reason: string;
  isLoading: boolean;
  error: string;
}

export function useSubjectAccessReview({
  user,
  resourceAttributes,
  cluster,
}: UseSubjectAccessReviewOptions): SubjectAccessReviewResult {
  const [allowed, setAllowed] = React.useState<boolean | null>(null);
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState('');
  const [isLoading, setIsLoading] = React.useState(false);
  const requestIdRef = React.useRef(0);

  React.useEffect(() => {
    const requestId = ++requestIdRef.current;

    setAllowed(null);
    setReason('');
    setError('');

    if (!user) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    ApiProxy.clusterRequest(
      '/apis/authorization.k8s.io/v1/subjectaccessreviews',
      {
        method: 'POST',
        cluster,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          kind: 'SubjectAccessReview',
          apiVersion: 'authorization.k8s.io/v1',
          spec: {
            user,
            resourceAttributes,
          },
        }),
      },
      undefined
    )
      .then(response => {
        if (requestId !== requestIdRef.current) {
          return;
        }
        setAllowed(response?.status?.allowed ?? false);
        setReason(response?.status?.reason ?? response?.status?.evaluationError ?? '');
      })
      .catch(err => {
        if (requestId !== requestIdRef.current) {
          return;
        }
        setAllowed(null);
        setError(err?.message ?? 'Unable to verify permission.');
      })
      .finally(() => {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      });
  }, [cluster, resourceAttributes, user]);

  return { allowed, reason, isLoading, error };
}
