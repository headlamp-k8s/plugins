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

import CustomResourceDefinition from '@kinvolk/headlamp-plugin/lib/k8s/crd';

/**
 * Represents a single version within a CustomResourceDefinition spec.
 */
type CapiCrdVersion = {
  name?: string;
  served?: boolean;
  storage?: boolean;
};

/**
 * Internal interface for parsing CRD spec and status fields.
 */
type CapiCrdData = {
  spec?: {
    versions?: CapiCrdVersion[];
  };
  status?: {
    storedVersions?: string[];
  };
};

/**
 * Extracts the storage or served version from a CRD object.
 *
 * @param crd - The CustomResourceDefinition object from Headlamp.
 * @returns The version string (e.g., v1beta1) or undefined.
 */
export function getStoredVersionFromCrd(crd: CustomResourceDefinition | null): string | undefined {
  if (!crd) return undefined;

  const crdData = (crd.jsonData ?? {}) as CapiCrdData;
  const versions = crdData.spec?.versions ?? [];

  const storageVersion = versions.find(
    version => version.storage && version.served !== false
  )?.name;
  if (storageVersion) return storageVersion;

  const servedStoredVersion = crdData.status?.storedVersions?.find(storedVersion =>
    versions.some(version => version.name === storedVersion && version.served !== false)
  );
  if (servedStoredVersion) return servedStoredVersion;

  const [, preferredVersion] = crd.getMainAPIGroup();
  return preferredVersion;
}

/**
 * Hook to retrieve the correct CAPI API version for a given CRD.
 *
 * @param crdName - The fully qualified name of the CRD.
 * @param defaultVersion - A fallback version if detection fails.
 * @returns The version string or undefined while loading.
 */
export function useCapiApiVersion(crdName: string, defaultVersion: string): string | undefined {
  const [crd, error] = CustomResourceDefinition.useGet(crdName);
  const version = getStoredVersionFromCrd(crd);
  if (version) return version;
  if (error) return defaultVersion;
  return defaultVersion;
}
