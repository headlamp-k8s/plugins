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

import { helmRequest } from './helmRequest';

/**
 * Adds a Helm repository, or updates it if it already exists.
 *
 * @param repoName - The repository name.
 * @param repoURL - The repository URL.
 * @returns A promise that rejects with the server's message on failure (see helmRequest).
 */
export function addRepository(repoName: string, repoURL: string) {
  return helmRequest('/helm/repositories', {
    method: 'POST',
    body: JSON.stringify({
      name: repoName,
      url: repoURL,
    }),
  });
}

export function listRepositories(): Promise<{ repositories: { name: string; url: string }[] }> {
  return helmRequest('/helm/repositories', { method: 'GET' });
}
