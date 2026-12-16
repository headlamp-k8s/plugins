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

import { isSecretLikeKey } from './secretKeys';

describe('isSecretLikeKey', () => {
  it.each([
    'database.password',
    'connection.password',
    'aws.secret.access.key',
    'aws.access.key.id',
    'oauth.token',
    'auth.bearer.token',
    'consumer.client.secret',
    'kafka.credential',
    'apiKey',
    'api_key',
    'api-key',
    'privateKey',
    'private-key',
    'signing.key',
  ])('flags %s as secret-like', key => {
    expect(isSecretLikeKey(key)).toBe(true);
  });

  it.each([
    'database.hostname',
    'database.dbname',
    'topic.prefix',
    'topics',
    's3.bucket.name',
    'transforms',
    'tasks.max',
    'connector.class',
  ])('does not flag %s', key => {
    expect(isSecretLikeKey(key)).toBe(false);
  });
});
