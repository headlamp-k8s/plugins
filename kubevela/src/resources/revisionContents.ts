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

import { decompress } from 'fzstd';
import type { KubeVelaApplicationRevision, RevisionFields } from './revisionChanges';

/**
 * Decodes a base64 string into bytes.
 *
 * @param data - The base64 data.
 * @returns The decoded bytes.
 */
function base64ToBytes(data: string): Uint8Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decompresses gzip data with the browser's DecompressionStream.
 *
 * @param bytes - The gzip-compressed bytes.
 * @returns The decompressed bytes.
 */
async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const input = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  const reader = input.pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks: Uint8Array[] = [];
  for (let result = await reader.read(); !result.done; result = await reader.read()) {
    chunks.push(result.value);
  }
  const output = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

/**
 * Returns the contents of an ApplicationRevision spec. KubeVela 1.12 stores
 * revisions compressed by default (`spec.compression` with base64 `data`),
 * so zstd and gzip data is decoded here; an uncompressed spec is returned
 * as is.
 *
 * @param revision - The ApplicationRevision to read.
 * @returns The spec fields: application, and the definitions it used.
 * @throws If the compression type is not zstd or gzip, or the data cannot
 *   be decoded.
 * @see https://github.com/kubevela/kubevela/blob/master/apis/core.oam.dev/v1beta1/applicationrevision_types.go
 */
export async function getRevisionFields(
  revision: KubeVelaApplicationRevision
): Promise<RevisionFields> {
  const { compression, ...fields } = revision.spec ?? {};
  if (!compression?.type || !compression.data) {
    return fields;
  }

  const bytes = base64ToBytes(compression.data);
  let decoded: Uint8Array;
  switch (compression.type) {
    case 'zstd':
      decoded = decompress(bytes);
      break;
    case 'gzip':
      decoded = await gunzip(bytes);
      break;
    default:
      throw new Error(`Unsupported compression type: ${compression.type}`);
  }
  return JSON.parse(new TextDecoder().decode(decoded));
}
