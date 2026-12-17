import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { archiveFilename, isValidReleaseVersion, releaseInfo } from './prepare-plugin-release.mjs';

export const DEFAULT_REPOSITORY = 'headlamp-k8s/plugins';

// Published releases that predate the current `<sanitized-package-name>-<version>.tar.gz`
// naming convention or live in metadata-only directories (source maintained elsewhere).
export const HISTORICAL_ARCHIVE_NAMES = new Map([
  ['example-change-logo/0.0.1', 'change-logo-0.0.1.tar.gz'],
  ['flux/0.1.0-beta-1', 'flux-0.1.0-beta-1.tar.gz'],
  ['flux/0.1.0-beta-2', 'flux-0.1.0-beta-2.tar.gz'],
  ['flux/0.2.0', 'flux-0.2.0.tar.gz'],
  ['kompose/0.1.0-beta', 'headlamp-k8s-kompose-0.1.0-beta.tgz'],
  ['opencost/0.1.0', 'headlamp-k8s-opencost-0.1.0.tgz'],
  ['opencost/0.1.1', 'headlamp-k8s-opencost-0.1.1.tgz'],
]);

// Headlamp plugin metadata fields allowed in `<plugin>/<version>/artifacthub-pkg.yml`.
const ALLOWED_TOP_LEVEL_KEYS = new Set([
  'version',
  'name',
  'displayName',
  'createdAt',
  'description',
  'logoURL',
  'homeURL',
  'license',
  'keywords',
  'readme',
  'changes',
  'maintainers',
  'screenshots',
  'deprecated',
  'prerelease',
  'annotations',
]);

const ALLOWED_EXTRA_FILE_URL_PREFIXES = [
  '/kubernetes/minikube/releases/download/',
  '/crc-org/vfkit/releases/download/',
];

const ALLOWED_CHANGE_KINDS = new Set([
  'added',
  'changed',
  'deprecated',
  'removed',
  'fixed',
  'security',
]);

const ALLOWED_DISTROS = new Set([
  'in-cluster',
  'web',
  'docker-desktop',
  'desktop',
  'linux',
  'windows',
  'mac',
  'app',
]);

const KNOWN_PLUGIN_ANNOTATIONS = new Set([
  'headlamp/plugin/archive-url',
  'headlamp/plugin/archive-checksum',
  'headlamp/plugin/version-compat',
  'headlamp/plugin/distro-compat',
]);

const ALLOWED_METADATA_FILENAMES = new Set(['artifacthub-pkg.yml', 'artifacthub-pkg.yaml']);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype', '<<']);

// Escape table aligned with gopkg.in/yaml.v2 (used by Artifact Hub); intentionally omits `\/`.
const DOUBLE_ESCAPES = {
  '"': '"',
  '\\': '\\',
  ' ': ' ',
  a: '\u0007',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  e: '\u001b',
  0: '\0',
  N: '\u0085',
  _: '\u00a0',
  L: '\u2028',
  P: '\u2029',
};

const DOC_START_RE = /^---(?:[ \t]+(?:#.*)?)?$/;
const DOC_END_RE = /^\.\.\.(?:[ \t]+(?:#.*)?)?$/;
const YAML_NULL_RE = /^(?:~|null|Null|NULL)$/;
const YAML_TRUE_RE = /^(?:true|True|TRUE)$/;
const YAML_FALSE_RE = /^(?:false|False|FALSE)$/;
const YAML_DEC_INT_RE = /^[+-]?\d+$/;
const YAML_OCT_INT_RE = /^[+-]?0o[0-7]+$/;
const YAML_HEX_INT_RE = /^[+-]?0x[0-9a-fA-F]+$/;
const YAML_FLOAT_RE = /^(?:[+-]?(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|[+-]?\d+[eE][+-]?\d+)$/;
const YAML_INF_RE = /^[+-]?\.(?:inf|Inf|INF)$/;
const YAML_NAN_RE = /^\.(?:nan|NaN|NAN)$/;

const SEMVER_OPERATORS = new Set(['<=', '>=', '~>', '<', '>', '=', '^', '~']);
const SEMVER_OP_PREFIX_RE = /^(<=|>=|~>|<|>|=|\^|~)(.+)$/;
const SEMVER_PARTIAL_RE =
  /^(?:\*|x|X|v?(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?|\.(?:x|X|\*))?|\.(?:x|X|\*)(?:\.(?:x|X|\*))?)?)$/;
const SHA256_ANNOTATION_RE = /^(?:SHA256|sha256):([a-f0-9]{64})$/;
const ZERO_SHA256 = '0'.repeat(64);
const RFC3339_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const EXTRA_FILE_KEY_RE =
  /^headlamp\/plugin\/extra-files\/(0|[1-9]\d*)\/(url|checksum|arch|output\/([^/\s]+)\/(input|output))$/;

function assertPrintableYamlSource(source) {
  let lineNo = 1;
  for (let i = 0; i < source.length; i++) {
    const code = source.charCodeAt(i);
    if (code === 0x0a) {
      lineNo++;
      continue;
    }
    // Reject YAML 1.1 Unicode line breaks (U+0085, U+2028, U+2029) so raw line boundaries
    // cannot diverge from Artifact Hub's gopkg.in/yaml.v2 scanner.
    if (code === 0x2028 || code === 0x2029) {
      const hex = code.toString(16).toUpperCase().padStart(4, '0');
      throw new Error(
        `YAML line ${lineNo}: Unicode line separator U+${hex} is not allowed in YAML source`
      );
    }
    if (
      code === 0x09 ||
      code === 0x0d ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd)
    ) {
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const low = source.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        i++;
        continue;
      }
      throw new Error(`YAML line ${lineNo}: invalid lone surrogate in source`);
    }
    const hex = code.toString(16).toUpperCase().padStart(4, '0');
    throw new Error(`YAML line ${lineNo}: non-printable character U+${hex} is not allowed in YAML source`);
  }
}

function trimYamlWs(value) {
  return value.replace(/^[ \t]+|[ \t]+$/g, '');
}

function trimYamlWsStart(value) {
  return value.replace(/^[ \t]+/, '');
}

function trimYamlWsEnd(value) {
  return value.replace(/[ \t]+$/, '');
}

function stripTrailingComment(raw, fromIndex) {
  for (let i = fromIndex; i < raw.length; i++) {
    if (raw[i] === '#' && (i === 0 || raw[i - 1] === ' ' || raw[i - 1] === '\t')) {
      return trimYamlWsEnd(raw.slice(0, i));
    }
  }
  return trimYamlWsEnd(raw);
}

function stripInlineComment(raw) {
  let start = 0;
  while (start < raw.length && (raw[start] === ' ' || raw[start] === '\t')) start++;
  if (start >= raw.length) return '';

  const first = raw[start];
  if (first === '"') {
    for (let i = start + 1; i < raw.length; i++) {
      if (raw[i] === '\\') i++;
      else if (raw[i] === '"') return stripTrailingComment(raw, i + 1);
    }
    return trimYamlWsEnd(raw);
  }
  if (first === "'") {
    for (let i = start + 1; i < raw.length; i++) {
      if (raw[i] === "'") {
        if (raw[i + 1] === "'") i++;
        else return stripTrailingComment(raw, i + 1);
      }
    }
    return trimYamlWsEnd(raw);
  }
  return stripTrailingComment(raw, start);
}

function parseDoubleQuoted(raw, lineNo) {
  if (!raw.endsWith('"') || raw.length < 2) {
    throw new Error(`YAML line ${lineNo}: unterminated double-quoted string`);
  }
  let out = '';
  for (let i = 1; i < raw.length - 1; i++) {
    const ch = raw[i];
    if (ch === '"') {
      throw new Error(`YAML line ${lineNo}: unexpected unescaped double quote inside string`);
    }
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i++;
    if (i >= raw.length - 1) {
      throw new Error(`YAML line ${lineNo}: incomplete escape sequence`);
    }
    const esc = raw[i];
    if (Object.prototype.hasOwnProperty.call(DOUBLE_ESCAPES, esc)) {
      out += DOUBLE_ESCAPES[esc];
      continue;
    }
    if (esc === 'x' || esc === 'u' || esc === 'U') {
      const len = esc === 'x' ? 2 : esc === 'u' ? 4 : 8;
      const hex = raw.slice(i + 1, i + 1 + len);
      if (hex.length !== len || !/^[0-9a-fA-F]+$/.test(hex)) {
        throw new Error(`YAML line ${lineNo}: invalid \\${esc} escape`);
      }
      const cp = Number.parseInt(hex, 16);
      if ((esc === 'u' || esc === 'U') && (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff))) {
        throw new Error(`YAML line ${lineNo}: invalid Unicode code point in \\${esc} escape`);
      }
      out += esc === 'U' ? String.fromCodePoint(cp) : String.fromCharCode(cp);
      i += len;
      continue;
    }
    throw new Error(`YAML line ${lineNo}: unsupported escape "\\${esc}"`);
  }
  return out;
}

function parseSingleQuoted(raw, lineNo) {
  if (!raw.endsWith("'") || raw.length < 2) {
    throw new Error(`YAML line ${lineNo}: unterminated single-quoted string`);
  }
  let out = '';
  for (let i = 1; i < raw.length - 1; i++) {
    if (raw[i] === "'") {
      if (i + 1 < raw.length - 1 && raw[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        throw new Error(`YAML line ${lineNo}: unexpected single quote inside single-quoted string`);
      }
    } else {
      out += raw[i];
    }
  }
  return out;
}

function rejectUnsupportedPrefix(trimmed, lineNo) {
  if (/^[&*!]/.test(trimmed)) {
    throw new Error(`YAML line ${lineNo}: anchors, aliases, and custom tags are not supported`);
  }
}

function assertValidPlainScalar(cleaned, lineNo, { isFirst = true } = {}) {
  if (isFirst) {
    if (/^[#@`%&*!,[\]{}|>]/.test(cleaned)) {
      throw new Error(
        `YAML line ${lineNo}: plain scalar cannot start with "${cleaned[0]}" — quote the value`
      );
    }
    if (/^[-?:](?:[ \t]|$)/.test(cleaned)) {
      throw new Error(
        `YAML line ${lineNo}: plain scalar cannot start with "${cleaned[0]}" followed by whitespace or end of line — quote the value`
      );
    }
  }
  if (/(?:^|[ \t])[^: \t]*:(?:[ \t]|$)/.test(cleaned) || /:[ \t]/.test(cleaned) || cleaned.endsWith(':')) {
    throw new Error(
      `YAML line ${lineNo}: unquoted scalar contains ": " or trailing ":" — quote the value`
    );
  }
}

function resolvePlainScalar(cleaned) {
  if (YAML_NULL_RE.test(cleaned)) return null;
  if (YAML_TRUE_RE.test(cleaned)) return true;
  if (YAML_FALSE_RE.test(cleaned)) return false;
  if (YAML_DEC_INT_RE.test(cleaned)) return Number.parseInt(cleaned, 10);
  if (YAML_OCT_INT_RE.test(cleaned)) {
    const sign = cleaned.startsWith('-') ? -1 : 1;
    return sign * Number.parseInt(cleaned.replace(/^[+-]?0o/, ''), 8);
  }
  if (YAML_HEX_INT_RE.test(cleaned)) {
    const sign = cleaned.startsWith('-') ? -1 : 1;
    return sign * Number.parseInt(cleaned.replace(/^[+-]?0x/, ''), 16);
  }
  if (YAML_FLOAT_RE.test(cleaned)) return Number.parseFloat(cleaned);
  if (YAML_INF_RE.test(cleaned)) return cleaned.startsWith('-') ? -Infinity : Infinity;
  if (YAML_NAN_RE.test(cleaned)) return Number.NaN;
  return cleaned;
}

function parseInlineScalar(raw, lineNo, { resolveTypes = true } = {}) {
  const cleaned = trimYamlWs(stripInlineComment(raw));
  if (cleaned === '') return null;
  if (resolveTypes && YAML_NULL_RE.test(cleaned)) return null;
  rejectUnsupportedPrefix(cleaned, lineNo);
  if (cleaned.startsWith('"')) return parseDoubleQuoted(cleaned, lineNo);
  if (cleaned.startsWith("'")) return parseSingleQuoted(cleaned, lineNo);
  if (cleaned.startsWith('[') || cleaned.startsWith('{')) {
    throw new Error(`YAML line ${lineNo}: inline flow collections are not supported; use block YAML syntax`);
  }
  assertValidPlainScalar(cleaned, lineNo);
  return resolveTypes ? resolvePlainScalar(cleaned) : cleaned;
}

function splitMappingEntry(text, lineNo) {
  if (text.startsWith('"') || text.startsWith("'")) {
    const quote = text[0];
    let end = -1;
    for (let i = 1; i < text.length; i++) {
      if (quote === '"') {
        if (text[i] === '\\') i++;
        else if (text[i] === '"') {
          end = i;
          break;
        }
      } else if (text[i] === "'") {
        if (text[i + 1] === "'") i++;
        else {
          end = i;
          break;
        }
      }
    }
    if (end === -1) return null;
    let colon = end + 1;
    while (colon < text.length && (text[colon] === ' ' || text[colon] === '\t')) colon++;
    if (
      text[colon] !== ':' ||
      (colon < text.length - 1 && text[colon + 1] !== ' ' && text[colon + 1] !== '\t')
    ) {
      return null;
    }
    const rawKey = text.slice(0, end + 1);
    const key =
      quote === '"' ? parseDoubleQuoted(rawKey, lineNo) : parseSingleQuoted(rawKey, lineNo);
    return { key, rest: trimYamlWs(text.slice(colon + 1)) };
  }

  for (let i = 0; i < text.length; i++) {
    if (text[i] === '#' && (i === 0 || text[i - 1] === ' ' || text[i - 1] === '\t')) {
      return null;
    }
    if (text[i] === ':' && (i === text.length - 1 || text[i + 1] === ' ' || text[i + 1] === '\t')) {
      const rawKey = trimYamlWs(text.slice(0, i));
      if (!rawKey) throw new Error(`YAML line ${lineNo}: empty mapping key`);
      rejectUnsupportedPrefix(rawKey, lineNo);
      assertValidPlainScalar(rawKey, lineNo);
      return { key: rawKey, rest: trimYamlWs(text.slice(i + 1)) };
    }
  }
  return null;
}

function setMappingKey(obj, key, value, lineNo) {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new Error(`YAML line ${lineNo}: disallowed key "${key}"`);
  }
  if (Object.prototype.hasOwnProperty.call(obj, key)) {
    throw new Error(`YAML line ${lineNo}: duplicate key "${key}"`);
  }
  obj[key] = value;
}

function countIndent(line, lineNo) {
  let indent = 0;
  while (indent < line.length) {
    if (line[indent] === ' ') indent++;
    else if (line[indent] === '\t') {
      throw new Error(`YAML line ${lineNo}: tabs are not allowed for indentation`);
    } else break;
  }
  return indent;
}

function findClosingQuote(raw, quote) {
  for (let i = 1; i < raw.length; i++) {
    if (quote === '"') {
      if (raw[i] === '\\') i++;
      else if (raw[i] === '"') return i;
    } else if (raw[i] === "'") {
      if (raw[i + 1] === "'") i++;
      else return i;
    }
  }
  return -1;
}

function hasTrailingUnescapedBackslash(text) {
  let count = 0;
  for (let i = text.length - 1; i >= 0 && text[i] === '\\'; i--) count++;
  return count % 2 === 1;
}

/**
 * Parses a block-style Artifact Hub metadata YAML document without external dependencies.
 * Rejects non-printable characters, Unicode line breaks, duplicate keys, tab indentation,
 * anchors/aliases, inline flow collections, merge keys, and multi-document streams.
 */
export function parseArtifactHubYaml(source) {
  if (typeof source !== 'string') throw new Error('YAML input must be a string');
  const withoutBom = source.startsWith('\uFEFF') ? source.slice(1) : source;
  assertPrintableYamlSource(withoutBom);
  const normalizedSource = withoutBom.replace(/\r\n?/g, '\n');
  const lines =
    normalizedSource === ''
      ? []
      : (normalizedSource.endsWith('\n') ? normalizedSource.slice(0, -1) : normalizedSource).split(
          '\n'
        );
  let index = 0;

  function assertNoLeadingTab(line, lineNo) {
    let i = 0;
    while (i < line.length && line[i] === ' ') i++;
    if (i < line.length && line[i] === '\t') {
      throw new Error(`YAML line ${lineNo}: tabs are not allowed for indentation`);
    }
  }

  function skipIgnorable() {
    while (index < lines.length) {
      assertNoLeadingTab(lines[index], index + 1);
      const trimmed = trimYamlWs(lines[index]);
      if (trimmed === '' || trimmed.startsWith('#')) {
        index++;
        continue;
      }
      break;
    }
  }

  function peekNextSignificant() {
    let i = index;
    while (i < lines.length) {
      assertNoLeadingTab(lines[i], i + 1);
      const trimmed = trimYamlWs(lines[i]);
      if (trimmed === '' || trimmed.startsWith('#')) {
        i++;
        continue;
      }
      if (DOC_END_RE.test(lines[i])) {
        return null;
      }
      if (DOC_START_RE.test(lines[i])) {
        throw new Error(`YAML line ${i + 1}: multiple documents are not supported`);
      }
      const indent = countIndent(lines[i], i + 1);
      return { lineIndex: i, indent, text: lines[i].slice(indent) };
    }
    return null;
  }

  function parseBlockScalar(header, parentIndent, headerLineNo) {
    const match = /^([|>])([+-]?)([1-9]?)$/.exec(header) || /^([|>])([1-9]?)([+-]?)$/.exec(header);
    if (!match) {
      throw new Error(`YAML line ${headerLineNo}: invalid block scalar header "${header}"`);
    }
    const style = match[1];
    const chomp =
      match[2] === '+' || match[2] === '-'
        ? match[2]
        : match[3] === '+' || match[3] === '-'
          ? match[3]
          : '';
    const explicitIndent = /^[1-9]$/.test(match[2])
      ? Number(match[2])
      : /^[1-9]$/.test(match[3])
        ? Number(match[3])
        : 0;

    let blockIndent = explicitIndent > 0 ? parentIndent + explicitIndent : null;
    let maxLeadingBlankSpaces = 0;
    const rawLines = [];
    while (index < lines.length) {
      const line = lines[index];
      let spaces = 0;
      while (spaces < line.length && line[spaces] === ' ') spaces++;

      if (trimYamlWs(line) === '') {
        if (spaces < line.length && line[spaces] === '\t') {
          if (blockIndent === null || spaces < blockIndent) {
            throw new Error(`YAML line ${index + 1}: tabs are not allowed for indentation`);
          }
        }
        if (blockIndent === null) {
          if (spaces > maxLeadingBlankSpaces) maxLeadingBlankSpaces = spaces;
        }
        rawLines.push({ blank: true, text: '' });
        index++;
        continue;
      }

      if (DOC_START_RE.test(line) || DOC_END_RE.test(line)) {
        break;
      }

      if (blockIndent === null) {
        if (spaces < line.length && line[spaces] === '\t' && spaces <= parentIndent) {
          throw new Error(`YAML line ${index + 1}: tabs are not allowed for indentation`);
        }
        if (spaces <= parentIndent) break;
        if (maxLeadingBlankSpaces > spaces) {
          throw new Error(
            `YAML line ${index + 1}: leading blank line is more indented than block scalar content`
          );
        }
        blockIndent = spaces;
      } else if (spaces < blockIndent) {
        if (spaces < line.length && line[spaces] === '\t') {
          throw new Error(`YAML line ${index + 1}: tabs are not allowed for indentation`);
        }
        break;
      }
      rawLines.push({ blank: false, text: line.slice(blockIndent) });
      index++;
    }

    let trailingBlanks = 0;
    while (rawLines.length > 0 && rawLines[rawLines.length - 1].blank) {
      rawLines.pop();
      trailingBlanks++;
    }
    if (rawLines.length === 0) {
      return chomp === '+' ? '\n'.repeat(trailingBlanks) : '';
    }

    let result;
    if (style === '|') {
      result = rawLines.map(entry => (entry.blank ? '' : entry.text)).join('\n');
    } else {
      let out = '';
      let lastNonBlankMoreIndented = false;
      for (let i = 0; i < rawLines.length; i++) {
        const cur = rawLines[i];
        if (cur.blank) {
          out += '\n';
          continue;
        }
        const curMoreIndented = cur.text.startsWith(' ') || cur.text.startsWith('\t');
        if (i === 0) {
          out += cur.text;
          lastNonBlankMoreIndented = curMoreIndented;
          continue;
        }
        const prev = rawLines[i - 1];
        if (prev.blank) {
          out += lastNonBlankMoreIndented || curMoreIndented ? `\n${cur.text}` : cur.text;
        } else {
          out += lastNonBlankMoreIndented || curMoreIndented ? `\n${cur.text}` : ` ${cur.text}`;
        }
        lastNonBlankMoreIndented = curMoreIndented;
      }
      result = out;
    }

    if (chomp === '-') return result;
    if (chomp === '+') return result + '\n' + '\n'.repeat(trailingBlanks);
    return result + '\n';
  }

  function parseMultilineQuoted(initialRest, parentIndent, lineNo) {
    const quote = initialRest[0];
    if (findClosingQuote(initialRest, quote) !== -1) {
      const cleaned = trimYamlWs(stripInlineComment(initialRest));
      return quote === '"' ? parseDoubleQuoted(cleaned, lineNo) : parseSingleQuoted(cleaned, lineNo);
    }

    let combined = initialRest;
    while (index < lines.length) {
      let blankCount = 0;
      while (index < lines.length) {
        const line = lines[index];
        assertNoLeadingTab(line, index + 1);
        if (trimYamlWs(line) === '') {
          blankCount++;
          index++;
          continue;
        }
        break;
      }
      if (index >= lines.length) {
        throw new Error(
          `YAML line ${lineNo}: unterminated ${quote === '"' ? 'double' : 'single'}-quoted string`
        );
      }
      const line = lines[index];
      if (DOC_START_RE.test(line) || DOC_END_RE.test(line)) {
        throw new Error(
          `YAML line ${lineNo}: unterminated ${quote === '"' ? 'double' : 'single'}-quoted string`
        );
      }
      const indent = countIndent(line, index + 1);
      if (indent <= parentIndent) {
        throw new Error(
          `YAML line ${lineNo}: unterminated ${quote === '"' ? 'double' : 'single'}-quoted string`
        );
      }
      const cont = trimYamlWs(line.slice(indent));
      index++;

      if (quote === '"' && blankCount === 0 && hasTrailingUnescapedBackslash(combined)) {
        combined = combined.slice(0, -1) + cont;
      } else {
        const joiner = blankCount > 0 ? '\n'.repeat(blankCount) : ' ';
        combined = trimYamlWsEnd(combined) + joiner + cont;
      }

      const closeIdx = findClosingQuote(combined, quote);
      if (closeIdx !== -1) {
        const trailing = trimYamlWs(stripTrailingComment(combined.slice(closeIdx + 1), 0));
        if (trailing !== '') {
          throw new Error(
            `YAML line ${index}: unexpected characters after closing ${quote === '"' ? 'double' : 'single'} quote`
          );
        }
        const literal = combined.slice(0, closeIdx + 1);
        return quote === '"'
          ? parseDoubleQuoted(literal, lineNo)
          : parseSingleQuoted(literal, lineNo);
      }
    }

    throw new Error(
      `YAML line ${lineNo}: unterminated ${quote === '"' ? 'double' : 'single'}-quoted string`
    );
  }

  function parseValue(rest, parentIndent, lineNo) {
    const trimmedRest = trimYamlWs(rest);
    if (trimmedRest.startsWith('"') || trimmedRest.startsWith("'")) {
      return parseMultilineQuoted(trimmedRest, parentIndent, lineNo);
    }

    const cleaned = trimYamlWs(stripInlineComment(rest));
    if (cleaned === '') {
      const next = peekNextSignificant();
      if (!next || next.indent < parentIndent) return null;
      if (
        next.indent === parentIndent &&
        next.text.startsWith('-') &&
        (next.text.length === 1 || next.text[1] === ' ')
      ) {
        return parseSequence(next.indent);
      }
      if (next.indent > parentIndent) {
        return parseNode(next.indent, parentIndent);
      }
      return null;
    }
    if (cleaned.startsWith('|') || cleaned.startsWith('>')) {
      return parseBlockScalar(cleaned, parentIndent, lineNo);
    }
    const isUnquotedPlain = !cleaned.startsWith('[') && !cleaned.startsWith('{');
    const hasInlineComment = cleaned !== trimmedRest;
    const scalar = parseInlineScalar(rest, lineNo, { resolveTypes: !isUnquotedPlain });
    if (typeof scalar === 'string' && isUnquotedPlain) {
      let combined = scalar;
      let multiline = false;
      if (!hasInlineComment) {
        while (index < lines.length) {
          let probe = index;
          let blankCount = 0;
          while (probe < lines.length && trimYamlWs(lines[probe]) === '') {
            assertNoLeadingTab(lines[probe], probe + 1);
            blankCount++;
            probe++;
          }
          if (probe >= lines.length) break;
          assertNoLeadingTab(lines[probe], probe + 1);
          const trimmedProbe = trimYamlWs(lines[probe]);
          if (trimmedProbe.startsWith('#')) break;
          if (DOC_START_RE.test(lines[probe]) || DOC_END_RE.test(lines[probe])) break;
          const indent = countIndent(lines[probe], probe + 1);
          const text = lines[probe].slice(indent);
          if (indent <= parentIndent) break;
          if (splitMappingEntry(text, probe + 1)) break;
          index = probe + 1;
          const contRaw = trimYamlWs(text);
          const cont = trimYamlWs(stripTrailingComment(contRaw, 0));
          assertValidPlainScalar(cont, probe + 1, { isFirst: false });
          combined += blankCount > 0 ? `${'\n'.repeat(blankCount)}${cont}` : ` ${cont}`;
          multiline = true;
          if (cont !== contRaw) break;
        }
      }
      return multiline ? combined : resolvePlainScalar(combined);
    }
    return scalar;
  }

  function parseSequence(expectedIndent) {
    const arr = [];
    while (true) {
      const next = peekNextSignificant();
      if (!next || next.indent < expectedIndent) break;
      if (next.indent > expectedIndent) {
        throw new Error(`YAML line ${next.lineIndex + 1}: unexpected indentation in sequence`);
      }
      if (next.text.startsWith('-\t')) {
        throw new Error(`YAML line ${next.lineIndex + 1}: tabs are not allowed after "-" in sequence`);
      }
      if (!(next.text === '-' || next.text.startsWith('- '))) break;

      const lineNo = next.lineIndex + 1;
      index = next.lineIndex + 1;
      const afterDash = next.text.slice(1);
      const trimmedAfter = trimYamlWs(afterDash);

      if (trimmedAfter === '' || trimmedAfter.startsWith('#')) {
        const child = peekNextSignificant();
        arr.push(!child || child.indent <= expectedIndent ? null : parseNode(child.indent, expectedIndent));
        continue;
      }

      let leadingSpaces = 0;
      while (leadingSpaces < afterDash.length && afterDash[leadingSpaces] === ' ') leadingSpaces++;
      if (leadingSpaces < afterDash.length && afterDash[leadingSpaces] === '\t') {
        throw new Error(`YAML line ${lineNo}: tabs are not allowed after "-" in sequence`);
      }
      const entryText = afterDash.slice(leadingSpaces);
      const itemIndent = expectedIndent + 1 + leadingSpaces;
      const mapEntry = splitMappingEntry(entryText, lineNo);
      if (mapEntry) {
        const obj = Object.create(null);
        setMappingKey(obj, mapEntry.key, parseValue(mapEntry.rest, itemIndent, lineNo), lineNo);
        parseMappingRemainder(obj, itemIndent);
        arr.push(obj);
      } else {
        arr.push(parseValue(entryText, expectedIndent, lineNo));
      }
    }
    return arr;
  }

  function parseMappingRemainder(obj, expectedIndent) {
    while (true) {
      const next = peekNextSignificant();
      if (!next || next.indent < expectedIndent) break;
      if (next.indent > expectedIndent) {
        throw new Error(`YAML line ${next.lineIndex + 1}: unexpected indentation in mapping`);
      }
      if (next.text === '-' || next.text.startsWith('- ') || next.text.startsWith('-\t')) break;

      const lineNo = next.lineIndex + 1;
      const entry = splitMappingEntry(next.text, lineNo);
      if (!entry) {
        throw new Error(`YAML line ${lineNo}: expected "key: value" mapping entry`);
      }
      index = next.lineIndex + 1;
      setMappingKey(obj, entry.key, parseValue(entry.rest, expectedIndent, lineNo), lineNo);
    }
    return obj;
  }

  function parseNode(expectedIndent, parentIndent) {
    const next = peekNextSignificant();
    if (!next) return Object.create(null);
    if (next.text === '-' || next.text.startsWith('- ') || next.text.startsWith('-\t')) {
      return parseSequence(expectedIndent);
    }
    if (!splitMappingEntry(next.text, next.lineIndex + 1)) {
      const lineNo = next.lineIndex + 1;
      index = next.lineIndex + 1;
      return parseValue(next.text, parentIndent, lineNo);
    }
    return parseMappingRemainder(Object.create(null), expectedIndent);
  }

  skipIgnorable();
  if (index < lines.length && DOC_START_RE.test(lines[index])) {
    index++;
    skipIgnorable();
  }
  const first = peekNextSignificant();
  if (!first) throw new Error('YAML document is empty');
  if (first.indent !== 0) {
    throw new Error(`YAML line ${first.lineIndex + 1}: root mapping must not be indented`);
  }
  if (first.text === '-' || first.text.startsWith('- ') || first.text.startsWith('-\t')) {
    throw new Error(`YAML line ${first.lineIndex + 1}: root document must be a mapping`);
  }
  const parsed = parseMappingRemainder(Object.create(null), 0);
  skipIgnorable();
  if (index < lines.length && DOC_END_RE.test(lines[index])) {
    index++;
    skipIgnorable();
    if (index < lines.length) {
      throw new Error(`YAML line ${index + 1}: multiple documents are not supported`);
    }
  }
  const leftover = peekNextSignificant();
  if (leftover) {
    throw new Error(`YAML line ${leftover.lineIndex + 1}: unexpected trailing content`);
  }
  return parsed;
}

function isValidRfc3339(value) {
  if (typeof value !== 'string') return false;
  const match = RFC3339_RE.exec(value);
  if (!match) return false;
  const [, yearS, monthS, dayS, hourS, minS, secS, tz] = match;
  const [year, month, day, hour, min, sec] = [yearS, monthS, dayS, hourS, minS, secS].map(Number);
  if (month < 1 || month > 12 || hour > 23 || min > 59 || sec > 59) return false;
  const dt = new Date(Date.UTC(year, month - 1, day, hour, min, sec));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() + 1 !== month || dt.getUTCDate() !== day) {
    return false;
  }
  if (tz !== 'Z') {
    const tzHour = Number(tz.slice(1, 3));
    const tzMin = Number(tz.slice(4, 6));
    if (tzHour > 23 || tzMin > 59) return false;
  }
  return true;
}

function isValidHttpsUrl(value) {
  if (typeof value !== 'string' || value.trim() !== value || /[\u0000-\u0020\u007f]/.test(value)) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.length > 0 &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

function isSafeRelativePath(value) {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (value.includes('\0') || value.startsWith('/') || value.startsWith('\\')) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  return value.split(/[\\/]/).every(seg => seg !== '' && seg !== '.' && seg !== '..');
}

function isAllowedExtraFileUrl(value) {
  if (!isValidHttpsUrl(value)) return false;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (
    parsed.origin !== 'https://github.com' ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.href !== value
  ) {
    return false;
  }
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(parsed.pathname);
  } catch {
    return false;
  }
  if (decodedPath.includes('\\') || decodedPath.includes('\0')) return false;
  if (decodedPath.split('/').some(seg => seg === '.' || seg === '..')) return false;
  return ALLOWED_EXTRA_FILE_URL_PREFIXES.some(
    prefix => parsed.pathname.startsWith(prefix) && parsed.pathname.length > prefix.length
  );
}

function assertNonEmptyString(value, fieldName, errors) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push(`Field "${fieldName}" must be a non-empty string`);
    return false;
  }
  return true;
}

function isValidSemverRange(value) {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) return false;
  for (const rawGroup of value.split('||')) {
    const group = rawGroup.trim();
    if (!group) return false;
    const tokens = group.split(/\s+/);
    // In node-semver, hyphen ranges are anchored to the entire || clause.
    if (tokens.includes('-')) {
      if (
        tokens.length !== 3 ||
        tokens[1] !== '-' ||
        !SEMVER_PARTIAL_RE.test(tokens[0]) ||
        !SEMVER_PARTIAL_RE.test(tokens[2])
      ) {
        return false;
      }
      continue;
    }
    for (let i = 0; i < tokens.length; ) {
      const token = tokens[i];
      if (SEMVER_OPERATORS.has(token)) {
        if (i + 1 >= tokens.length || !SEMVER_PARTIAL_RE.test(tokens[i + 1])) return false;
        i += 2;
        continue;
      }
      const opMatch = SEMVER_OP_PREFIX_RE.exec(token);
      if (opMatch) {
        if (!SEMVER_PARTIAL_RE.test(opMatch[2])) return false;
        i += 1;
        continue;
      }
      if (SEMVER_PARTIAL_RE.test(token)) {
        i += 1;
        continue;
      }
      return false;
    }
  }
  return true;
}

function assertAllowedKeys(obj, allowedKeys, pathLabel, errors) {
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) errors.push(`Unknown field "${pathLabel}.${key}"`);
  }
}

function isPlainMapping(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isForbiddenPropertyName(segment) {
  return FORBIDDEN_KEYS.has(segment) || segment in Object.prototype;
}

function validateExtraFiles(annotations, errors) {
  const groups = new Map();
  for (const [key, value] of Object.entries(annotations)) {
    if (!key.startsWith('headlamp/plugin/extra-files/')) continue;
    const match = EXTRA_FILE_KEY_RE.exec(key);
    if (!match) {
      errors.push(`Invalid extra-files annotation key "${key}"`);
      continue;
    }
    const [, idx, subKey, outputName, outputProp] = match;
    if (!groups.has(idx)) groups.set(idx, { outputs: new Map() });
    const group = groups.get(idx);
    if (outputName) {
      if (
        !isSafeRelativePath(outputName) ||
        !/^[A-Za-z0-9._-]+$/.test(outputName) ||
        isForbiddenPropertyName(outputName)
      ) {
        errors.push(`Annotation "${key}" has unsafe output key "${outputName}"`);
        continue;
      }
      if (!group.outputs.has(outputName)) group.outputs.set(outputName, {});
      group.outputs.get(outputName)[outputProp] = value;
    } else {
      group[subKey] = value;
    }
  }

  for (const [idx, group] of groups.entries()) {
    const prefix = `headlamp/plugin/extra-files/${idx}`;
    if (!isAllowedExtraFileUrl(group.url)) {
      errors.push(`Annotation "${prefix}/url" must be an allowed https:// extra-file download URL`);
    }
    const checksumMatch =
      typeof group.checksum === 'string' ? SHA256_ANNOTATION_RE.exec(group.checksum) : null;
    if (!checksumMatch || checksumMatch[1] === ZERO_SHA256) {
      errors.push(
        `Annotation "${prefix}/checksum" must match "SHA256:<64 lowercase hex characters>" (or "sha256:...")`
      );
    }
    if (typeof group.arch !== 'string' || !/^[a-z0-9_-]+\/[a-z0-9_-]+$/.test(group.arch)) {
      errors.push(`Annotation "${prefix}/arch" must have format "<os>/<arch>"`);
    }
    if (group.outputs.size === 0) {
      errors.push(`Annotation group "${prefix}" must define at least one output mapping`);
    }
    for (const [name, mapping] of group.outputs.entries()) {
      if (!isSafeRelativePath(mapping.input)) {
        errors.push(`Annotation "${prefix}/output/${name}/input" must be a safe relative path`);
      }
      if (!isSafeRelativePath(mapping.output)) {
        errors.push(`Annotation "${prefix}/output/${name}/output" must be a safe relative path`);
      }
    }
  }
}

/**
 * Validates one `<plugin>/<version>/artifacthub-pkg.yml` (or `.yaml`) file offline.
 */
export async function validateArtifactHubMetadata(
  root,
  relativePath,
  {
    repository = DEFAULT_REPOSITORY,
    historicalArchiveNames = repository === DEFAULT_REPOSITORY
      ? HISTORICAL_ARCHIVE_NAMES
      : new Map(),
  } = {}
) {
  if (typeof relativePath !== 'string' || relativePath.length === 0) {
    throw new Error('Metadata file path is required');
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error(`Invalid repository "${repository}"`);
  }
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (normalized.startsWith('/') || normalized.split('/').includes('..')) {
    throw new Error(`Invalid metadata path "${relativePath}"`);
  }
  const segments = normalized.split('/');
  if (segments.length !== 3 || !ALLOWED_METADATA_FILENAMES.has(segments[2])) {
    throw new Error(
      `Artifact Hub metadata must be located at "<plugin>/<version>/artifacthub-pkg.yml" (or ".yaml"), got "${relativePath}"`
    );
  }
  const [plugin, dirVersion, fileName] = segments;

  const realRoot = await realpath(root);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(plugin)) {
    throw new Error('Invalid top-level plugin directory');
  }
  const pluginDirExpected = join(realRoot, plugin);
  const pluginDirReal = await realpath(pluginDirExpected);
  if (pluginDirReal !== pluginDirExpected) {
    throw new Error('Plugin must be a real top-level directory, not a symlink');
  }
  if (!isValidReleaseVersion(dirVersion)) {
    throw new Error(`Version directory "${dirVersion}" is not a valid semver release version`);
  }

  const historicalArchive = historicalArchiveNames.get(`${plugin}/${dirVersion}`);
  let packageName = null;
  let archive;
  if (historicalArchive) {
    archive = historicalArchive;
    try {
      const pkg = JSON.parse(await readFile(join(pluginDirReal, 'package.json'), 'utf8'));
      if (typeof pkg?.name === 'string') packageName = pkg.name;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  } else {
    const pluginRelease = await releaseInfo(realRoot, plugin);
    packageName = pluginRelease.packageName;
    archive = archiveFilename(pluginRelease.packageName, dirVersion);
  }

  const versionDirExpected = join(realRoot, plugin, dirVersion);
  const versionDirReal = await realpath(versionDirExpected);
  if (versionDirReal !== versionDirExpected) {
    throw new Error(`Version directory "${plugin}/${dirVersion}" must not be a symlink`);
  }

  const otherFileName =
    fileName === 'artifacthub-pkg.yml' ? 'artifacthub-pkg.yaml' : 'artifacthub-pkg.yml';
  let hasConflictingMetadataFile = false;
  try {
    await lstat(join(versionDirExpected, otherFileName));
    hasConflictingMetadataFile = true;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  if (hasConflictingMetadataFile) {
    throw new Error(
      `Directory "${plugin}/${dirVersion}" cannot contain both "artifacthub-pkg.yml" and "artifacthub-pkg.yaml"`
    );
  }

  const filePathExpected = join(versionDirExpected, fileName);
  const filePathReal = await realpath(filePathExpected);
  if (filePathReal !== filePathExpected) {
    throw new Error(`Metadata file "${normalized}" must not be a symlink`);
  }

  const metadata = parseArtifactHubYaml(await readFile(filePathReal, 'utf8'));
  const errors = [];

  for (const key of Object.keys(metadata)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) {
      errors.push(`Unsupported top-level Artifact Hub field "${key}"`);
    }
  }

  if (assertNonEmptyString(metadata.version, 'version', errors)) {
    if (!isValidReleaseVersion(metadata.version)) {
      errors.push(`Field "version" ("${metadata.version}") is not a valid semver release version`);
    }
    if (metadata.version !== dirVersion) {
      errors.push(
        `Field "version" ("${metadata.version}") must match directory version "${dirVersion}"`
      );
    }
  }

  if (assertNonEmptyString(metadata.name, 'name', errors)) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(metadata.name)) {
      errors.push(`Field "name" ("${metadata.name}") must match /^[a-z0-9][a-z0-9_-]*$/`);
    }
  }

  assertNonEmptyString(metadata.displayName, 'displayName', errors);
  assertNonEmptyString(metadata.description, 'description', errors);

  if (assertNonEmptyString(metadata.createdAt, 'createdAt', errors)) {
    if (!isValidRfc3339(metadata.createdAt)) {
      errors.push(`Field "createdAt" ("${metadata.createdAt}") must be a valid RFC 3339 timestamp`);
    }
  }

  if (metadata.logoURL !== undefined && !isValidHttpsUrl(metadata.logoURL)) {
    errors.push('Field "logoURL" must be a valid https:// URL');
  }
  if (metadata.homeURL !== undefined && !isValidHttpsUrl(metadata.homeURL)) {
    errors.push('Field "homeURL" must be a valid https:// URL');
  }
  if (metadata.license !== undefined) {
    assertNonEmptyString(metadata.license, 'license', errors);
  }
  if (metadata.readme !== undefined && typeof metadata.readme !== 'string') {
    errors.push('Field "readme" must be a string');
  }
  for (const boolKey of ['deprecated', 'prerelease']) {
    if (metadata[boolKey] !== undefined && typeof metadata[boolKey] !== 'boolean') {
      errors.push(`Field "${boolKey}" must be a YAML boolean (true or false)`);
    }
  }
  if (metadata.keywords !== undefined) {
    if (
      !Array.isArray(metadata.keywords) ||
      metadata.keywords.length === 0 ||
      metadata.keywords.some(item => typeof item !== 'string' || item.trim().length === 0)
    ) {
      errors.push('Field "keywords" must be a non-empty list of strings');
    }
  }

  if (metadata.changes !== undefined) {
    if (!Array.isArray(metadata.changes) || metadata.changes.length === 0) {
      errors.push('Field "changes" must be a non-empty list');
    } else {
      const changeKeys = new Set(['kind', 'description', 'links']);
      const linkKeys = new Set(['name', 'url']);
      for (let i = 0; i < metadata.changes.length; i++) {
        const entry = metadata.changes[i];
        if (!isPlainMapping(entry)) {
          errors.push(
            `Field "changes[${i}]" must be a mapping with "description" (and optional "kind"/"links")`
          );
          continue;
        }
        assertAllowedKeys(entry, changeKeys, `changes[${i}]`, errors);
        if (
          entry.kind !== undefined &&
          (typeof entry.kind !== 'string' || !ALLOWED_CHANGE_KINDS.has(entry.kind.toLowerCase()))
        ) {
          errors.push(
            `Field "changes[${i}].kind" must be one of: ${[...ALLOWED_CHANGE_KINDS].join(', ')}`
          );
        }
        assertNonEmptyString(entry.description, `changes[${i}].description`, errors);
        if (entry.links !== undefined) {
          if (!Array.isArray(entry.links)) {
            errors.push(`Field "changes[${i}].links" must be a list`);
          } else {
            for (let j = 0; j < entry.links.length; j++) {
              const link = entry.links[j];
              if (!isPlainMapping(link)) {
                errors.push(`Field "changes[${i}].links[${j}]" must be a mapping`);
                continue;
              }
              assertAllowedKeys(link, linkKeys, `changes[${i}].links[${j}]`, errors);
              assertNonEmptyString(link.name, `changes[${i}].links[${j}].name`, errors);
              if (!isValidHttpsUrl(link.url)) {
                errors.push(`Field "changes[${i}].links[${j}].url" must be a valid https:// URL`);
              }
            }
          }
        }
      }
    }
  }

  if (metadata.screenshots !== undefined) {
    if (!Array.isArray(metadata.screenshots)) {
      errors.push('Field "screenshots" must be a list');
    } else {
      const shotKeys = new Set(['title', 'url']);
      for (let i = 0; i < metadata.screenshots.length; i++) {
        const shot = metadata.screenshots[i];
        if (!isPlainMapping(shot)) {
          errors.push(`Field "screenshots[${i}]" must be a mapping with "title" and "url"`);
          continue;
        }
        assertAllowedKeys(shot, shotKeys, `screenshots[${i}]`, errors);
        assertNonEmptyString(shot.title, `screenshots[${i}].title`, errors);
        if (!isValidHttpsUrl(shot.url)) {
          errors.push(`Field "screenshots[${i}].url" must be a valid https:// URL`);
        }
      }
    }
  }

  if (metadata.maintainers !== undefined) {
    if (!Array.isArray(metadata.maintainers)) {
      errors.push('Field "maintainers" must be a list');
    } else {
      const maintKeys = new Set(['name', 'email']);
      for (let i = 0; i < metadata.maintainers.length; i++) {
        const maint = metadata.maintainers[i];
        if (!isPlainMapping(maint)) {
          errors.push(`Field "maintainers[${i}]" must be a mapping with "name" and "email"`);
          continue;
        }
        assertAllowedKeys(maint, maintKeys, `maintainers[${i}]`, errors);
        assertNonEmptyString(maint.name, `maintainers[${i}].name`, errors);
        assertNonEmptyString(maint.email, `maintainers[${i}].email`, errors);
      }
    }
  }

  // Require a sibling README.md unless a non-empty inline readme field is provided.
  const hasInlineReadme = typeof metadata.readme === 'string' && metadata.readme.trim().length > 0;
  if (!hasInlineReadme) {
    const readmeExpected = join(versionDirExpected, 'README.md');
    try {
      const readmeReal = await realpath(readmeExpected);
      if (readmeReal !== readmeExpected) {
        errors.push(`Sibling "${plugin}/${dirVersion}/README.md" must not be a symlink`);
      } else {
        const info = await stat(readmeReal);
        if (!info.isFile() || info.size === 0) {
          errors.push(`Sibling "${plugin}/${dirVersion}/README.md" must be a non-empty file`);
        }
      }
    } catch {
      errors.push(`Missing sibling README snapshot "${plugin}/${dirVersion}/README.md"`);
    }
  }

  const tag = `${plugin}-${dirVersion}`;
  const expectedArchiveUrl = `https://github.com/${repository}/releases/download/${tag}/${archive}`;
  let sha256 = null;

  const annotations = metadata.annotations;
  if (!isPlainMapping(annotations)) {
    errors.push('Field "annotations" must be a mapping');
  } else {
    for (const [key, value] of Object.entries(annotations)) {
      if (key.trim().length === 0) {
        errors.push('Annotation keys must be non-empty strings');
      } else if (key.split('/').some(seg => seg === '' || isForbiddenPropertyName(seg))) {
        errors.push(`Annotation "${key}" contains a disallowed path segment`);
      }
      if (typeof value !== 'string') errors.push(`Annotation "${key}" must be a string`);
      if (
        key.startsWith('headlamp/plugin/') &&
        !KNOWN_PLUGIN_ANNOTATIONS.has(key) &&
        !key.startsWith('headlamp/plugin/extra-files/')
      ) {
        errors.push(`Unknown Headlamp plugin annotation "${key}"`);
      }
    }

    const archiveUrl =
      typeof annotations['headlamp/plugin/archive-url'] === 'string'
        ? annotations['headlamp/plugin/archive-url']
        : '';
    if (!archiveUrl) {
      errors.push('Missing required annotation "headlamp/plugin/archive-url"');
    } else if (archiveUrl !== expectedArchiveUrl) {
      errors.push(
        `Annotation "headlamp/plugin/archive-url" must be "${expectedArchiveUrl}", got ${JSON.stringify(archiveUrl)}`
      );
    }

    const archiveChecksum =
      typeof annotations['headlamp/plugin/archive-checksum'] === 'string'
        ? annotations['headlamp/plugin/archive-checksum']
        : '';
    if (!archiveChecksum) {
      errors.push('Missing required annotation "headlamp/plugin/archive-checksum"');
    } else {
      const match = SHA256_ANNOTATION_RE.exec(archiveChecksum);
      if (!match || match[1] === ZERO_SHA256) {
        errors.push(
          'Annotation "headlamp/plugin/archive-checksum" must match "SHA256:<64 lowercase hex characters>" (or "sha256:...")'
        );
      } else {
        sha256 = match[1];
      }
    }

    const versionCompat =
      typeof annotations['headlamp/plugin/version-compat'] === 'string'
        ? annotations['headlamp/plugin/version-compat']
        : '';
    if (!versionCompat) {
      errors.push('Missing required annotation "headlamp/plugin/version-compat"');
    } else if (!isValidSemverRange(versionCompat)) {
      errors.push(
        `Annotation "headlamp/plugin/version-compat" ("${versionCompat}") must be a valid semver range`
      );
    }

    if (annotations['headlamp/plugin/distro-compat'] !== undefined) {
      const rawDistros =
        typeof annotations['headlamp/plugin/distro-compat'] === 'string'
          ? annotations['headlamp/plugin/distro-compat']
          : '';
      const parts = rawDistros.split(',').map(part => part.trim());
      if (parts.length === 0 || parts.some(part => part === '')) {
        errors.push('Annotation "headlamp/plugin/distro-compat" contains an empty entry');
      } else {
        const seen = new Set();
        for (const distro of parts) {
          if (!ALLOWED_DISTROS.has(distro)) {
            errors.push(
              `Unknown distro "${distro}" in "headlamp/plugin/distro-compat" (allowed: ${[...ALLOWED_DISTROS].join(', ')})`
            );
          }
          if (seen.has(distro)) {
            errors.push(`Duplicate distro "${distro}" in "headlamp/plugin/distro-compat"`);
          }
          seen.add(distro);
        }
      }
    }

    validateExtraFiles(annotations, errors);
  }

  if (errors.length > 0) {
    throw new Error(`Invalid Artifact Hub metadata in ${normalized}:\n- ${errors.join('\n- ')}`);
  }

  return {
    file: posix.normalize(normalized),
    plugin,
    version: dirVersion,
    packageName,
    tag,
    archive,
    archiveUrl: expectedArchiveUrl,
    sha256,
    metadata,
  };
}

export function command(program, args) {
  return execFileSync(program, args, {
    maxBuffer: 128 * 1024 * 1024,
    timeout: 300_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function isNotFoundError(error) {
  const details = `${error?.stderr?.toString?.() ?? ''}\n${error?.stdout?.toString?.() ?? ''}\n${error?.message ?? ''}`;
  return /\bHTTP 404\b|\b404 Not Found\b|"status"\s*:\s*"404"/.test(details);
}

/**
 * Verifies a validated Artifact Hub metadata entry against its GitHub release assets.
 *
 * Checks archive existence, SHA-256 digest equality, and optional presence of `.sigstore.json`
 * and `.intoto.jsonl` attachments (cryptographic verification still uses `cosign verify-blob`
 * and `gh attestation verify`).
 */
export function verifyReleaseMetadata(
  validated,
  {
    repository = DEFAULT_REPOSITORY,
    includeDrafts = false,
    allowMissingRelease = !includeDrafts,
    requireSignatureAttachments = includeDrafts,
  } = {},
  run = command
) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new Error(`Invalid repository "${repository}"`);
  }
  if (typeof validated?.tag !== 'string' || !/^[a-z0-9][A-Za-z0-9.-]*$/.test(validated.tag)) {
    throw new Error(`Invalid release tag "${validated?.tag}"`);
  }
  if (typeof validated?.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(validated.sha256)) {
    throw new Error('Validated metadata is missing a valid sha256 digest');
  }
  const endpoint = `repos/${repository}`;
  let release;

  if (includeDrafts) {
    const releases = JSON.parse(
      run('gh', ['api', '--paginate', '--slurp', `${endpoint}/releases?per_page=100`]).toString()
    ).flat();
    const matches = releases.filter(item => item.tag_name === validated.tag);
    if (matches.length > 1) {
      throw new Error(`Multiple GitHub releases found for tag "${validated.tag}"`);
    }
    release = matches[0] ?? null;
  } else {
    try {
      release = JSON.parse(
        run('gh', ['api', `${endpoint}/releases/tags/${validated.tag}`]).toString()
      );
    } catch (error) {
      if (isNotFoundError(error)) {
        // Distinguish an absent release tag from an inaccessible repository/404 auth failure.
        if (allowMissingRelease) {
          run('gh', ['api', `${endpoint}/releases?per_page=1`]);
        }
        release = null;
      } else {
        throw error;
      }
    }
  }

  if (!release) {
    if (allowMissingRelease) {
      return { status: 'unpublished', tag: validated.tag, hasSignatureAttachments: false };
    }
    throw new Error(`No GitHub release found for tag "${validated.tag}"`);
  }

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const archiveAssets = assets.filter(asset => asset.name === validated.archive);
  if (archiveAssets.length !== 1) {
    throw new Error(
      `Release "${validated.tag}" must contain exactly one "${validated.archive}" asset (found ${archiveAssets.length})`
    );
  }
  const archiveAsset = archiveAssets[0];
  if (archiveAsset.state !== 'uploaded') {
    throw new Error(
      `Release "${validated.tag}" asset "${validated.archive}" is not uploaded (state: ${archiveAsset.state})`
    );
  }

  let actualSha256;
  if (typeof archiveAsset.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(archiveAsset.digest)) {
    actualSha256 = archiveAsset.digest.slice('sha256:'.length);
  } else {
    if (!Number.isSafeInteger(archiveAsset.id) || archiveAsset.id <= 0) {
      throw new Error(`Release "${validated.tag}" asset "${validated.archive}" has an invalid ID`);
    }
    const bytes = run('gh', [
      'api',
      '-H',
      'Accept: application/octet-stream',
      `${endpoint}/releases/assets/${archiveAsset.id}`,
    ]);
    actualSha256 = createHash('sha256').update(bytes).digest('hex');
  }

  if (actualSha256 !== validated.sha256) {
    throw new Error(
      `Checksum mismatch for ${validated.file}: metadata has SHA256:${validated.sha256}, ` +
        `but release "${validated.tag}" asset "${validated.archive}" has SHA256:${actualSha256}`
    );
  }

  const requiredBundles = [
    `${validated.archive}.sigstore.json`,
    `${validated.archive}.intoto.jsonl`,
  ];
  const missingBundles = requiredBundles.filter(
    name => !assets.some(asset => asset.name === name && asset.state === 'uploaded')
  );
  if (requireSignatureAttachments && missingBundles.length > 0) {
    throw new Error(
      `Release "${validated.tag}" is missing signature/provenance attachment(s): ${missingBundles.join(', ')}`
    );
  }

  return {
    status: release.draft ? 'draft' : 'published',
    tag: validated.tag,
    sha256: actualSha256,
    hasSignatureAttachments: missingBundles.length === 0,
  };
}

function parseCliArgs(argv) {
  const options = {
    repository: process.env.GITHUB_REPOSITORY || DEFAULT_REPOSITORY,
    fromStdinNul: false,
    verifyPublishedRelease: false,
    verifyRelease: false,
    requireSignatureAttachments: false,
    allowMissingRelease: undefined,
    files: [],
  };

  let positionalOnly = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!positionalOnly && arg === '--') {
      positionalOnly = true;
      continue;
    }
    if (!positionalOnly && arg.startsWith('--')) {
      if (arg === '--from-stdin-nul') options.fromStdinNul = true;
      else if (arg === '--verify-published-release') options.verifyPublishedRelease = true;
      else if (arg === '--verify-release') options.verifyRelease = true;
      else if (arg === '--require-signature-attachments') options.requireSignatureAttachments = true;
      else if (arg === '--allow-missing-release') options.allowMissingRelease = true;
      else if (arg === '--repo') {
        const value = argv[++i];
        if (!value) throw new Error('--repo requires an <owner/repo> value');
        options.repository = value;
      } else {
        throw new Error(`Unknown option "${arg}"`);
      }
      continue;
    }
    options.files.push(arg);
  }
  if (
    (options.requireSignatureAttachments || options.allowMissingRelease) &&
    !options.verifyRelease &&
    !options.verifyPublishedRelease
  ) {
    throw new Error(
      '--require-signature-attachments and --allow-missing-release require --verify-release or --verify-published-release'
    );
  }
  return options;
}

async function readStdinNul() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks)
    .toString('utf8')
    .split('\0')
    .filter(item => item.length > 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseCliArgs(process.argv.slice(2));
    const files = options.fromStdinNul
      ? [...options.files, ...(await readStdinNul())]
      : options.files;

    if (files.length === 0) {
      if (options.fromStdinNul) {
        console.log('No Artifact Hub metadata files to validate.');
      } else {
        throw new Error(
          'Usage: validate-artifacthub-metadata.mjs [--verify-published-release|--verify-release] [--require-signature-attachments] [--repo owner/repo] [--from-stdin-nul] <path...>'
        );
      }
    } else {
      for (const file of files) {
        const validated = await validateArtifactHubMetadata(process.cwd(), file, {
          repository: options.repository,
        });
        if (options.verifyRelease || options.verifyPublishedRelease) {
          const includeDrafts = options.verifyRelease;
          const releaseCheck = verifyReleaseMetadata(validated, {
            repository: options.repository,
            includeDrafts,
            allowMissingRelease: options.allowMissingRelease ?? !includeDrafts,
            requireSignatureAttachments: options.requireSignatureAttachments || includeDrafts,
          });
          if (releaseCheck.status === 'unpublished') {
            console.log(
              `OK ${validated.file} (metadata valid; no published release yet for ${validated.tag})`
            );
          } else {
            const attachmentNote = releaseCheck.hasSignatureAttachments
              ? 'signature/provenance attachments present'
              : 'no signature/provenance attachments';
            console.log(
              `OK ${validated.file} (checksum matched ${releaseCheck.status} release ${validated.tag}; ${attachmentNote})`
            );
          }
        } else {
          console.log(`OK ${validated.file}`);
        }
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
