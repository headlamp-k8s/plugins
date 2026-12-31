/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { describe, expect, it } from 'vitest';
import { buildKServiceBaseObject } from './kserviceBaseObject';

const VISIBILITY_LABEL = 'networking.knative.dev/visibility';

const genericBaseObject = {
  apiVersion: 'serving.knative.dev/v1',
  kind: 'Service',
  metadata: { name: '', uid: '', creationTimestamp: '' },
};

describe('buildKServiceBaseObject', () => {
  it('keeps the apiVersion and kind of the generic base object', () => {
    const sample = buildKServiceBaseObject(genericBaseObject);

    expect(sample.apiVersion).toBe('serving.knative.dev/v1');
    expect(sample.kind).toBe('Service');
  });

  it('puts the cluster-local visibility label on the Service, where Knative reads it', () => {
    const sample = buildKServiceBaseObject(genericBaseObject);

    expect(sample.metadata.labels?.[VISIBILITY_LABEL]).toBe('cluster-local');
    expect(sample.spec.template.metadata?.labels?.[VISIBILITY_LABEL]).toBeUndefined();
  });

  it('leaves out pod fields that Knative rejects unless a feature flag is on', () => {
    const { spec } = buildKServiceBaseObject(genericBaseObject).spec.template;

    expect(spec).not.toHaveProperty('nodeSelector');
    expect(spec).not.toHaveProperty('topologySpreadConstraints');
  });
});
