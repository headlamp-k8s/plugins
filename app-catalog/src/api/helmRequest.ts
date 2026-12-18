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

import { ApiProxy, getHeadlampAPIHeaders } from '@kinvolk/headlamp-plugin/lib';

/**
 * Sends a request to one of Headlamp's Helm routes and returns its parsed
 * JSON response.
 *
 * Headlamp answers failed Helm requests with a plain-text message. For
 * repository and chart errors that message ends with a reference ID that
 * matches one server log entry, for example
 * "failed to download or parse the repository index (reference: <id>)".
 * ApiProxy.request reads error details only from JSON bodies unless isJSON is
 * false, so the body is read as text here and the rejected error's message
 * carries the server's text after the status text, for example
 * "Bad Gateway - failed to download or parse the repository index (reference: <id>)".
 *
 * @param path - The Helm route, relative to the cluster.
 * @param params - Request options such as method and body.
 * @returns A promise for the parsed JSON response body.
 */
export function helmRequest(path: string, params: RequestInit = {}) {
  return ApiProxy.request(path, {
    ...params,
    headers: { ...getHeadlampAPIHeaders(), ...params.headers },
    isJSON: false,
  }).then((response: Response) => response.json());
}
