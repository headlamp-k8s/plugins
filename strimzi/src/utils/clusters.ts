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

export type KafkaClusterRef = { metadata: { namespace?: string; name: string } };

// useList returns null while the query is loading, so every caller must
// tolerate a null cluster list.

/** Unique, sorted namespaces that contain at least one Kafka cluster. */
export function clusterNamespaces(clusters: KafkaClusterRef[] | null): string[] {
  const namespaces = (clusters ?? [])
    .map(cluster => cluster.metadata.namespace)
    .filter((namespace): namespace is string => Boolean(namespace));
  return [...new Set(namespaces)].sort();
}

/** Sorted names of the Kafka clusters that live in the given namespace. */
export function clusterNamesInNamespace(
  clusters: KafkaClusterRef[] | null,
  namespace: string
): string[] {
  if (!namespace) return [];
  return (clusters ?? [])
    .filter(cluster => cluster.metadata.namespace === namespace)
    .map(cluster => cluster.metadata.name)
    .sort();
}
