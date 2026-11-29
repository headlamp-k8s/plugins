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

/**
 * Redacts common secret and credential patterns from a string before it is
 * sent to an LLM or rendered in the UI.
 *
 * Patterns covered:
 * - PEM-encoded certificates and private keys (-----BEGIN … -----END …-----)
 * - JWT tokens (three-part base64url strings starting with eyJ…)
 * - AWS access key IDs (AKIA… / ASIA…) and named AWS credential fields
 * - HTTP Authorization / X-Api-Key / X-Auth-Token headers
 * - Kubernetes kubeconfig inline certificate/key data (base64 fields)
 * - Generic key=value / key: value pairs whose key name suggests a credential
 *   (password, token, secret, api_key, access_key, private_key, …)
 *
 * Each match is replaced with `[REDACTED]`. The original string is never
 * modified; a new string is returned.
 *
 * @param input - Raw text that may contain credentials or secret material.
 * @returns A copy of the input with recognized secret patterns replaced.
 */
export function redactSecrets(input: string): string {
  let out = input;

  // Kubernetes Secret payloads first: redact every value under `data` /
  // `stringData` regardless of the key name (the generic key-name patterns
  // below only catch credential-sounding keys and would miss entries like
  // `DATABASE_URL` or `session`). Covers both `-o json` and `-o yaml` output.
  out = redactKubernetesSecretValues(out);

  // PEM blocks — run first so private-key content is gone before the
  // generic key-value patterns could match individual lines inside them.
  out = redactPemBlocks(out);

  // JWT tokens: three base64url segments separated by dots.
  // The first two start with "eyJ" (base64 of '{"').
  out = redactJwts(out);

  // AWS long-lived and temporary access key IDs.
  out = out.replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, '[REDACTED]');

  // AWS environment/JSON credential names are explicit because underscores
  // prevent the generic key-name pattern's word boundary from matching them.
  out = out.replace(
    /"(AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)"(\s*:\s*)"[^"]*"/gi,
    '"$1"$2"[REDACTED]"'
  );
  out = out.replace(
    /\b(AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_SESSION_TOKEN)(\s*[:=]\s*)[^\r\n]+/gi,
    '$1$2[REDACTED]'
  );

  // High-confidence provider token formats with distinctive prefixes. These
  // have negligible false-positive risk and cover credentials the generic
  // key-name patterns miss when they appear as bare values.
  // GitHub personal access / OAuth / app tokens.
  out = out.replace(/\b(gh[posur]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, '[REDACTED]');
  // Google API keys.
  out = out.replace(/\bAIza[0-9A-Za-z_-]{35}\b/g, '[REDACTED]');
  // Google OAuth client secrets.
  out = out.replace(/\bGOCSPX-[A-Za-z0-9_-]{10,}\b/g, '[REDACTED]');
  // Slack tokens.
  out = out.replace(/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, '[REDACTED]');
  // OpenAI / Stripe-style secret keys (sk-..., including sk-proj-...).
  out = out.replace(/\b(sk|rk)-[A-Za-z0-9_-]{20,}\b/g, '[REDACTED]');
  // Azure Storage account keys and connection-string key material.
  out = out.replace(
    /\b(AccountKey|SharedAccessKey|SharedAccessSignature)\s*=\s*[^;"'\s]+/gi,
    '$1=[REDACTED]'
  );

  // HTTP Authorization / credential headers — JSON-quoted form first so the
  // quoted key and value are matched before the unquoted fallback below.
  // e.g. "Authorization": "Bearer eyJ..." → "Authorization": "[REDACTED]"
  out = out.replace(
    /"(authorization|x-api-key|x-auth-token)"(\s*:\s*)"[^"]*"/gi,
    '"$1"$2"[REDACTED]"'
  );

  // HTTP Authorization / credential headers in YAML/plain-text (unquoted key).
  // Match everything to end of line so multi-token values like "Bearer <tok>"
  // are fully redacted rather than just the scheme word.
  out = out.replace(
    /\b(authorization|x-api-key|x-auth-token)(\s*:\s*)[^\r\n]+/gi,
    '$1$2[REDACTED]'
  );

  // Kubernetes kubeconfig inline base64 certificate / key fields.
  out = out.replace(
    /\b(certificate-authority-data|client-certificate-data|client-key-data|client-certificate|client-key)\s*:\s*\S+/gi,
    '$1: [REDACTED]'
  );

  // Generic credential key/value — JSON-quoted form first.
  // Covers "password": "s3cr3t", "token": "abc 123", etc.
  // Values in JSON can contain spaces, so match [^"]* rather than \S+.
  out = out.replace(
    /"(password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|bearer)"(\s*:\s*)"[^"]*"/gi,
    '"$1"$2"[REDACTED]"'
  );

  // Generic credential key=value or key: value patterns (unquoted / YAML / env-var).
  // Matches common secret-sounding key names and redacts through end-of-line so
  // YAML/plain-text values containing spaces cannot leak trailing words.
  // Capture the separator including surrounding whitespace in group $2 and replay
  // it so the output preserves the original style exactly:
  //   passwd=s3cr3t    → passwd=[REDACTED]
  //   password: hunter → password: [REDACTED]
  // Negative lookahead prevents double-redacting already-replaced values.
  out = out.replace(
    /\b(password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|bearer)(?![^\S\r\n]*[:=][^\S\r\n]*\[REDACTED\])([^\S\r\n]*[:=][^\S\r\n]*)[^\r\n]+/gi,
    '$1$2[REDACTED]'
  );

  return out;
}

/**
 * Returns the end of a run of base64url characters (`[A-Za-z0-9_-]`).
 *
 * @param text - Text being scanned.
 * @param from - Index where the run starts.
 * @returns Index after the last base64url character.
 */
function base64UrlRunEnd(text: string, from: number): number {
  let end = from;
  while (end < text.length) {
    const code = text.charCodeAt(end);
    const isBase64Url =
      (code >= 48 && code <= 57) || // 0-9
      (code >= 65 && code <= 90) || // A-Z
      (code >= 97 && code <= 122) || // a-z
      code === 95 || // _
      code === 45; // -
    if (!isBase64Url) break;
    end++;
  }
  return end;
}

/**
 * Replaces JWTs (`eyJ<b64>.eyJ<b64>.<b64>`) with `[REDACTED]`.
 *
 * Matches `/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g` in linear
 * time; that regex is quadratic on long runs of `eyJ`.
 *
 * @param text - Text that may contain JWTs.
 * @returns The text with each JWT replaced.
 */
function redactJwts(text: string): string {
  let out = '';
  let copied = 0;
  let search = 0;
  for (;;) {
    const start = text.indexOf('eyJ', search);
    if (start === -1) break;
    // The dots aren't base64url, so each segment must span a whole run.
    const headerEnd = base64UrlRunEnd(text, start + 3);
    const payloadStart = headerEnd + 4;
    const payloadEnd = base64UrlRunEnd(text, payloadStart);
    const signatureEnd = base64UrlRunEnd(text, payloadEnd + 1);
    const isJwt =
      headerEnd > start + 3 &&
      text.startsWith('.eyJ', headerEnd) &&
      payloadEnd > payloadStart &&
      text[payloadEnd] === '.' &&
      signatureEnd > payloadEnd + 1;
    if (!isJwt) {
      // Any later `eyJ` in the same run shares this header end and fails too.
      search = Math.max(headerEnd, start + 1);
      continue;
    }
    out += text.slice(copied, start) + '[REDACTED]';
    copied = search = signatureEnd;
  }
  return out + text.slice(copied);
}

// The two scanners below replace regexes that were quadratic on adversarial
// input (`/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g` and
// /```json\s*([\s\S]*?)```/gi) with linear scans that match the same text.

/**
 * Returns the index after a `[A-Z ]+-----` PEM label starting at `from`.
 *
 * @param text - Text being scanned.
 * @param from - Index where the label should start.
 * @returns Index after the closing dashes, or -1 when there is no label.
 */
function matchPemLabel(text: string, from: number): number {
  let end = from;
  while (end < text.length) {
    const code = text.charCodeAt(end);
    if (code !== 32 && (code < 65 || code > 90)) break;
    end++;
  }
  return end > from && text.startsWith('-----', end) ? end + 5 : -1;
}

/**
 * Replaces `-----BEGIN X----- ... -----END Y-----` blocks with `[REDACTED]`.
 *
 * @param text - Text that may contain PEM blocks.
 * @returns The text with each PEM block replaced.
 */
function redactPemBlocks(text: string): string {
  const begin = '-----BEGIN ';
  const end = '-----END ';
  let out = '';
  let copied = 0;
  let search = 0;
  for (;;) {
    const blockStart = text.indexOf(begin, search);
    if (blockStart === -1) break;
    const headerEnd = matchPemLabel(text, blockStart + begin.length);
    if (headerEnd === -1) {
      search = blockStart + 1;
      continue;
    }
    let blockEnd = -1;
    for (let footer = text.indexOf(end, headerEnd); footer !== -1; ) {
      blockEnd = matchPemLabel(text, footer + end.length);
      if (blockEnd !== -1) break;
      footer = text.indexOf(end, footer + 1);
    }
    // Later blocks start after this header, so they cannot find a footer either.
    if (blockEnd === -1) break;
    out += text.slice(copied, blockStart) + '[REDACTED]';
    copied = search = blockEnd;
  }
  return out + text.slice(copied);
}

/**
 * Replaces each ```json fenced block using `replacer`.
 *
 * @param text - Text that may contain fenced JSON blocks.
 * @param replacer - Receives the whole block and its body after leading whitespace.
 * @returns The text with each block replaced.
 */
function replaceFencedJsonBlocks(
  text: string,
  replacer: (block: string, body: string) => string
): string {
  const opening = /```json/gi;
  let out = '';
  let copied = 0;
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    let bodyStart = opening.lastIndex;
    while (bodyStart < text.length && /\s/.test(text[bodyStart])) bodyStart++;
    const close = text.indexOf('```', bodyStart);
    // Later blocks open after this one, so they cannot find a closing fence either.
    if (close === -1) break;
    out +=
      text.slice(copied, match.index) +
      replacer(text.slice(match.index, close + 3), text.slice(bodyStart, close));
    copied = opening.lastIndex = close + 3;
  }
  return out + text.slice(copied);
}

/**
 * Redacts every value under `data` / `stringData` of Kubernetes Secret objects.
 *
 * Unlike the key-name heuristics, this removes secret material even when the
 * data keys are arbitrary (e.g. `DATABASE_URL`, `session`). Handles both JSON
 * (`kubectl -o json`, including `List` responses) and YAML (`-o yaml`) output.
 * Input that does not look like a Secret is returned unchanged so ConfigMaps
 * and unrelated payloads are not over-redacted.
 *
 * @param input - Raw text that may contain one or more Kubernetes Secrets.
 * @returns The input with Secret data values replaced by `[REDACTED]`.
 */
function redactKubernetesSecretValues(input: string): string {
  // Cheap early-out: only act when the text mentions a Secret kind. Matches
  // both the singular `Secret` kind and the apiserver's list kind
  // `SecretList` (returned by e.g. `GET /api/v1/namespaces/{ns}/secrets`).
  if (!/\bkind\b["\s]*:\s*["']?Secret(List)?\b/i.test(input)) {
    return input;
  }

  const fencedJson = replaceFencedJsonBlocks(input, (block, body) => {
    try {
      const parsed: unknown = JSON.parse(body.trim());
      return redactSecretsInParsedJson(parsed)
        ? `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``
        : block;
    } catch {
      return block;
    }
  });
  if (fencedJson !== input) return fencedJson;

  const trimmed = input.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (redactSecretsInParsedJson(parsed)) {
        return JSON.stringify(parsed, null, 2);
      }
      return input;
    } catch {
      // Not valid JSON — fall through to the YAML line scanner.
    }
  }

  return redactKubernetesSecretValuesYaml(input);
}

/**
 * Recursively redacts `data` / `stringData` values of Secret objects in a
 * parsed JSON structure. Mutates the value in place.
 *
 * @param value - Parsed JSON value to walk.
 * @returns Whether any redaction was applied.
 */
function redactSecretsInParsedJson(value: unknown): boolean {
  let changed = false;

  if (Array.isArray(value)) {
    for (const item of value) {
      changed = redactSecretsInParsedJson(item) || changed;
    }
    return changed;
  }

  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;

    if (obj.kind === 'Secret') {
      changed = redactSecretDataFields(obj) || changed;
    }

    // The apiserver's `SecretList` (e.g. `GET /api/v1/namespaces/{ns}/secrets`)
    // nests bare Secret objects under `items` that omit their own `kind`,
    // unlike `kubectl -o json`'s generic `List` wrapper used in tests below.
    if (obj.kind === 'SecretList' && Array.isArray(obj.items)) {
      for (const item of obj.items as unknown[]) {
        if (item && typeof item === 'object') {
          changed = redactSecretDataFields(item as Record<string, unknown>) || changed;
        }
      }
    }

    for (const key of Object.keys(obj)) {
      changed = redactSecretsInParsedJson(obj[key]) || changed;
    }
  }

  return changed;
}

/**
 * Redacts the `data` / `stringData` fields of a single Secret-shaped object.
 *
 * @param obj - A parsed Secret object (or a `SecretList` item, which has the
 *   same shape but omits its own `kind`).
 * @returns Whether any redaction was applied.
 */
function redactSecretDataFields(obj: Record<string, unknown>): boolean {
  let changed = false;
  for (const field of ['data', 'stringData'] as const) {
    const bag = obj[field];
    if (bag && typeof bag === 'object' && !Array.isArray(bag)) {
      for (const key of Object.keys(bag as Record<string, unknown>)) {
        (bag as Record<string, unknown>)[key] = '[REDACTED]';
        changed = true;
      }
    }
  }
  return redactLastAppliedConfiguration(obj) || changed;
}

/**
 * Annotation `kubectl apply` writes with the full applied manifest. On a
 * Secret it holds a copy of `data` / `stringData`.
 */
const LAST_APPLIED_ANNOTATION = 'kubectl.kubernetes.io/last-applied-configuration';

/**
 * Replaces the `kubectl.kubernetes.io/last-applied-configuration` annotation
 * of a Secret-shaped object with `[REDACTED]`, in place.
 *
 * @param obj - A Secret object or a `SecretList` item.
 * @returns Whether the annotation was present and redacted.
 */
function redactLastAppliedConfiguration(obj: Record<string, unknown>): boolean {
  const metadata = obj.metadata;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return false;
  const annotations = (metadata as Record<string, unknown>).annotations;
  if (!annotations || typeof annotations !== 'object' || Array.isArray(annotations)) return false;
  if (!Object.prototype.hasOwnProperty.call(annotations, LAST_APPLIED_ANNOTATION)) return false;
  (annotations as Record<string, unknown>)[LAST_APPLIED_ANNOTATION] = '[REDACTED]';
  return true;
}

/**
 * Line-based fallback that redacts `data` / `stringData` blocks of YAML Secret
 * documents. Over-redaction is preferred to leakage, so once a `Secret` kind is
 * seen the block scan stays active until a non-Secret `kind` or document break.
 *
 * @param input - YAML text that may contain Secret documents.
 * @returns The YAML with Secret data values replaced by `[REDACTED]`.
 */
function redactKubernetesSecretValuesYaml(input: string): string {
  const documents = input.split(/(^\s*---\s*$)/m);
  return documents
    .map(document => {
      if (
        /^\s*---\s*$/.test(document) ||
        // Matches both a single Secret document and a SecretList document
        // (the `-o yaml` shape for `GET /api/.../secrets`, a single document
        // with a top-level `kind: SecretList` and secrets nested under
        // `items`). The line scanner below redacts `data`/`stringData`
        // blocks wherever they appear, so no further List-specific handling
        // is needed once the document passes this gate.
        !/^\s*(?:-\s*)?kind:\s*["']?Secret(List)?["']?\s*$/m.test(document)
      ) {
        return document;
      }
      return redactSecretYamlDocument(document);
    })
    .join('');
}

/**
 * Finds the object each line of a YAML document belongs to: the document
 * itself or one item of its top-level `items` list. Only a `kind` key at the
 * object's own key column counts, so nested `kind` fields (annotations,
 * ownerReferences) are ignored and the key order does not matter.
 *
 * Model input often holds several manifests in separate code fences with no
 * `---` between them, so a fence line also starts a new top-level object. An
 * object that has more than one `kind` (manifests pasted one after another)
 * stays a Secret once one of them is a Secret.
 *
 * @param lines - Lines of one YAML document, without line terminators.
 * @returns The object index of each line and the `kind` of each object
 *   (`null` when the object has no `kind`).
 */
function yamlObjectKinds(lines: string[]): {
  objectOfLine: number[];
  kinds: Array<string | null>;
} {
  const kinds: Array<string | null> = [null];
  const keyColumns: Array<number | null> = [null];
  const objectOfLine: number[] = [];
  let root = 0;
  let current = 0;
  let itemsColumn: number | null = null;
  let dashColumn: number | null = null;

  for (const line of lines) {
    if (/^\s*(?:```|~~~)/.test(line)) {
      kinds.push(null);
      keyColumns.push(null);
      root = kinds.length - 1;
      current = root;
      itemsColumn = null;
      dashColumn = null;
      objectOfLine.push(current);
      continue;
    }
    // A `-` alone on its line starts an item whose key column is the one of
    // its first key, on the next line.
    const dashOnlyMatch = line.match(/^(\s*)-\s*$/);
    if (dashOnlyMatch) {
      const lineIndent = dashOnlyMatch[1].length;
      if (
        itemsColumn !== null &&
        (dashColumn === null ? lineIndent >= itemsColumn : lineIndent === dashColumn)
      ) {
        dashColumn = lineIndent;
        kinds.push(null);
        keyColumns.push(null);
        current = kinds.length - 1;
      }
      objectOfLine.push(current);
      continue;
    }
    const keyMatch = line.match(/^(\s*)(-\s+)?([^\s#].*)$/);
    if (keyMatch) {
      const isItem = keyMatch[2] !== undefined;
      const lineIndent = keyMatch[1].length;
      const keyColumn = lineIndent + (keyMatch[2]?.length ?? 0);
      if (itemsColumn !== null) {
        if (
          isItem &&
          (dashColumn === null ? lineIndent >= itemsColumn : lineIndent === dashColumn)
        ) {
          dashColumn = lineIndent;
          kinds.push(null);
          keyColumns.push(keyColumn);
          current = kinds.length - 1;
        } else if (!isItem && keyColumn <= itemsColumn) {
          itemsColumn = null;
          dashColumn = null;
          current = root;
        }
      }
      if (keyColumns[current] === null) keyColumns[current] = keyColumn;
      if (keyColumn === keyColumns[current]) {
        const kindMatch = keyMatch[3].match(/^kind\s*:\s*["']?([^"'\s]+)["']?\s*$/);
        if (kindMatch && !isSecretKind(kinds[current])) kinds[current] = kindMatch[1];
        if (current === root && !isItem && /^items\s*:\s*$/.test(keyMatch[3])) {
          itemsColumn = keyColumn;
          dashColumn = null;
        }
      }
    }
    objectOfLine.push(current);
  }
  return { objectOfLine, kinds };
}

/**
 * Reports whether a YAML `kind` value is a Secret or a SecretList.
 *
 * @param kind - The `kind` of a YAML object, or `null` when it has none.
 * @returns Whether the kind is `Secret` or `SecretList`.
 */
function isSecretKind(kind: string | null): boolean {
  return kind !== null && /^Secret(List)?$/.test(kind);
}

/**
 * Redacts data blocks in one YAML document already identified as a Secret.
 *
 * @param input - One Kubernetes Secret YAML document.
 * @returns YAML with data and stringData values replaced.
 */
function redactSecretYamlDocument(input: string): string {
  const rawLines = input.split('\n');
  // CRLF input: scan each line without its `\r` and put it back afterwards.
  const lines = rawLines.map(line => (line.endsWith('\r') ? line.slice(0, -1) : line));
  // A List mixing Secrets and other kinds only loses the annotation on its
  // Secrets; objects without a `kind` (SecretList items) are treated as Secrets.
  const { objectOfLine, kinds } = yamlObjectKinds(lines);
  let dataBlockIndent: number | null = null;
  let blockScalarIndent: number | null = null;

  const redacted = lines.map((line, index) => {
    const eol = rawLines[index].endsWith('\r') ? '\r' : '';
    const indent = line.match(/^\s*/)?.[0].length ?? 0;
    if (blockScalarIndent !== null) {
      if (line.trim() === '' || indent > blockScalarIndent) return eol;
      blockScalarIndent = null;
    }
    const objectKind = kinds[objectOfLine[index]];

    // `kubectl apply` keeps the whole manifest, data included, in this
    // annotation. Drop its value and any indented continuation lines.
    const lastAppliedMatch = line.match(
      /^(\s*)(["']?)kubectl\.kubernetes\.io\/last-applied-configuration\2[ \t]*:(?:\s.*)?$/
    );
    if (lastAppliedMatch && (objectKind === null || isSecretKind(objectKind))) {
      blockScalarIndent = lastAppliedMatch[1].length;
      return `${lastAppliedMatch[1]}${LAST_APPLIED_ANNOTATION}: [REDACTED]${eol}`;
    }

    const dataMatch = line.match(/^(\s*)(data|stringData):\s*$/);
    if (dataMatch) {
      dataBlockIndent = dataMatch[1].length;
      return line + eol;
    }

    if (dataBlockIndent !== null && line.trim() !== '') {
      const entryMatch = line.match(/^(\s*)([^\s:][^:]*):\s*(.*)$/);
      if (entryMatch) {
        const entryIndent = entryMatch[1].length;
        if (entryIndent > dataBlockIndent) {
          if (/^[|>][-+]?\s*$/.test(entryMatch[3])) blockScalarIndent = entryIndent;
          return `${entryMatch[1]}${entryMatch[2]}: [REDACTED]${eol}`;
        }
        // Dedented back out of the data block; leave sibling keys intact.
        dataBlockIndent = null;
      }
    }

    return line + eol;
  });

  return redacted.join('\n');
}

/**
 * Returns a deep redacted copy of a JSON-like value.
 *
 * @param value - Structured tool result or nested JSON-compatible value.
 * @returns A deep copy with strings and Kubernetes Secret payloads redacted.
 */
export function redactSecretsInValue(value: unknown): unknown {
  if (typeof value === 'string') return redactSecrets(value);
  if (Array.isArray(value)) return value.map(redactSecretsInValue);
  if (!value || typeof value !== 'object') return value;

  const copy: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    copy[key] = redactSecretsInValue(item);
  }
  if (copy.kind === 'Secret') {
    redactSecretDataFieldsInPlace(copy);
  }
  // The apiserver's `SecretList` nests bare Secret objects under `items` that
  // omit their own `kind`, so they are not caught by the check above.
  if (copy.kind === 'SecretList' && Array.isArray(copy.items)) {
    for (const item of copy.items as unknown[]) {
      if (item && typeof item === 'object') {
        redactSecretDataFieldsInPlace(item as Record<string, unknown>);
      }
    }
  }
  return copy;
}

/**
 * Replaces the `data` / `stringData` fields of a Secret-shaped object with
 * `[REDACTED]` values, in place.
 *
 * @param obj - A Secret object (or a `SecretList` item, which has the same
 *   shape but omits its own `kind`).
 */
function redactSecretDataFieldsInPlace(obj: Record<string, unknown>): void {
  for (const field of ['data', 'stringData'] as const) {
    const bag = obj[field];
    if (bag && typeof bag === 'object' && !Array.isArray(bag)) {
      obj[field] = Object.fromEntries(
        Object.keys(bag as Record<string, unknown>).map(key => [key, '[REDACTED]'])
      );
    }
  }
  redactLastAppliedConfiguration(obj);
}
