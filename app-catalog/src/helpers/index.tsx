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

import yaml from 'js-yaml';

export function yamlToJSON<T = unknown>(yamlObj: string): T {
  const loadedYaml = yaml.loadAll(yamlObj);
  const normalizedObject = {};
  for (const parsedObject of loadedYaml) {
    if (Array.isArray(parsedObject)) {
      for (const object of parsedObject) {
        Object.assign(normalizedObject, object);
      }
    } else {
      Object.assign(normalizedObject, parsedObject);
    }
  }
  return normalizedObject as T;
}

export function jsonToYAML(jsonObj: any) {
  return yaml.dump(jsonObj);
}

/**
 * Returns the text to show for a failed request. Errors from Helm requests
 * (see helmRequest) carry the status text and the server's message, for
 * example "Bad Gateway - <message> (reference: <id>)".
 *
 * @param error - The value the request rejected with.
 * @returns The error's message, or the value as a string.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error ?? '');
}

/**
 * Formats the message from a failed action status for the end of a
 * notification, for example "Rollback failed for web: <message>". Headlamp
 * reports there why a release operation failed, such as a Helm error, a
 * timeout, or that the server is shutting down.
 *
 * @param message - The action status message, which may be missing.
 * @returns ": <message>", or an empty string when there's no message.
 */
export function statusMessageDetail(message: unknown): string {
  return typeof message === 'string' && message.trim() ? `: ${message.trim()}` : '';
}
