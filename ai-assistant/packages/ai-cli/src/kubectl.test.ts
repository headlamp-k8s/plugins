/*
 * Copyright 2025 The Kubernetes Authors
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

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ execFileSync: vi.fn() }));
vi.mock('child_process', () => ({ execFileSync: mocks.execFileSync }));

import { buildKubectlArgs, createKubectlTool, shouldRetryPatchAsMerge } from './kubectl.js';

describe('createKubectlTool', () => {
  it('returns a tool with the correct name and schema', () => {
    const tool = createKubectlTool();
    expect(tool.name).toBe('kubernetes_api_request');
    expect(tool.description).toContain('Kubernetes API');
  });

  it('defaults to read-only mode', () => {
    const tool = createKubectlTool();
    expect(tool.description).toContain('Only GET is supported');
    expect(tool.description).not.toContain('delete');
  });

  it('allows mutations when readOnly is false', () => {
    const tool = createKubectlTool({ readOnly: false });
    expect(tool.description).toContain('DELETE');
    expect(tool.description).toContain('POST');
  });
});

describe('buildKubectlArgs', () => {
  it('GET produces kubectl get --raw <url>', () => {
    const result = buildKubectlArgs('/api/v1/pods', 'GET');
    expect(result.args).toEqual(['get', '--raw', '/api/v1/pods']);
    expect(result.input).toBeUndefined();
  });

  it('GET is case-insensitive', () => {
    const result = buildKubectlArgs('/api/v1/pods', 'get');
    expect(result.args).toEqual(['get', '--raw', '/api/v1/pods']);
  });

  it('allows query parameters for label selectors and field selectors', () => {
    const url =
      '/api/v1/namespaces/default/pods?labelSelector=app=nginx&fieldSelector=status.phase=Running';
    const result = buildKubectlArgs(url, 'GET');
    expect(result.args).toEqual(['get', '--raw', url]);
  });

  it('allows pagination and limit query parameters', () => {
    const url = '/api/v1/pods?limit=100&continue=eyJhbGciOiJSUzI1NiIsImtpZCI6IiJ9';
    const result = buildKubectlArgs(url, 'GET');
    expect(result.args).toEqual(['get', '--raw', url]);
  });

  it('allows URL-encoded query parameters and set-based selectors', () => {
    const url = '/api/v1/pods?labelSelector=tier+in+(frontend,backend),!deprecated';
    const result = buildKubectlArgs(url, 'GET');
    expect(result.args).toEqual(['get', '--raw', url]);
  });

  it('POST produces kubectl create --raw with stdin', () => {
    const body = '{"apiVersion":"v1","kind":"Pod"}';
    const result = buildKubectlArgs('/api/v1/namespaces/default/pods', 'POST', body);
    expect(result.args).toEqual(['create', '--raw', '/api/v1/namespaces/default/pods', '-f', '-']);
    expect(result.input).toBe(body);
  });

  it('PUT produces kubectl replace --raw with stdin', () => {
    const body = '{"spec":{"replicas":3}}';
    const result = buildKubectlArgs('/api/v1/namespaces/default/deployments/app', 'PUT', body);
    expect(result.args).toEqual([
      'replace',
      '--raw',
      '/api/v1/namespaces/default/deployments/app',
      '-f',
      '-',
    ]);
    expect(result.input).toBe(body);
  });

  it('DELETE produces kubectl delete --raw without stdin', () => {
    const result = buildKubectlArgs('/api/v1/namespaces/default/pods/my-pod', 'DELETE');
    expect(result.args).toEqual(['delete', '--raw', '/api/v1/namespaces/default/pods/my-pod']);
    expect(result.input).toBeUndefined();
  });

  it('PATCH produces kubectl patch with resource, name, namespace and a strategic patch', () => {
    const body = '{"metadata":{"labels":{"env":"prod"}}}';
    const result = buildKubectlArgs('/api/v1/namespaces/default/pods/my-pod', 'PATCH', body);
    expect(result.args).toEqual([
      'patch',
      'pods',
      'my-pod',
      '--namespace',
      'default',
      '--type',
      'strategic',
      '--patch-file',
      '/dev/stdin',
      '-o',
      'json',
    ]);
    expect(result.args).not.toContain('--raw');
    expect(result.args).not.toContain(body);
    expect(result.input).toBeUndefined();
  });

  it('PATCH can request a merge patch', () => {
    const result = buildKubectlArgs(
      '/api/v1/nodes/node-1',
      'PATCH',
      '{"spec":{}}',
      undefined,
      'merge'
    );
    expect(result.args).toEqual([
      'patch',
      'nodes',
      'node-1',
      '--type',
      'merge',
      '--patch-file',
      '/dev/stdin',
      '-o',
      'json',
    ]);
  });

  it('PATCH maps grouped API paths to resource.version.group', () => {
    const result = buildKubectlArgs(
      '/apis/apps/v1/namespaces/default/deployments/web/scale',
      'PATCH',
      '{"spec":{"replicas":3}}'
    );
    expect(result.args).toEqual([
      'patch',
      'deployments.v1.apps',
      'web',
      '--namespace',
      'default',
      '--subresource',
      'scale',
      '--type',
      'strategic',
      '--patch-file',
      '/dev/stdin',
      '-o',
      'json',
    ]);
  });

  it('PATCH treats /namespaces/<name> as the Namespace object, not a namespace scope', () => {
    const result = buildKubectlArgs('/api/v1/namespaces/staging', 'PATCH', '{"metadata":{}}');
    expect(result.args.slice(0, 3)).toEqual(['patch', 'namespaces', 'staging']);
    expect(result.args).not.toContain('--namespace');
  });

  it('PATCH supports status subresource on a Namespace', () => {
    const result = buildKubectlArgs('/api/v1/namespaces/staging/status', 'PATCH', '{"status":{}}');
    expect(result.args.slice(0, 3)).toEqual(['patch', 'namespaces', 'staging']);
    expect(result.args).toContain('--subresource');
  });

  it('PATCH accepts RBAC names containing @ and dots', () => {
    const result = buildKubectlArgs(
      '/apis/rbac.authorization.k8s.io/v1/clusterrolebindings/alice@example.com',
      'PATCH',
      '{"metadata":{}}'
    );
    expect(result.args).toContain('alice@example.com');
  });

  it.each([
    ['/api/v1/pods', 'must identify a single object'],
    ['/api/v1/pods/web', 'explicit /namespaces/<namespace>/ segment'],
    ['/api/v1/namespaces/default/pods', 'must identify a single object'],
    [
      '/apis/apps/v1/namespaces/default/deployments/web/scale/extra',
      'must identify a single object',
    ],
    ['/healthz/ping', 'expected /api/<version>'],
    ['/api/v1/namespaces/default/pods/--all', 'unsupported segment'],
    ['/api/v1/namespaces/-n/pods/web', 'unsupported segment'],
  ])('PATCH rejects invalid target %s', (url, message) => {
    expect(() => buildKubectlArgs(url, 'PATCH', '{"a":1}')).toThrow(message);
  });

  it('PATCH rejects query strings', () => {
    expect(() =>
      buildKubectlArgs('/api/v1/namespaces/default/pods/p?dryRun=All', 'PATCH', '{"a":1}')
    ).toThrow('must not include a query string');
  });

  it('PATCH requires a valid JSON body', () => {
    const url = '/api/v1/namespaces/default/pods/p';
    expect(() => buildKubectlArgs(url, 'PATCH')).toThrow('requires a JSON patch body');
    expect(() => buildKubectlArgs(url, 'PATCH', '  ')).toThrow('requires a JSON patch body');
    expect(() => buildKubectlArgs(url, 'PATCH', '{not json')).toThrow('must be valid JSON');
  });

  it('throws on unsupported method', () => {
    expect(() => buildKubectlArgs('/api/v1/pods', 'OPTIONS')).toThrow(
      'Method OPTIONS is not allowed'
    );
  });

  it('rejects URLs that do not start with /', () => {
    expect(() => buildKubectlArgs('--kubeconfig=/tmp/evil', 'GET')).toThrow(
      'Invalid API path: must start with "/"'
    );
  });

  it('rejects relative paths', () => {
    expect(() => buildKubectlArgs('api/v1/pods', 'GET')).toThrow(
      'Invalid API path: must start with "/"'
    );
  });

  it('rejects paths with newlines or control characters', () => {
    expect(() => buildKubectlArgs('/api/v1/pods\n--kubeconfig=/tmp/evil', 'GET')).toThrow(
      'contains disallowed characters'
    );
  });

  it('rejects paths with shell metacharacters', () => {
    expect(() => buildKubectlArgs('/api/v1/pods;echo hacked', 'GET')).toThrow(
      'contains disallowed characters'
    );
  });

  it('rejects query strings containing dangerous shell characters', () => {
    expect(() => buildKubectlArgs('/api/v1/pods?filter=x;rm -rf /', 'GET')).toThrow(
      'contains disallowed characters'
    );
    expect(() => buildKubectlArgs('/api/v1/pods?filter=`whoami`', 'GET')).toThrow(
      'contains disallowed characters'
    );
    expect(() => buildKubectlArgs('/api/v1/pods?filter=$PATH', 'GET')).toThrow(
      'contains disallowed characters'
    );
  });
});

describe('buildKubectlArgs read-only enforcement', () => {
  const readOnlyMethods = new Set(['GET']);

  it('allows GET in read-only mode', () => {
    const result = buildKubectlArgs('/api/v1/pods', 'GET', undefined, readOnlyMethods);
    expect(result.args).toEqual(['get', '--raw', '/api/v1/pods']);
  });

  it.each(['POST', 'PUT', 'DELETE', 'PATCH'])('rejects %s in read-only mode', method => {
    expect(() =>
      buildKubectlArgs('/api/v1/namespaces/default/pods', method, undefined, readOnlyMethods)
    ).toThrow(`Method ${method} is not allowed`);
  });
});

describe('kubectl tool PATCH execution', () => {
  const url = '/apis/example.com/v1/namespaces/default/widgets/w1';
  const body = '{"spec":{"size":2}}';

  beforeEach(() => {
    mocks.execFileSync.mockReset();
  });

  it('runs kubectl patch without --raw', async () => {
    mocks.execFileSync.mockReturnValue('widget patched');
    const tool = createKubectlTool({ readOnly: false });
    const output = await tool.invoke({ url, method: 'PATCH', body });
    expect(output).toBe('widget patched');
    expect(mocks.execFileSync).toHaveBeenCalledTimes(1);
    const [program, args] = mocks.execFileSync.mock.calls[0];
    expect(program).toBe('kubectl');
    expect(args[0]).toBe('patch');
    expect(args).not.toContain('--raw');
    expect(args).toContain('strategic');
    expect(args).toContain('-o');
    expect(args).toContain('json');
    expect(args).not.toContain(`--patch=${body}`);
    expect(args.join(' ')).not.toContain(body);
  });

  it('retries as a merge patch when the resource rejects strategic patches', async () => {
    mocks.execFileSync
      .mockImplementationOnce(() => {
        throw Object.assign(new Error('failed'), {
          stderr:
            'Error from server (UnsupportedMediaType): the body of the request was in an unknown format',
        });
      })
      .mockReturnValueOnce('widget patched');
    const tool = createKubectlTool({ readOnly: false });
    const output = await tool.invoke({ url, method: 'PATCH', body });
    expect(output).toBe('widget patched');
    expect(mocks.execFileSync).toHaveBeenCalledTimes(2);
    expect(mocks.execFileSync.mock.calls[0][1]).toContain('strategic');
    expect(mocks.execFileSync.mock.calls[1][1]).toContain('merge');
  });

  it('does not retry unrelated PATCH failures', async () => {
    mocks.execFileSync.mockImplementation(() => {
      throw Object.assign(new Error('failed'), { stderr: 'Error from server (Forbidden): nope' });
    });
    const tool = createKubectlTool({ readOnly: false });
    const output = JSON.parse(String(await tool.invoke({ url, method: 'PATCH', body })));
    expect(mocks.execFileSync).toHaveBeenCalledTimes(1);
    expect(output.error).toBe(true);
    expect(output.message).toContain('Forbidden');
  });

  it('does not retry non-PATCH failures', async () => {
    mocks.execFileSync.mockImplementation(() => {
      throw Object.assign(new Error('failed'), { stderr: 'UnsupportedMediaType' });
    });
    const tool = createKubectlTool({ readOnly: false });
    await tool.invoke({ url, method: 'PUT', body });
    expect(mocks.execFileSync).toHaveBeenCalledTimes(1);
  });

  it('returns a validation error for a PATCH without a body', async () => {
    const tool = createKubectlTool({ readOnly: false });
    const output = JSON.parse(String(await tool.invoke({ url, method: 'PATCH' })));
    expect(output.error).toBe(true);
    expect(output.message).toContain('requires a JSON patch body');
    expect(mocks.execFileSync).not.toHaveBeenCalled();
  });

  it('stays blocked in read-only mode', async () => {
    const tool = createKubectlTool();
    const output = JSON.parse(String(await tool.invoke({ url, method: 'PATCH', body })));
    expect(output.error).toBe(true);
    expect(mocks.execFileSync).not.toHaveBeenCalled();
  });

  it('allows cluster-scoped custom resources discovered as non-namespaced and supports merge fallback', async () => {
    const clusterCrUrl = '/apis/example.com/v1/widgets/w1';
    mocks.execFileSync
      .mockReturnValueOnce(JSON.stringify({ resources: [{ name: 'widgets', namespaced: false }] }))
      .mockImplementationOnce(() => {
        throw Object.assign(new Error('failed'), {
          stderr: 'Error from server (UnsupportedMediaType): strategic merge patch not supported',
        });
      })
      .mockReturnValueOnce('widget.example.com/w1 patched');

    const tool = createKubectlTool({ readOnly: false });
    const output = await tool.invoke({ url: clusterCrUrl, method: 'PATCH', body });

    expect(output).toBe('widget.example.com/w1 patched');
    expect(mocks.execFileSync).toHaveBeenCalledTimes(3);
    expect(mocks.execFileSync.mock.calls[0][1]).toEqual(['get', '--raw', '/apis/example.com/v1']);
    expect(mocks.execFileSync.mock.calls[1][1].slice(0, 3)).toEqual([
      'patch',
      'widgets.v1.example.com',
      'w1',
    ]);
    expect(mocks.execFileSync.mock.calls[1][1]).not.toContain('--namespace');
    expect(mocks.execFileSync.mock.calls[2][1]).toContain('merge');
  });

  it('rejects namespaced custom resources without a namespace segment after discovery', async () => {
    mocks.execFileSync.mockReturnValueOnce(
      JSON.stringify({ resources: [{ name: 'widgets', namespaced: true }] })
    );

    const tool = createKubectlTool({ readOnly: false });
    const output = JSON.parse(
      String(await tool.invoke({ url: '/apis/example.com/v1/widgets/w1', method: 'PATCH', body }))
    );

    expect(output.error).toBe(true);
    expect(output.message).toContain('explicit /namespaces/<namespace>/ segment');
    expect(mocks.execFileSync).toHaveBeenCalledTimes(1);
    expect(mocks.execFileSync.mock.calls[0][1]).toEqual(['get', '--raw', '/apis/example.com/v1']);
  });
});

describe('shouldRetryPatchAsMerge', () => {
  it('matches strategic merge patch rejections only', () => {
    expect(shouldRetryPatchAsMerge('Error from server (UnsupportedMediaType): bad')).toBe(true);
    expect(shouldRetryPatchAsMerge('strategic merge patch is not supported')).toBe(true);
    expect(shouldRetryPatchAsMerge('Error from server (NotFound): pods "x" not found')).toBe(false);
    expect(shouldRetryPatchAsMerge('')).toBe(false);
  });
});
