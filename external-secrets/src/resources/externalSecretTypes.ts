import { Condition } from './conditions';

export interface RemoteRef {
  key: string;
  property?: string;
  version?: string;
}

export interface ExternalSecretData {
  secretKey: string;
  remoteRef: RemoteRef;
}

export interface SecretStoreRef {
  name: string;
  kind?: string;
}

/** A generator referenced by spec.dataFrom[].sourceRef.generatorRef. */
export interface GeneratorRef {
  apiVersion?: string;
  kind?: string;
  name?: string;
}

export interface ExternalSecretSourceRef {
  storeRef?: SecretStoreRef;
  generatorRef?: GeneratorRef;
}

export interface ExternalSecretDataFrom {
  extract?: RemoteRef;
  find?: {
    path?: string;
    name?: {
      regexp?: string;
    };
    tags?: Record<string, string>;
  };
  sourceRef?: ExternalSecretSourceRef;
}

export interface ExternalSecretSpec {
  refreshInterval?: string;
  refreshPolicy?: string;
  secretStoreRef?: SecretStoreRef;
  target?: {
    name?: string;
    creationPolicy?: string;
    deletionPolicy?: string;
  };
  data?: ExternalSecretData[];
  dataFrom?: ExternalSecretDataFrom[];
}

export interface ExternalSecretStatus {
  refreshTime?: string;
  syncedResourceVersion?: string;
  conditions?: Condition[];
}

/** The referenced store name, or '-' when the reference is absent. */
export function getStoreName(spec: ExternalSecretSpec | undefined): string {
  return spec?.secretStoreRef?.name || '-';
}

/** The referenced store kind. ESO defaults an absent kind to SecretStore. */
export function getStoreKind(spec: ExternalSecretSpec | undefined): string {
  return spec?.secretStoreRef?.kind || 'SecretStore';
}

/**
 * The store shown in the UI. An absent reference is a plain dash, so a missing
 * name is not presented as SecretStore/-.
 */
export function formatStoreRef(spec: ExternalSecretSpec | undefined): string {
  const name = getStoreName(spec);
  if (name === '-') {
    return '-';
  }
  return `${getStoreKind(spec)}/${name}`;
}

/** `key=value` pairs for a find.tags selector, or undefined when none are set. */
export function formatTagSelector(tags: Record<string, string> | undefined): string | undefined {
  if (!tags) {
    return undefined;
  }
  const parts = Object.entries(tags).map(([key, value]) => `${key}=${value}`);
  if (parts.length === 0) {
    return undefined;
  }
  return parts.join(', ');
}

/** Generator kind and name, or undefined when the reference is empty. */
export function formatGeneratorRef(generator: GeneratorRef | undefined): string | undefined {
  if (!generator?.kind && !generator?.name) {
    return undefined;
  }
  if (generator.kind && generator.name) {
    return `${generator.kind}/${generator.name}`;
  }
  return generator.kind || generator.name;
}

/**
 * Remote reference text for one spec.dataFrom entry. extract, find (path,
 * name regexp, tags), and sourceRef.generatorRef are all shown; anything else
 * is a dash. formatTags wraps a tag selector so the caller can translate the
 * label (the default prefix is the English "tags:").
 */
export function formatDataFromRemoteRef(
  entry: ExternalSecretDataFrom,
  formatTags: (selector: string) => string = selector => `tags: ${selector}`
): string {
  if (entry.extract?.key) {
    return entry.extract.key;
  }

  const parts: string[] = [];
  if (entry.find?.path) {
    parts.push(entry.find.path);
  }
  if (entry.find?.name?.regexp) {
    parts.push(entry.find.name.regexp);
  }
  const tags = formatTagSelector(entry.find?.tags);
  if (tags) {
    parts.push(formatTags(tags));
  }
  if (parts.length > 0) {
    return parts.join(', ');
  }

  return formatGeneratorRef(entry.sourceRef?.generatorRef) || '-';
}

/**
 * The name of the Kubernetes Secret an ExternalSecret syncs into. ESO defaults
 * the target name to the ExternalSecret's own name when spec.target.name is
 * not set.
 */
export function getTargetSecretName(
  spec: ExternalSecretSpec | undefined,
  resourceName: string
): string {
  return spec?.target?.name || resourceName;
}
