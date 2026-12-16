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

type Page<T> = {
  packages: T[];
  total?: number;
};

export async function fetchAllPages<T>(
  fetchPage: (offset: number) => Promise<Page<T>>,
  pageSize: number
) {
  let allPackages: T[] = [];
  let offset = 0;

  while (true) {
    const { packages, total } = await fetchPage(offset);
    allPackages = [...allPackages, ...packages];
    offset += pageSize;

    if (packages.length < pageSize) {
      break;
    }

    if (total !== undefined && offset >= total) {
      break;
    }
  }

  return allPackages;
}
