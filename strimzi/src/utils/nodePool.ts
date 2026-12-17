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
 * Storage block of a KafkaNodePool. `jbod` holds a list of volumes,
 * the other types describe a single volume.
 * @see https://strimzi.io/docs/operators/latest/full/configuring.html#type-JbodStorage-reference
 */
export interface NodePoolStorage {
  type: string;
  size?: string;
  sizeLimit?: string;
  class?: string;
  deleteClaim?: boolean;
  volumes?: NodePoolVolume[];
}

export interface NodePoolVolume {
  id?: number;
  type: string;
  size?: string;
  sizeLimit?: string;
  class?: string;
  deleteClaim?: boolean;
  kraftMetadata?: string;
}

/** Size of a volume: `size` for persistent claims, `sizeLimit` for ephemeral volumes. */
export function volumeSize(volume: { size?: string; sizeLimit?: string }): string | undefined {
  return volume.size ?? volume.sizeLimit;
}

function volumeSummary(volume: { type: string; size?: string; sizeLimit?: string }): string {
  const name = volume.type === 'persistent-claim' ? 'persistent' : volume.type;
  const size = volumeSize(volume);
  return size ? `${name} ${size}` : name;
}

/** Short text for the storage of a pool, for example "jbod: persistent 100Gi, persistent 50Gi". */
export function storageSummary(storage: NodePoolStorage | undefined): string {
  if (!storage?.type) return '-';
  if (storage.type === 'jbod') {
    const volumes = storage.volumes ?? [];
    if (volumes.length === 0) return 'jbod';
    return `jbod: ${volumes.map(volumeSummary).join(', ')}`;
  }
  return volumeSummary(storage);
}

/** The volumes of a pool as table rows. A non-jbod storage is one volume. */
export function storageVolumes(storage: NodePoolStorage | undefined): NodePoolVolume[] {
  if (!storage?.type) return [];
  if (storage.type === 'jbod') return storage.volumes ?? [];
  const { type, size, sizeLimit, class: storageClass, deleteClaim } = storage;
  return [{ type, size, sizeLimit, class: storageClass, deleteClaim }];
}

/** Node IDs sorted and folded into ranges, for example [0, 1, 2, 5] becomes "0-2, 5". */
export function formatNodeIds(nodeIds: number[] | undefined): string {
  if (!nodeIds || nodeIds.length === 0) return '-';
  const sorted = [...new Set(nodeIds)].sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const id of sorted.slice(1)) {
    if (id === prev + 1) {
      prev = id;
      continue;
    }
    ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = id;
    prev = id;
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(', ');
}

/** Replicas text for a Kafka cluster. Clusters built from node pools have no broker count of their own. */
export function kafkaReplicasText(
  zookeeper: number | undefined,
  kafka: number | undefined,
  nodePools: number
): string {
  if (zookeeper !== undefined) return `${zookeeper} Zookeeper / ${kafka ?? 'N/A'} Kafka`;
  if (kafka !== undefined) return String(kafka);
  if (nodePools > 0) return nodePools === 1 ? '1 node pool' : `${nodePools} node pools`;
  return 'N/A';
}
