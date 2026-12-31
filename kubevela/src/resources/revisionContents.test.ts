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

import { describe, expect, it } from 'vitest';
import type { KubeVelaApplicationRevision } from './revisionChanges';
import { getRevisionFields } from './revisionContents';

const FIELDS = {
  application: { spec: { components: [{ name: 'web', type: 'webservice' }] } },
  traitDefinitions: { scaler: {} },
};

function makeRevision(spec: KubeVelaApplicationRevision['spec']): KubeVelaApplicationRevision {
  return {
    apiVersion: 'core.oam.dev/v1beta1',
    kind: 'ApplicationRevision',
    metadata: { name: 'shop-v1', namespace: 'demo', uid: '1', creationTimestamp: '' },
    spec,
  } as KubeVelaApplicationRevision;
}

describe('getRevisionFields', () => {
  it('returns the fields of an uncompressed revision', async () => {
    expect(await getRevisionFields(makeRevision(FIELDS))).toEqual(FIELDS);
  });

  it('decodes a zstd compressed revision', async () => {
    const revision = makeRevision({
      application: {},
      compression: {
        type: 'zstd',
        data: 'KLUv/SBtxQIAogUSFqAnbWTzbyMgZOdTpIhlV0sCDB5VfQi7e4jNCapMOyMcoEZGPXYF65cVzBMP6uHBDSZ+QecTIE69X8GiVB3Th/iKKZURiOQTBABLhEgKYQwz81nlDg==',
      },
    });
    expect(await getRevisionFields(revision)).toEqual(FIELDS);
  });

  it('decodes a gzip compressed revision', async () => {
    const revision = makeRevision({
      compression: {
        type: 'gzip',
        data: 'H4sIAAAAAAAA/y2MSwqAMAwF7/LWnqBrbyEuYogQ0DS0RZGSu/vB1bx5i+kg902ZmmZD6qgu/JLz7tnEWkWaOox2QcIpCwa0y3+pUg5lQcwRz19I2yirmr65+vWYNinPiogbglZQq20AAAA=',
      },
    });
    expect(await getRevisionFields(revision)).toEqual(FIELDS);
  });

  it('rejects an unknown compression type', async () => {
    await expect(
      getRevisionFields(makeRevision({ compression: { type: 'lz4', data: 'AAAA' } }))
    ).rejects.toThrow('Unsupported compression type: lz4');
  });
});
