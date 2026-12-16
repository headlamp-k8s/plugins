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
 * Connector configurations frequently inline credentials (DB passwords,
 * cloud access keys, OAuth tokens, …). Strimzi recommends pulling them
 * from `Secret`s via `${secrets:...}`, but plenty of `KafkaConnector`
 * resources in the wild still ship the raw values in `spec.config`.
 *
 * `isSecretLikeKey` returns `true` for config keys that look like they
 * could carry one of those raw secrets, so the UI can mask the value by
 * default and require an explicit reveal step. The patterns are
 * deliberately permissive: a false positive (an extra masked field) is
 * a harmless inconvenience, while a false negative (a leaked password)
 * is the bug we're trying to prevent.
 */
const SECRET_KEY_PATTERNS: RegExp[] = [
  /password/i,
  /passwd/i,
  /secret/i,
  /token/i,
  /credential/i,
  /api[._-]?key/i,
  /access[._-]?key/i,
  /private[._-]?key/i,
  /signing[._-]?key/i,
  /\bauth\b/i,
];

export function isSecretLikeKey(key: string): boolean {
  return SECRET_KEY_PATTERNS.some(re => re.test(key));
}
