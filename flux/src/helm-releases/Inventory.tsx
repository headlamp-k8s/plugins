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

import { K8s, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import { request } from '@kinvolk/headlamp-plugin/lib/ApiProxy';
import { DateLabel, Link } from '@kinvolk/headlamp-plugin/lib/components/common';
import type { KubeObjectInterface } from '@kinvolk/headlamp-plugin/lib/lib/k8s/cluster';
import { Typography } from '@mui/material';
import { Base64 } from 'js-base64';
import React from 'react';
import Table from '../common/Table';
import { PluralName } from '../helpers/pluralName';

/**
 * Displays a table of resources deployed by a Helm chart.
 *
 * @param {Object} props - The properties for the component.
 * @param {string} props.name - The name of the Helm chart.
 * @param {string} props.namespace - The namespace of the Helm chart.
 *
 * The component fetches secrets related to the Helm chart, decodes the release data,
 * and extracts the resource kinds from the templates. It then fetches the resources
 * for each kind and displays them in a table with columns for name, namespace, kind,
 * readiness status, and age.
 */
export function HelmInventory(props: Readonly<{ name: string; namespace: string }>) {
  const { name: chartName, namespace } = props;
  const [resources, setResources] = React.useState([]);
  const [error, setError] = React.useState<string | null>(null);
  const { t } = useTranslation();

  // Fetch the secrets for the helm chart
  const [secrets] = K8s.ResourceClasses.Secret.useList({
    namespace,
    labelSelector: `name=${chartName},owner=helm`,
  });

  // Query the deployed resources for the helm chart.
  // First make a list of resource kinds which are deployed by this helm chart:
  // - decode the `release` from the helm secret (double base64), unzip it, next parse with json to get the templates
  // - for each template get the resource kind and put it in a list
  // Finally fetch the resources for each kind, using labelselector for the chart
  React.useEffect(() => {
    // Ignore the result of a run once `secrets` changes or the component unmounts.
    let cancelled = false;
    setError(null);

    const secret = secrets?.length > 0 ? getLatestSecret(secrets) : null;
    if (!secret) {
      // No usable release secret: don't keep showing a previous inventory.
      setResources([]);
      return;
    }

    (async () => {
      const releaseData = secret.data?.release;
      if (!releaseData) {
        throw new Error('Helm release secret has no release data');
      }
      const b64dk8s = Base64.decode(releaseData);
      const b64dhelm = Buffer.from(b64dk8s, 'base64');
      const cs = new DecompressionStream('gzip');
      const writer = cs.writable.getWriter();

      // Await the writer operations together with the read so that a rejection from any of
      // them (e.g. corrupt gzip data) reaches the error handler instead of going unhandled.
      const [, , arrayBuffer] = await Promise.all([
        writer.write(b64dhelm),
        writer.close(),
        new Response(cs.readable).arrayBuffer(),
      ]);
      const helmData = JSON.parse(new TextDecoder().decode(arrayBuffer));
      // An explicitly empty templates array is valid; a missing one means a malformed payload.
      const templates = helmData?.chart?.templates;
      if (!Array.isArray(templates)) {
        throw new Error('Helm release data has no chart templates');
      }
      const resourceKinds = templates.map(template => parseHelmTemplate(template));
      const filteredResourceKinds = [];
      for (const resourceKind of resourceKinds) {
        if (
          resourceKind.kind &&
          resourceKind.apiVersion &&
          !filteredResourceKinds.find(
            item => item.kind === resourceKind.kind && item.apiVersion === resourceKind.apiVersion
          )
        ) {
          filteredResourceKinds.push(resourceKind);
        }
      }

      // Don't start API requests for a run that was already superseded or unmounted.
      if (cancelled) {
        return;
      }
      const data = await fetchResources(filteredResourceKinds, chartName, namespace);
      if (!cancelled) {
        setResources(data);
      }
    })().catch(e => {
      if (!cancelled) {
        console.error('Failed to load the Helm release inventory:', e);
        setResources([]);
        // Some failures (e.g. a corrupt gzip stream) have an empty message, which would be falsy
        // and hide the error, so always fall back to a non-empty text.
        setError(e?.message || String(e) || 'Unknown error');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [secrets]);

  if (error) {
    return (
      <Typography color="error">
        {t('Failed to load the Helm release inventory: {{error}}', { error })}
      </Typography>
    );
  }

  return (
    <Table
      data={Array.from(resources)}
      columns={[
        {
          header: t('Name'),
          accessorKey: 'metadata.name',
          Cell: ({ row: { original: item } }) => inventoryNameLink(item),
        },
        {
          header: t('Namespace'),
          accessorFn: item => item.metadata?.namespace ?? '',
          Cell: ({ cell }) => {
            if (cell.getValue())
              return (
                <Link
                  routeName="namespace"
                  params={{
                    name: cell.getValue(),
                  }}
                >
                  {cell.getValue()}
                </Link>
              );
          },
        },
        {
          header: t('Kind'),
          accessorFn: item => item.kind,
        },
        {
          header: t('Ready'),
          accessorFn: item => {
            if (item.status) {
              return item.status.conditions?.findIndex(
                c => c.type === 'Ready' || c.type === 'Available' || c.type === 'NamesAccepted'
              ) !== -1
                ? t('True')
                : t('False');
            }
            return '';
          },
        },
        {
          header: t('Age'),
          accessorFn: item => {
            if (item.metadata.creationTimestamp) {
              return <DateLabel date={item.metadata?.creationTimestamp} />;
            }
          },
        },
      ]}
    />
  );
}

/**
 * Retrieves the latest Helm secret based on the version label.
 *
 * Iterates over an array of secret objects and determines the latest secret
 * by comparing the version label (`metadata.labels.version`) of each secret.
 * The secret with the highest version number is returned.
 *
 * @param secrets - An array of secret objects, each containing metadata with a version label.
 * @returns The secret object with the highest version number, or null if no secret has a valid numeric version label.
 */
export function getLatestSecret(secrets) {
  let latestSecret = null;
  let latestVersion = -1;

  for (const secret of secrets) {
    const version = parseInt(secret.metadata?.labels?.version, 10);

    if (!Number.isNaN(version) && version > latestVersion) {
      latestSecret = secret;
      latestVersion = version;
    }
  }

  return latestSecret;
}

/**
 * Parses a Helm template string and returns an object with the following properties:
 * - `kind`: The kind of resource the template will create.
 * - `apiVersion`: The API version of the resource.
 * - `hasNamespace`: A boolean indicating whether the resource has a namespace.
 *
 * The Helm template string is expected to contain a GoLang template for a YAML document with the
 * standard Kubernetes metadata  fields. The function returns the first
 * occurrence of each of the above properties. If the properties are not found,
 * the function returns an object with empty strings for `kind` and `apiVersion`,
 * and `false` for `hasNamespace`.
 *
 * @param template A Helm template string encoded in base64.
 * @returns An object with the kind, apiVersion, and hasNamespace of the resource.
 */
function parseHelmTemplate(template): {
  kind: string;
  apiVersion: string;
  hasNamespace: boolean;
} {
  const decodedTemplate = Base64.decode(template.data);
  const lines = decodedTemplate.split(/\r?\n/);

  let apiVersion = '';
  let kind = '';
  let hasNamespace = false;
  let isParsingMetadata = false;

  for (const line of lines) {
    if (line.startsWith('apiVersion: ')) {
      apiVersion = apiVersion || line.replace('apiVersion: ', '');
    } else if (line.startsWith('kind: ')) {
      kind = kind || line.replace('kind: ', '');
    } else if (line.startsWith('metadata:')) {
      isParsingMetadata = true;
    } else if (isParsingMetadata) {
      if (line.includes('namespace: ')) {
        hasNamespace = true;
        break;
      } else if (!line.startsWith(' ')) {
        break;
      }
    }
  }

  return { kind, apiVersion, hasNamespace };
}

/**
 * Fetches Kubernetes resources associated with a Helm release using the specified resource kinds, chart name, and namespace.
 * Constructs API requests for each resource kind, appending a label selector for the Helm chart name and namespace.
 * Adds metadata including kind, API version, and group name to each resource for further processing.
 * Logs a message if no resources of a kind are found (404). Any other request failure is
 * re-thrown so that the caller can report it.
 *
 * @param {Array<{ kind: string, apiVersion: string, hasNamespace: boolean }>} resourceKinds - Array of resource kind objects containing kind, apiVersion, and hasNamespace properties.
 * @param {string} chartName - The name of the Helm chart.
 * @param {string} namespace - The namespace in which the Helm chart is deployed.
 * @returns {Promise<Array<HelmResourceKind>>} - A promise that resolves to an array of fetched resources with additional metadata.
 */

interface HelmResourceKind extends KubeObjectInterface {
  groupName: string;
}

async function fetchResources(
  resourceKinds,
  chartName: string,
  namespace: string
): Promise<Array<HelmResourceKind>> {
  const queryParams = new URLSearchParams();
  queryParams.append(
    'labelSelector',
    `helm.toolkit.fluxcd.io/name=${chartName},helm.toolkit.fluxcd.io/namespace=${namespace}`
  );

  const resourcePromises = resourceKinds.map(async resourceKind => {
    const { kind, apiVersion, hasNamespace } = resourceKind;

    const groupName = apiVersion.includes('/') ? apiVersion.split('/')[0] : '';
    const version = apiVersion.split('/').slice(-1)[0];
    const pluralName = PluralName(kind);

    const api = groupName ? `/apis/${groupName}` : '/api';
    const namespaceFilter = hasNamespace ? `namespaces/${namespace}/` : '';

    try {
      const response = await request(
        `${api}/${version}/${namespaceFilter}${pluralName}?${queryParams.toString()}`
      );
      return response.items.map(item => ({
        ...item,
        kind,
        apiVersion,
        groupName,
      }));
    } catch (error) {
      if (error.status === 404) {
        console.log(`No ${pluralName} found for chart ${chartName}`);
        return [];
      }
      // Other failures (403, 5xx, network) must not look like an empty inventory.
      throw error;
    }
  });

  const results = await Promise.all(resourcePromises);
  return results.flat();
}

/**
 * Returns a link to the specified resource, using the correct route name and
 * parameters depending on the resource's kind and group name.
 *
 * @param {Object} item - A Kubernetes resource object.
 * @returns {React.ReactNode} - A link to the resource.
 */
export function inventoryNameLink(item: HelmResourceKind): React.ReactNode {
  const kind = item.kind;
  const groupName = item.groupName;
  const pluralName = PluralName(kind);

  // Flux types
  const allowedDomain = 'toolkit.fluxcd.io';
  if (groupName === allowedDomain || groupName.endsWith(`.${allowedDomain}`)) {
    const routeName =
      groupName === allowedDomain ? 'toolkit' : groupName.substring(0, groupName.indexOf('.'));

    return (
      <Link
        routeName={routeName}
        params={{
          pluralName: pluralName,
          name: item.metadata.name,
          namespace: item.metadata.namespace,
        }}
      >
        {item.metadata.name}
      </Link>
    );
  }

  // Standard k8s types
  const resourceClass = K8s.ResourceClasses[kind];
  if (resourceClass) {
    const resource = new resourceClass(item);
    // skip namespaced details link when cluster-scoped resource has no namespace
    const canBuildLink = !(resource.isNamespaced && !item.metadata.namespace);
    if (canBuildLink && resource?.getDetailsLink?.()) {
      return <Link kubeObject={resource}>{item.metadata.name}</Link>;
    }
    return item.metadata.name;
  }

  // Custom resources
  return (
    <Link
      routeName="customresource"
      params={{
        crName: item.metadata.name,
        crd: `${pluralName}.${groupName}`,
        namespace: item.metadata.namespace || '-',
      }}
    >
      {item.metadata.name}
    </Link>
  );
}
