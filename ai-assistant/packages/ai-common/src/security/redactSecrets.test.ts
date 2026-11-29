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

import { describe, expect, it } from 'vitest';
import { redactSecrets, redactSecretsInValue } from './redactSecrets';

describe('redactSecrets', () => {
  it('returns the input unchanged when there are no secrets', () => {
    const clean = 'pod nginx-abc is Running on node worker-1';
    expect(redactSecrets(clean)).toBe(clean);
  });

  it('redacts Bearer tokens in Authorization headers', () => {
    const input = 'Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.payload.sig';
    expect(redactSecrets(input)).not.toContain('Bearer eyJ');
    expect(redactSecrets(input)).toContain('[REDACTED]');
  });

  it('redacts Basic auth in Authorization headers', () => {
    const input = 'authorization: Basic dXNlcjpwYXNz';
    const out = redactSecrets(input);
    expect(out).not.toContain('dXNlcjpwYXNz');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts JWT tokens (three-part base64url)', () => {
    const jwt =
      'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const out = redactSecrets(`token value: ${jwt}`);
    expect(out).not.toContain('eyJhbGci');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts PEM private keys', () => {
    const pem = `-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEA0Z3VS5JJcds3xHn/ygWep4
-----END RSA PRIVATE KEY-----`;
    const out = redactSecrets(pem);
    expect(out).not.toContain('MIIEow');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts each of several PEM blocks and keeps surrounding text', () => {
    const out = redactSecrets(
      'a -----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE----- b ' +
        '-----BEGIN EC PRIVATE KEY-----\nBBB\n-----END EC PRIVATE KEY----- c'
    );
    expect(out).toBe('a [REDACTED] b [REDACTED] c');
  });

  it('leaves unterminated PEM headers unchanged', () => {
    const input = '-----BEGIN CERTIFICATE-----\nAAA';
    expect(redactSecrets(input)).toBe(input);
  });

  it('scans adversarial PEM and fenced JSON input in linear time', () => {
    const inputs = [
      '-----BEGIN A-----'.repeat(50_000),
      `kind: Secret\n${'```json'.repeat(50_000)}`,
      `kind: Secret\n\`\`\`json${' '.repeat(100_000)}x`,
    ];
    for (const input of inputs) {
      const start = performance.now();
      redactSecrets(input);
      expect(performance.now() - start).toBeLessThan(500);
    }
  });

  it('redacts JWTs next to look-alike text', () => {
    expect(redactSecrets('eyJ.eyJa.b eyJa.eyJb.c eyJa.eyJb. eyJaeyJb.eyJc.d')).toBe(
      'eyJ.eyJa.b [REDACTED] eyJa.eyJb. [REDACTED]'
    );
  });

  it('scans adversarial JWT-like input in linear time', () => {
    const input = 'eyJ'.repeat(50_000);
    const start = performance.now();
    expect(redactSecrets(input)).toBe(input);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it('preserves incomplete JWT-like values', () => {
    const input = 'prefix eyJheader.eyJpayload suffix';
    expect(redactSecrets(input)).toBe(input);
  });

  it('redacts every valid JWT embedded in surrounding text', () => {
    const first = 'eyJheader.eyJpayload.signature_one';
    const second = 'eyJother.eyJclaims.signature-two';
    expect(redactSecrets(`first=${first}; second=${second}`)).toBe(
      'first=[REDACTED]; second=[REDACTED]'
    );
  });

  it('preserves many unterminated PEM headers', () => {
    const input = Array.from({ length: 2_000 }, () => '-----BEGIN CERTIFICATE-----').join('\n');
    expect(redactSecrets(input)).toBe(input);
  });

  it('redacts PEM certificates', () => {
    const cert = `-----BEGIN CERTIFICATE-----
MIICpDCCAYwCCQDU+pQ4pHgSpDANBgkqhkiG9w0BAQsFADAUMRIwEAYDVQQDDAls
-----END CERTIFICATE-----`;
    const out = redactSecrets(cert);
    expect(out).not.toContain('MIICpD');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts kubeconfig inline certificate data', () => {
    const yaml = `clusters:
- cluster:
    certificate-authority-data: LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0t
    server: https://k8s.example.com`;
    const out = redactSecrets(yaml);
    expect(out).not.toContain('LS0tLS1C');
    expect(out).toContain('[REDACTED]');
    expect(out).toContain('server: https://k8s.example.com');
  });

  it('redacts client-certificate-data and client-key-data', () => {
    const yaml = `users:
- user:
    client-certificate-data: AAABBBCCC
    client-key-data: DDDEEEFFF`;
    const out = redactSecrets(yaml);
    expect(out).not.toContain('AAABBBCCC');
    expect(out).not.toContain('DDDEEEFFF');
  });

  it('redacts password and passwd key-value pairs', () => {
    expect(redactSecrets('password: hunter2')).not.toContain('hunter2');
    expect(redactSecrets('passwd=s3cr3t')).not.toContain('s3cr3t');
  });

  it('redacts credentials after whitespace before their separator', () => {
    expect(redactSecrets('password : hunter2')).toBe('password : [REDACTED]');
    expect(redactSecrets('token\t=abc')).toBe('token\t=[REDACTED]');
  });

  it('redacts credentials that are not at the start of a line', () => {
    expect(redactSecrets('url=https://x.io/?token=abc123')).toBe(
      'url=https://x.io/?token=[REDACTED]'
    );
    expect(redactSecrets('export api_key: demo-value')).toBe('export api_key: [REDACTED]');
    expect(redactSecrets('my password: hunter2')).toBe('my password: [REDACTED]');
    expect(redactSecrets('The password: hunter2 was leaked')).toBe('The password: [REDACTED]');
  });

  it('leaves non-credential fields and already-redacted values alone', () => {
    for (const input of [
      'url=https://example.com/path',
      'password: [REDACTED]',
      'DB_PASSWORD=hunter2',
    ]) {
      expect(redactSecrets(input)).toBe(input);
    }
  });

  it('redacts unquoted credential values containing spaces through end-of-line', () => {
    const input = `password: my secret password
namespace: default`;

    expect(redactSecrets(input)).toBe(`password: [REDACTED]
namespace: default`);
    expect(redactSecrets('token=abc 123 456')).toBe('token=[REDACTED]');
  });

  it('preserves the original separator style in the redacted output', () => {
    // Regression: separator was always hard-coded to ':' in the replacement,
    // so 'passwd=s3cr3t' became 'passwd: [REDACTED]' instead of 'passwd=[REDACTED]'.
    expect(redactSecrets('passwd=s3cr3t')).toBe('passwd=[REDACTED]');
    expect(redactSecrets('password: hunter2')).toBe('password: [REDACTED]');
    expect(redactSecrets('token=abc')).toBe('token=[REDACTED]');
    expect(redactSecrets('secret: val')).toBe('secret: [REDACTED]');
  });

  it('redacts token, secret, and api_key key-value pairs', () => {
    expect(redactSecrets('token: abc123')).not.toContain('abc123');
    expect(redactSecrets('secret=my-secret-value')).not.toContain('my-secret-value');
    expect(redactSecrets('api_key: sk-test-1234')).not.toContain('sk-test-1234');
    expect(redactSecrets('api-key: sk-test-1234')).not.toContain('sk-test-1234');
  });

  it('redacts AWS access key IDs', () => {
    const input = 'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE';
    const out = redactSecrets(input);
    expect(out).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts temporary AWS credentials and named credential fields', () => {
    const temporaryKey = `ASIA${'A'.repeat(16)}`;
    const input = [
      `AWS_ACCESS_KEY_ID=${temporaryKey}`,
      'AWS_SECRET_ACCESS_KEY=very-secret-value',
      'AWS_SESSION_TOKEN=temporary-session-token',
    ].join('\n');
    const out = redactSecrets(input);
    expect(out).not.toContain(temporaryKey);
    expect(out).not.toContain('very-secret-value');
    expect(out).not.toContain('temporary-session-token');

    const json = redactSecrets(
      JSON.stringify({ AWS_SECRET_ACCESS_KEY: 'json-secret', AWS_SESSION_TOKEN: 'json-token' })
    );
    expect(json).not.toContain('json-secret');
    expect(json).not.toContain('json-token');
  });

  it('preserves non-secret content surrounding secrets', () => {
    const input = `pod: nginx
token: supersecret
namespace: default`;
    const out = redactSecrets(input);
    expect(out).toContain('pod: nginx');
    expect(out).toContain('namespace: default');
    expect(out).not.toContain('supersecret');
  });

  it('handles empty and whitespace-only strings', () => {
    expect(redactSecrets('')).toBe('');
    expect(redactSecrets('   ')).toBe('   ');
  });

  it('redacts JSON-quoted Authorization / X-Api-Key headers', () => {
    // Regression: regex only matched unquoted keys, so JSON payloads with
    // "Authorization": "Bearer ..." leaked credentials to the LLM.
    const bearer = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1In0.sig';
    const json = `{"Authorization": "Bearer ${bearer}", "Content-Type": "application/json"}`;
    const out = redactSecrets(json);
    expect(out).not.toContain(bearer);
    expect(out).toContain('"Authorization": "[REDACTED]"');
    // Non-secret headers must be preserved
    expect(out).toContain('Content-Type');

    expect(redactSecrets('{"x-api-key": "sk-abc123"}')).toBe('{"x-api-key": "[REDACTED]"}');
    expect(redactSecrets('{"X-Auth-Token":"tok"}')).toBe('{"X-Auth-Token":"[REDACTED]"}');
  });

  it('redacts JSON-quoted generic credential pairs (values may contain spaces)', () => {
    // JSON values are enclosed in quotes and can contain spaces — \S+ alone
    // would only capture the first word.
    expect(redactSecrets('{"password": "my secret password"}')).toBe('{"password": "[REDACTED]"}');
    expect(redactSecrets('{"token": "abc 123"}')).not.toContain('abc 123');
    expect(redactSecrets('{"api_key":"sk-test-1234"}')).toBe('{"api_key":"[REDACTED]"}');
    expect(redactSecrets('{"secret": ""}')).toBe('{"secret": "[REDACTED]"}');
  });

  it('preserves JSON structure around redacted credential fields', () => {
    const payload = JSON.stringify({
      pod: 'nginx',
      password: 'hunter2',
      namespace: 'default',
    });
    const out = redactSecrets(payload);
    expect(out).toContain('"pod"');
    expect(out).toContain('nginx');
    expect(out).toContain('"namespace"');
    expect(out).toContain('default');
    expect(out).not.toContain('hunter2');
    expect(out).toContain('[REDACTED]');
  });

  it('does not double-redact already-replaced values', () => {
    // The negative lookahead on the unquoted pattern must prevent transforming
    // "password: [REDACTED]" into "password: [REDACTED" again.
    const alreadyRedacted = 'password: [REDACTED]';
    expect(redactSecrets(alreadyRedacted)).toBe(alreadyRedacted);
  });

  it('redacts all data values of a YAML Kubernetes Secret, including non-obvious keys', () => {
    const secret = [
      'apiVersion: v1',
      'kind: Secret',
      'metadata:',
      '  name: db',
      'data:',
      '  password: aHVudGVyMg==',
      '  DATABASE_URL: cG9zdGdyZXM6Ly8=',
      '  session: YWJjMTIz',
      'type: Opaque',
    ].join('\n');
    const out = redactSecrets(secret);
    expect(out).not.toContain('aHVudGVyMg==');
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).not.toContain('YWJjMTIz');
    expect(out).toContain('password: [REDACTED]');
    expect(out).toContain('DATABASE_URL: [REDACTED]');
    expect(out).toContain('session: [REDACTED]');
    // Non-data fields are preserved.
    expect(out).toContain('type: Opaque');
    expect(out).toContain('name: db');
  });

  it('redacts YAML Secret data that appears before kind and removes block scalar payloads', () => {
    const secret = [
      'apiVersion: v1',
      'data:',
      '  DATABASE_URL: |',
      '    postgres://user:password@example.test/db',
      '  quoted-key: c2VjcmV0',
      'kind: Secret',
      'metadata:',
      '  name: db',
    ].join('\n');
    const out = redactSecrets(secret);
    expect(out).not.toContain('postgres://');
    expect(out).not.toContain('c2VjcmV0');
    expect(out).toContain('DATABASE_URL: [REDACTED]');
    expect(out).toContain('quoted-key: [REDACTED]');
    expect(out).toContain('name: db');
  });

  it('redacts Kubernetes Secret JSON embedded in a fenced Markdown block', () => {
    const input = `Result:\n\`\`\`json\n${JSON.stringify({
      kind: 'Secret',
      data: { DATABASE_URL: 'cG9zdGdyZXM6Ly8=' },
    })}\n\`\`\``;
    const out = redactSecrets(input);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('[REDACTED]');
  });

  it('redacts every fenced JSON Secret after malformed and non-secret blocks', () => {
    const input = [
      '```json\n{invalid}\n```',
      '```json\n{"kind":"ConfigMap","data":{"visible":"yes"}}\n```',
      '```json\n{"kind":"Secret","data":{"first":"c2VjcmV0MQ=="}}\n```',
      '```json\n{"kind":"Secret","stringData":{"second":"secret2"}}\n```',
    ].join('\n');
    const out = redactSecrets(input);
    expect(out).toContain('{invalid}');
    expect(out).toContain('"visible":"yes"');
    expect(out).not.toContain('c2VjcmV0MQ==');
    expect(out).not.toContain('secret2');
    expect(out.match(/\[REDACTED\]/g)).toHaveLength(2);
  });

  it('redacts all data values of a JSON Kubernetes Secret and List responses', () => {
    const secret = JSON.stringify({
      apiVersion: 'v1',
      kind: 'Secret',
      metadata: { name: 'db' },
      data: { password: 'aHVudGVyMg==', TOKEN_XYZ: 'c2VjcmV0' },
      type: 'Opaque',
    });
    const out = redactSecrets(secret);
    expect(out).not.toContain('aHVudGVyMg==');
    expect(out).not.toContain('c2VjcmV0');
    expect(out).toContain('[REDACTED]');
    expect(out).toContain('"name": "db"');

    const list = JSON.stringify({
      kind: 'List',
      items: [{ kind: 'Secret', data: { a: 'YWJj' } }],
    });
    expect(redactSecrets(list)).not.toContain('YWJj');
  });

  it('redacts a real apiserver SecretList response (items omit their own kind)', () => {
    // This is the shape returned by `GET /api/v1/namespaces/{ns}/secrets`,
    // as opposed to `kubectl -o json`'s generic `kind: List` wrapper above.
    const secretList = JSON.stringify({
      kind: 'SecretList',
      apiVersion: 'v1',
      metadata: { resourceVersion: '12345' },
      items: [
        {
          metadata: { name: 'db-credentials', namespace: 'default' },
          data: {
            DATABASE_PASSWORD: 'aHVudGVyMg==',
            session: 'czNjcjN0LXNlc3Npb24ta2V5',
          },
          type: 'Opaque',
        },
      ],
    });
    const out = redactSecrets(secretList);
    expect(out).not.toContain('aHVudGVyMg==');
    expect(out).not.toContain('czNjcjN0LXNlc3Npb24ta2V5');
    expect(out).toContain('[REDACTED]');
    expect(out).toContain('"name": "db-credentials"');
  });

  it('redacts a real apiserver SecretList response in YAML (`-o yaml` shape)', () => {
    // Same SecretList shape as above but as the YAML `kubectl get secrets -o
    // yaml` would render it: a single document, top-level `kind: SecretList`,
    // with secrets nested under `items` (no `---` document separators).
    const secretList = [
      'apiVersion: v1',
      'kind: SecretList',
      'metadata:',
      '  resourceVersion: "12345"',
      'items:',
      '- metadata:',
      '    name: db-credentials',
      '    namespace: default',
      '  data:',
      '    DATABASE_PASSWORD: aHVudGVyMg==',
      '    session: czNjcjN0LXNlc3Npb24ta2V5',
      '  type: Opaque',
    ].join('\n');
    const out = redactSecrets(secretList);
    expect(out).not.toContain('aHVudGVyMg==');
    expect(out).not.toContain('czNjcjN0LXNlc3Npb24ta2V5');
    expect(out).toContain('DATABASE_PASSWORD: [REDACTED]');
    expect(out).toContain('session: [REDACTED]');
    expect(out).toContain('name: db-credentials');
  });

  it('redacts the last-applied-configuration annotation of a JSON Secret', () => {
    const applied = JSON.stringify({
      apiVersion: 'v1',
      data: { DATABASE_URL: 'cG9zdGdyZXM6Ly8=' },
      kind: 'Secret',
      metadata: { name: 'db', namespace: 'default' },
    });
    const secret = JSON.stringify({
      apiVersion: 'v1',
      kind: 'Secret',
      metadata: {
        name: 'db',
        annotations: {
          'kubectl.kubernetes.io/last-applied-configuration': `${applied}\n`,
          team: 'payments',
        },
      },
      data: { DATABASE_URL: 'cG9zdGdyZXM6Ly8=' },
    });
    const out = redactSecrets(secret);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('"kubectl.kubernetes.io/last-applied-configuration": "[REDACTED]"');
    expect(out).toContain('"team": "payments"');

    const list = JSON.stringify({
      kind: 'SecretList',
      items: [
        {
          metadata: {
            name: 'db',
            annotations: { 'kubectl.kubernetes.io/last-applied-configuration': applied },
          },
          data: { DATABASE_URL: 'cG9zdGdyZXM6Ly8=' },
        },
      ],
    });
    expect(redactSecrets(list)).not.toContain('cG9zdGdyZXM6Ly8=');
  });

  it('redacts the last-applied-configuration annotation of a YAML Secret', () => {
    const secret = [
      'apiVersion: v1',
      'data:',
      '  DATABASE_URL: cG9zdGdyZXM6Ly8=',
      'kind: Secret',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"apiVersion":"v1","data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    team: payments',
      '  name: db',
      'type: Opaque',
    ].join('\n');
    const out = redactSecrets(secret);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('kubectl.kubernetes.io/last-applied-configuration: [REDACTED]');
    expect(out).toContain('team: payments');
    expect(out).toContain('name: db');
    expect(out).toContain('type: Opaque');
  });

  it('redacts the last-applied-configuration annotation with a space before the colon', () => {
    const secret = [
      'kind: Secret',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration : |',
      '      {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    "kubectl.kubernetes.io/last-applied-configuration"\t: \'{"stringData":{"token":"s3cr3t"}}\'',
      '  name: db',
    ].join('\n');
    const out = redactSecrets(secret);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).not.toContain('s3cr3t');
    expect(out).toContain('name: db');
  });

  it('redacts the last-applied-configuration annotation only on Secrets of a mixed List', () => {
    const list = [
      'apiVersion: v1',
      'items:',
      '- apiVersion: v1',
      '  data:',
      '    DATABASE_URL: cG9zdGdyZXM6Ly8=',
      '  kind: Secret',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    name: db',
      '- apiVersion: v1',
      '  kind: ConfigMap',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"kind":"ConfigMap","metadata":{"name":"settings"}}',
      '    name: settings',
      '    ownerReferences:',
      '    - apiVersion: v1',
      '      kind: Secret',
      '      name: db',
      '- apiVersion: v1',
      '  kind: ConfigMap',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"kind":"ConfigMap","metadata":{"name":"flags"}}',
      '    name: flags',
      'kind: List',
      'metadata:',
      '  resourceVersion: ""',
    ].join('\n');
    const out = redactSecrets(list);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('{"kind":"ConfigMap","metadata":{"name":"settings"}}');
    expect(out).toContain('{"kind":"ConfigMap","metadata":{"name":"flags"}}');
  });

  it('ignores a nested kind field when redacting a kindless SecretList item', () => {
    const list = [
      'apiVersion: v1',
      'kind: SecretList',
      'items:',
      '- metadata:',
      '    annotations:',
      '      kind: ConfigMap',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    name: db',
      '  type: Opaque',
    ].join('\n');
    const out = redactSecrets(list);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('kind: ConfigMap');
    expect(out).toContain('name: db');
  });

  it('redacts a List item whose kind comes after its metadata', () => {
    const list = [
      'apiVersion: v1',
      'kind: List',
      'items:',
      '- apiVersion: v1',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    name: db',
      '  kind: Secret',
      '- apiVersion: v1',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"kind":"ConfigMap","metadata":{"name":"settings"}}',
      '    name: settings',
      '  kind: ConfigMap',
    ].join('\n');
    const out = redactSecrets(list);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('{"kind":"ConfigMap","metadata":{"name":"settings"}}');
  });

  it('redacts a List item that starts with a dash on its own line', () => {
    const list = [
      'apiVersion: v1',
      'kind: List',
      'items:',
      '-',
      '  apiVersion: v1',
      '  kind: Secret',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '    name: db',
      '-',
      '  apiVersion: v1',
      '  kind: ConfigMap',
      '  metadata:',
      '    annotations:',
      '      kubectl.kubernetes.io/last-applied-configuration: |',
      '        {"kind":"ConfigMap","metadata":{"name":"settings"}}',
      '    name: settings',
    ].join('\n');
    const out = redactSecrets(list);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('{"kind":"ConfigMap","metadata":{"name":"settings"}}');
    expect(out).toContain('    name: db');
  });

  it('redacts a Secret in one YAML code fence when a later fence holds a ConfigMap', () => {
    const secret = [
      '```yaml',
      'apiVersion: v1',
      'kind: Secret',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '  name: db',
      '```',
    ];
    const configMap = [
      '```yaml',
      'apiVersion: v1',
      'kind: ConfigMap',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"kind":"ConfigMap","metadata":{"name":"settings"}}',
      '  name: settings',
      '```',
    ];
    for (const fences of [
      [...secret, '', ...configMap],
      [...configMap, '', ...secret],
    ]) {
      const out = redactSecrets(fences.join('\n'));
      expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
      expect(out).toContain('{"kind":"ConfigMap","metadata":{"name":"settings"}}');
      expect(out).toContain('  name: db');
    }
  });

  it('keeps redacting a Secret followed by another manifest without a separator', () => {
    const manifests = [
      'apiVersion: v1',
      'kind: Secret',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="},"kind":"Secret"}',
      '  name: db',
      'apiVersion: v1',
      'kind: ConfigMap',
      'metadata:',
      '  name: settings',
    ].join('\n');
    const out = redactSecrets(manifests);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).toContain('  name: settings');
  });

  it('redacts the last-applied-configuration annotation of a CRLF YAML Secret', () => {
    const secret = [
      'apiVersion: v1',
      'data:',
      '  DATABASE_URL: cG9zdGdyZXM6Ly8=',
      'kind: Secret',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"stringData":{"token":"s3cr3t"},"kind":"Secret"}',
      '  name: db',
    ].join('\r\n');
    const out = redactSecrets(secret);
    expect(out).not.toContain('cG9zdGdyZXM6Ly8=');
    expect(out).not.toContain('s3cr3t');
    expect(out).toContain('kubectl.kubernetes.io/last-applied-configuration: [REDACTED]\r\n');
    expect(out).toContain('  name: db');
  });

  it('keeps the last-applied-configuration annotation of a ConfigMap', () => {
    const cm = [
      'kind: ConfigMap',
      'metadata:',
      '  annotations:',
      '    kubectl.kubernetes.io/last-applied-configuration: |',
      '      {"data":{"app.conf":"hello-world"},"kind":"ConfigMap"}',
    ].join('\n');
    expect(redactSecrets(cm)).toBe(cm);
  });

  it('does not over-redact ConfigMap data', () => {
    const cm = ['kind: ConfigMap', 'data:', '  app.conf: hello-world'].join('\n');
    expect(redactSecrets(cm)).toContain('app.conf: hello-world');
  });

  it('redacts high-confidence provider token formats', () => {
    expect(redactSecrets('ghp_0123456789abcdefghijABCDEFGHIJ0123')).not.toContain('ghp_0123');
    expect(redactSecrets(`key AIza${'a'.repeat(35)} end`)).not.toContain('AIza');
    expect(redactSecrets('token xoxb-123456789012-abcdefABCDEF end')).not.toContain('xoxb-');
    expect(redactSecrets('OPENAI=sk-proj-abcdefghijklmnopqrstuvwxyz01')).not.toContain('sk-proj-');
    expect(
      redactSecrets('DefaultEndpointsProtocol=https;AccountKey=abc123DEF456==;Rest=1')
    ).toContain('AccountKey=[REDACTED]');
  });
});

describe('redactSecretsInValue', () => {
  it('redacts data fields of a parsed Secret object', () => {
    const value = {
      kind: 'Secret',
      metadata: { name: 'db-credentials' },
      data: { DATABASE_PASSWORD: 'aHVudGVyMg==' },
    };
    const out = redactSecretsInValue(value) as any;
    expect(out.data.DATABASE_PASSWORD).toBe('[REDACTED]');
    expect(out.metadata.name).toBe('db-credentials');
  });

  it('redacts the last-applied-configuration annotation of a parsed Secret object', () => {
    const value = {
      kind: 'Secret',
      metadata: {
        name: 'db',
        annotations: {
          'kubectl.kubernetes.io/last-applied-configuration':
            '{"kind":"Secret","data":{"DATABASE_URL":"cG9zdGdyZXM6Ly8="}}',
        },
      },
      data: { DATABASE_URL: 'cG9zdGdyZXM6Ly8=' },
    };
    const out = redactSecretsInValue(value) as any;
    expect(out.metadata.annotations['kubectl.kubernetes.io/last-applied-configuration']).toBe(
      '[REDACTED]'
    );
    expect(
      value.metadata.annotations['kubectl.kubernetes.io/last-applied-configuration']
    ).toContain('cG9zdGdyZXM6Ly8=');
  });

  it('redacts data fields of items in a parsed SecretList object', () => {
    const value = {
      kind: 'SecretList',
      items: [
        {
          metadata: { name: 'db-credentials', namespace: 'default' },
          data: { DATABASE_PASSWORD: 'aHVudGVyMg==', session: 'czNjcjN0LXNlc3Npb24ta2V5' },
        },
      ],
    };
    const out = redactSecretsInValue(value) as any;
    expect(out.items[0].data.DATABASE_PASSWORD).toBe('[REDACTED]');
    expect(out.items[0].data.session).toBe('[REDACTED]');
    expect(out.items[0].metadata.name).toBe('db-credentials');
  });
});
