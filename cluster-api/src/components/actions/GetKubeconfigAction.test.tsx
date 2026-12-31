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

import { Headlamp } from '@kinvolk/headlamp-plugin/lib';
import Secret from '@kinvolk/headlamp-plugin/lib/K8s/secret';
import { fireEvent, render, screen } from '@testing-library/react';
import { SnackbarProvider } from 'notistack';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cluster } from '../../resources/cluster';
import { GetKubeconfigAction } from './index';

const kubeconfig = `apiVersion: v1
kind: Config
clusters:
- name: workload
  cluster:
    server: https://workload.example.com:6443
users:
- name: workload-admin
  user:
    token: test-token
contexts:
- name: workload-admin@workload
  context:
    cluster: workload
    user: workload-admin
    namespace: "développement"
current-context: workload-admin@workload
`;

function toBase64(value: string) {
  return Buffer.from(value, 'utf-8').toString('base64');
}

function connect(secretValue: string) {
  vi.spyOn(Secret, 'useGet').mockReturnValue({
    data: { jsonData: { data: { value: secretValue } } },
    error: null,
    isLoading: false,
  } as any);
  const cluster = { metadata: { name: 'workload', namespace: 'default' }, spec: {} };
  render(
    <SnackbarProvider>
      <GetKubeconfigAction resource={cluster as unknown as Cluster} />
    </SnackbarProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Connect Cluster' }));
}

describe('GetKubeconfigAction', () => {
  const setCluster = vi.spyOn(Headlamp, 'setCluster');

  beforeEach(() => {
    setCluster.mockResolvedValue({ clusters: [{ name: 'workload' }] });
  });

  afterEach(() => {
    setCluster.mockReset();
  });

  it('passes the kubeconfig to Headlamp as base64', async () => {
    connect(toBase64(kubeconfig));

    await screen.findByText('Cluster connected successfully');
    expect(setCluster).toHaveBeenCalledTimes(1);
    const passed = setCluster.mock.calls[0][0].kubeconfig ?? '';
    expect(Buffer.from(passed, 'base64').toString('utf-8')).toBe(kubeconfig);
  });

  // Headlamp stores the value before validating it, so a bad one must never reach setCluster.
  it.each([
    ['is not base64', kubeconfig],
    ['is not YAML', toBase64('contexts: [')],
    ['is not UTF-8', Buffer.from([0xff, 0xfe, 0x80]).toString('base64')],
    ['is encoded twice', toBase64(toBase64(kubeconfig))],
    ['has no contexts', toBase64('apiVersion: v1\nkind: Config\n')],
    ['has an incomplete context', toBase64('contexts:\n- name: workload\n')],
  ])('shows an error and stores nothing when the Secret value %s', async (_, value) => {
    connect(value);

    await screen.findByText(
      'Failed to connect: Secret "workload-kubeconfig" does not contain a valid kubeconfig'
    );
    expect(setCluster).not.toHaveBeenCalled();
  });

  // Headlamp.setCluster logs failures and resolves to undefined in some Headlamp versions.
  it('shows an error when Headlamp does not add the cluster', async () => {
    setCluster.mockResolvedValue(undefined);
    connect(toBase64(kubeconfig));

    await screen.findByText(/^Failed to connect: /);
    expect(screen.queryByText('Cluster connected successfully')).toBeNull();
  });
});
