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

import { K8s } from '@kinvolk/headlamp-plugin/lib';
import { Link, NameValueTable } from '@kinvolk/headlamp-plugin/lib/components/common';
import { AuthTargetRef } from '../../resources/authentication';

/** The kinds of object a KEDA authentication `*TargetRef` list can point at. */
export type AuthTargetRefKind = 'Secret' | 'ConfigMap';

/**
 * The spec keys of a (Cluster)TriggerAuthentication that hold a list of
 * `{ parameter, name, key }` references, and the kind of object each one refers to.
 */
export const AUTH_TARGET_REF_KINDS: Record<string, AuthTargetRefKind> = {
  secretTargetRef: 'Secret',
  configMapTargetRef: 'ConfigMap',
};

/** The kind of object the `*TargetRef` list under the spec key `key` refers to, if it is one. */
export function getAuthTargetRefKind(key: string): AuthTargetRefKind | undefined {
  return Object.prototype.hasOwnProperty.call(AUTH_TARGET_REF_KINDS, key)
    ? AUTH_TARGET_REF_KINDS[key]
    : undefined;
}

/** Whether `value` has the `{ parameter, name, key }` shape of an `AuthTargetRef`. */
export function isAuthTargetRef(value: any): value is AuthTargetRef {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof value.parameter === 'string' &&
    typeof value.name === 'string' &&
    typeof value.key === 'string'
  );
}

export interface AuthTargetRefTablesProps {
  /** The references to show, one table each. */
  refs: AuthTargetRef[];
  /** Whether the references point at Secrets or at ConfigMaps. */
  kind: AuthTargetRefKind;
  /**
   * The namespace the referenced objects live in. Leave it out when it is not known, for example
   * on a ClusterTriggerAuthentication, and the name is shown as plain text instead of a link.
   */
  namespace?: string;
}

/**
 * Shows each reference of a `secretTargetRef` or `configMapTargetRef` list, linking its name to
 * the Secret or ConfigMap it refers to when the namespace is known.
 *
 * A ClusterTriggerAuthentication has no namespace of its own. KEDA reads the objects it
 * references from its cluster object namespace (the `KEDA_CLUSTER_OBJECT_NAMESPACE` environment
 * variable of the keda-operator, by default the namespace KEDA runs in), which Headlamp cannot
 * know. A link would point at the wrong object or at none, so the name is plain text there.
 */
export function AuthTargetRefTables({ refs, kind, namespace }: AuthTargetRefTablesProps) {
  return (
    <>
      {refs.map((item, index) => (
        <NameValueTable
          key={index}
          rows={[
            { name: 'parameter', value: item.parameter },
            {
              name: 'name',
              value: namespace ? (
                <Link
                  routeName={K8s.ResourceClasses[kind].kind}
                  params={{ name: item.name, namespace }}
                >
                  {item.name}
                </Link>
              ) : (
                item.name
              ),
            },
            { name: 'key', value: item.key },
          ]}
        />
      ))}
    </>
  );
}
