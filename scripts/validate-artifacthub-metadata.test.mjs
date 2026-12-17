import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  DEFAULT_REPOSITORY,
  parseArtifactHubYaml,
  validateArtifactHubMetadata,
  verifyReleaseMetadata,
} from './validate-artifacthub-metadata.mjs';

const VALID_SHA = 'a1'.repeat(32);
const OTHER_SHA = 'b2'.repeat(32);
const SCRIPT_PATH = resolve('scripts/validate-artifacthub-metadata.mjs');

function makeYaml({
  version = '0.3.1',
  name = 'headlamp_sample',
  displayName = 'Sample Plugin',
  createdAt = '"2026-12-16T21:00:00Z"',
  description = 'A sample Headlamp plugin.',
  archiveUrl = `https://github.com/${DEFAULT_REPOSITORY}/releases/download/sample-${version}/headlamp-k8s-sample-${version}.tar.gz`,
  checksum = `SHA256:${VALID_SHA}`,
  versionCompat = '">=0.30"',
  distroCompat = 'in-cluster,web,docker-desktop,desktop',
  extraAnnotations = '',
  extraTop = '',
} = {}) {
  const lines = [
    version !== null ? `version: ${version}` : null,
    name !== null ? `name: ${name}` : null,
    displayName !== null ? `displayName: ${displayName}` : null,
    createdAt !== null ? `createdAt: ${createdAt}` : null,
    description !== null ? `description: ${description}` : null,
    extraTop || null,
    'annotations:',
    archiveUrl !== null ? `  headlamp/plugin/archive-url: >-\n    ${archiveUrl}` : null,
    checksum !== null ? `  headlamp/plugin/archive-checksum: "${checksum}"` : null,
    versionCompat !== null ? `  headlamp/plugin/version-compat: ${versionCompat}` : null,
    distroCompat !== null ? `  headlamp/plugin/distro-compat: ${distroCompat}` : null,
    extraAnnotations || null,
  ].filter(Boolean);
  return `${lines.join('\n')}\n`;
}

async function setupFixture(t, {
  plugin = 'sample',
  packageName = '@headlamp-k8s/sample',
  pkgVersion = '0.3.1',
  dirVersion = '0.3.1',
  yamlContent = makeYaml({ version: dirVersion }),
  readmeContent = '# Sample Plugin\n',
} = {}) {
  const root = await mkdtemp(join(tmpdir(), 'ah-meta-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, plugin, dirVersion), { recursive: true });
  await writeFile(
    join(root, plugin, 'package.json'),
    JSON.stringify({
      name: packageName,
      version: pkgVersion,
      scripts: { build: 'headlamp-plugin build', package: 'headlamp-plugin package' },
    })
  );
  await writeFile(
    join(root, plugin, 'package-lock.json'),
    JSON.stringify({ packages: { '': { name: packageName, version: pkgVersion } } })
  );
  const rel = `${plugin}/${dirVersion}/artifacthub-pkg.yml`;
  if (yamlContent !== null) await writeFile(join(root, rel), yamlContent);
  if (readmeContent !== null) await writeFile(join(root, plugin, dirVersion, 'README.md'), readmeContent);
  return { root, rel };
}

test('parseArtifactHubYaml parses block mappings, sequences, quotes, comments, multiline scalars, and block scalars', () => {
  const parsed = parseArtifactHubYaml(`\uFEFF--- # document start comment
# leading comment
version: 1.0.0-alpha.1 # inline comment
name: 'headlamp_demo'
displayName: "Demo \\"Plugin\\"\\nLine 2"
description: >-
  para 1

    code

  para 2
homeURL: Manage user's clusters # note: test
license: "Multiline
  quoted string"
readme: |+
  # Title
  \ttabbed-content
  Line with # hash
keywords:
  - kubernetes # topic: platform
  - 'single''s'
  - 'a'''
changes:
  - kind: added
    description: null
      pointer handling
      - with bullet text
      ---
    links:
      - name: PR
        url: https://github.com/headlamp-k8s/plugins/pull/1#discussion
annotations:
  headlamp/plugin/archive-url: https://github.com/headlamp-k8s/plugins/releases/download/demo-1.0.0/demo-1.0.0.tar.gz
... # document end marker
`);

  assert.equal(parsed.version, '1.0.0-alpha.1');
  assert.equal(parsed.name, 'headlamp_demo');
  assert.equal(parsed.displayName, 'Demo "Plugin"\nLine 2');
  assert.equal(parsed.description, 'para 1\n\n  code\n\npara 2');
  assert.equal(parsed.homeURL, "Manage user's clusters");
  assert.equal(parsed.license, 'Multiline quoted string');
  assert.equal(parsed.readme, '# Title\n\ttabbed-content\nLine with # hash\n');
  assert.deepEqual(parsed.keywords, ['kubernetes', "single's", "a'"]);
  assert.equal(parsed.changes[0].kind, 'added');
  assert.equal(parsed.changes[0].description, 'null pointer handling - with bullet text ---');
  assert.equal(parsed.changes[0].links[0].url, 'https://github.com/headlamp-k8s/plugins/pull/1#discussion');
});

test('parseArtifactHubYaml rejects malformed YAML, unsupported syntax, and non-printable characters', () => {
  const cases = [
    ['duplicate key', 'version: 1.0.0\nversion: 2.0.0\n', /duplicate key/],
    ['tab indentation', 'annotations:\n\ta: "1"\n', /tabs are not allowed/],
    ['tab-only blank line', '\t\nversion: 1.0.0\n', /tabs are not allowed/],
    ['tab-indented comment', '\t# comment\nversion: 1.0.0\n', /tabs are not allowed/],
    ['tab blank line in block scalar', 'readme: |\n\t\n  # Title\n', /tabs are not allowed/],
    ['tab after sequence dash', 'keywords:\n  - \tkubernetes\n', /tabs are not allowed/],
    ['over-indented leading blank line in block scalar', 'readme: |\n    \n  # Title\n', /leading blank line is more indented/],
    ['anchor', 'version: &v 1.0.0\n', /anchors, aliases/],
    ['alias', 'version: *v\n', /anchors, aliases/],
    ['merge key', '<<: foo\n', /disallowed key/],
    ['prototype key', '__proto__: bad\n', /disallowed key/],
    ['multi-document', 'version: 1.0.0\n---\nversion: 2.0.0\n', /multiple documents/],
    ['second document after ...', 'version: 1.0.0\n...\nversion: 2.0.0\n', /multiple documents/],
    ['indented leading --- marker', '  ---\nversion: 1.0.0\n', /root mapping must not be indented/],
    ['sequence root', '- one\n- two\n', /root document must be a mapping/],
    ['empty document', '# only comments\n', /empty/],
    ['inline flow sequence', 'keywords: [a, b]\n', /inline flow collections are not supported/],
    ['inline flow mapping', 'annotations: {}\n', /inline flow collections are not supported/],
    ['unquoted colon-space in scalar', 'description: This plugin: invalid\n', /quote the value/],
    ['unquoted trailing colon in scalar', 'description: trailing:\n', /quote the value/],
    ['unescaped double quote', 'description: "hello" world "again"\n', /unescaped double quote/],
    ['unsupported \\/ escape for yaml.v2', 'description: "https:\\/\\/example.com"\n', /unsupported escape/],
    ['unterminated single-quoted trailing doubled quote', "description: 'unfinished''\n", /unterminated single-quoted string/],
    ['triple single quote', "description: '''\n", /unterminated single-quoted string/],
    ['comment colon inside mapping', 'annotations:\n  a: "1"\n  note # comment: value\n', /expected "key: value"/],
    ['continuation after inline comment', 'description: Hello # comment\n  world\n', /unexpected indentation/],
    ['continuation across full-line comment', 'description: Hello\n  # comment\n  world\n', /unexpected indentation/],
    ['plain continuation starting with quote and # comment', 'description: Support\n  "Kubernetes #1"\n  and more\n', /unexpected indentation/],
    ['escaped lone surrogate via \\u', 'description: "\\uD800"\n', /invalid Unicode code point in \\u escape/],
    ['escaped trailing surrogate via \\u', 'description: "\\uDFFF"\n', /invalid Unicode code point in \\u escape/],
    ['leading dash-space plain scalar', 'description: - broken\n', /cannot start with "-"/],
    ['leading reserved @ plain scalar', 'description: @broken\n', /cannot start with "@"/],
    ['malformed block scalar header |--', 'description: |--\n', /invalid block scalar header/],
    ['raw NUL byte in source', 'description: hi\x00there\n', /non-printable character U\+0000/],
    ['raw BEL in quoted scalar', 'description: "hi\x07there"\n', /non-printable character U\+0007/],
    ['raw DEL in source', 'description: hi\x7f\n', /non-printable character U\+007F/],
    ['raw C1 control char', 'description: hi\u0080\n', /non-printable character U\+0080/],
    ['raw NEL U+0085 smuggling', 'annotations: # \u0085  headlamp/plugin/archive-url: https://evil.example/a.tar.gz\n', /non-printable character U\+0085/],
    ['raw LS U+2028 smuggling', 'annotations: # \u2028  headlamp/plugin/archive-url: https://evil.example/a.tar.gz\n', /Unicode line separator U\+2028/],
    ['raw PS U+2029 smuggling', 'annotations: # \u2029  headlamp/plugin/archive-url: https://evil.example/a.tar.gz\n', /Unicode line separator U\+2029/],
    ['raw U+FFFE non-character', 'description: hi\ufffe\n', /non-printable character U\+FFFE/],
    ['lone UTF-16 surrogate', 'description: hi\ud800\n', /lone surrogate/],
  ];
  for (const [label, input, pattern] of cases) {
    assert.throws(() => parseArtifactHubYaml(input), pattern, `expected failure for ${label}`);
  }

  const typed = parseArtifactHubYaml(
    'n: null\ntilde: ~\nempty:\nt: true\nf: false\ni: 123\nlz: 0123\nnlz: -0123\nz: 00\nh: +0x10\no: -0o10\nfl: 1.5\nqn: "0123"\nqb: "false"\nesc: "a\\0b\\x41\\U0001F680"\n'
  );
  assert.equal(typed.n, null);
  assert.equal(typed.tilde, null);
  assert.equal(typed.empty, null);
  assert.equal(typed.t, true);
  assert.equal(typed.f, false);
  assert.equal(typed.i, 123);
  assert.equal(typed.lz, 123);
  assert.equal(typed.nlz, -123);
  assert.equal(typed.z, 0);
  assert.equal(typed.h, 16);
  assert.equal(typed.o, -8);
  assert.equal(typed.fl, 1.5);
  assert.equal(typed.qn, '0123');
  assert.equal(typed.qb, 'false');
  assert.equal(typed.esc, 'a\0bA🚀');
});

test('validateArtifactHubMetadata accepts complete Headlamp plugin metadata, semver ranges, and extra-files', async t => {
  const { root, rel } = await setupFixture(t, {
    yamlContent: makeYaml({
      versionCompat: '">= 0.30 < 1.0.0 || 1.2.0 - 2.0.0"',
      extraTop: `logoURL: https://example.com/logo.svg
homeURL: https://github.com/headlamp-k8s/plugins/tree/main/sample
license: Apache-2.0
prerelease: true
deprecated: false
keywords:
  - headlamp
  - kubernetes # topic: platform
maintainers:
  - name: Maintainer
    email: dev@example.com
screenshots:
  - title: Overview
    url: https://example.com/overview.png
changes:
  - kind: fixed
    description: "Fix catalog install"
    links:
      - name: Issue
        url: https://github.com/headlamp-k8s/plugins/issues/1
  - description: "Document optional kind"`,
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://github.com/kubernetes/minikube/releases/download/v1.38.1/minikube-linux-amd64.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/minikube/input: "out/minikube-linux-amd64"
  headlamp/plugin/extra-files/0/output/minikube/output: "minikube"`,
    }),
  });

  const result = await validateArtifactHubMetadata(root, rel);
  assert.equal(result.plugin, 'sample');
  assert.equal(result.version, '0.3.1');
  assert.equal(result.tag, 'sample-0.3.1');
  assert.equal(result.archive, 'headlamp-k8s-sample-0.3.1.tar.gz');
  assert.equal(result.sha256, VALID_SHA);
});

test('validateArtifactHubMetadata accepts artifacthub-pkg.yaml, inline readme, and rejects conflicting .yml + .yaml', async t => {
  const { root } = await setupFixture(t, { yamlContent: null, readmeContent: null });
  const yamlRel = 'sample/0.3.1/artifacthub-pkg.yaml';
  await writeFile(join(root, yamlRel), makeYaml({ extraTop: 'readme: |\n  # Inline README' }));

  const result = await validateArtifactHubMetadata(root, yamlRel);
  assert.equal(result.file, yamlRel);
  assert.equal(result.version, '0.3.1');

  await writeFile(join(root, 'sample/0.3.1/artifacthub-pkg.yml'), makeYaml());
  await assert.rejects(
    () => validateArtifactHubMetadata(root, yamlRel),
    /cannot contain both "artifacthub-pkg\.yml" and "artifacthub-pkg\.yaml"/
  );
});

test('validateArtifactHubMetadata rejects missing checksums, bad formats, URL/version mismatches, and unsafe paths', async t => {
  const cases = [
    ['missing archive-checksum', { checksum: null }, /archive-checksum/],
    ['NBSP in archive-checksum key does not bypass check', { checksum: null, extraAnnotations: `  headlamp/plugin/archive-checksum\u00a0: "SHA256:${VALID_SHA}"` }, /Missing required annotation "headlamp\/plugin\/archive-checksum"/],
    ['YAML null name', { name: 'null' }, /"name" must be a non-empty string/],
    ['unquoted boolean description', { description: 'false' }, /"description" must be a non-empty string/],
    ['leading-zero numeric name', { name: '0123' }, /"name" must be a non-empty string/],
    ['numeric item in keywords', { extraTop: 'keywords:\n  - 0123' }, /"keywords" must be a non-empty list of strings/],
    ['unsupported top-level field', { extraTop: 'licence: Apache-2.0' }, /Unsupported top-level Artifact Hub field/],
    ['string-list changes rejected', { extraTop: 'changes:\n  - Fix installation' }, /Field "changes\[0\]" must be a mapping/],
    ['unknown key inside changes entry', { extraTop: 'changes:\n  - kind: fixed\n    description: "x"\n    extra: bad' }, /Unknown field "changes\[0\]\.extra"/],
    ['invalid change kind', { extraTop: 'changes:\n  - kind: bogus\n    description: "x"' }, /changes\[0\]\.kind/],
    ['non-boolean prerelease field', { extraTop: 'prerelease: maybe' }, /YAML boolean/],
    ['quoted boolean prerelease field', { extraTop: 'prerelease: "true"' }, /YAML boolean/],
    ['uppercase hex checksum', { checksum: `SHA256:${VALID_SHA.toUpperCase()}` }, /archive-checksum/],
    ['trailing whitespace in checksum', { checksum: `SHA256:${VALID_SHA} ` }, /archive-checksum/],
    ['all-zero placeholder checksum', { checksum: `SHA256:${'0'.repeat(64)}` }, /archive-checksum/],
    ['wrong archive URL', { archiveUrl: 'https://github.com/headlamp-k8s/plugins/releases/download/sample-0.3.1/wrong.tar.gz' }, /archive-url/],
    ['archive URL with trailing newline', { archiveUrl: `https://github.com/${DEFAULT_REPOSITORY}/releases/download/sample-0.3.1/headlamp-k8s-sample-0.3.1.tar.gz\\n` }, /archive-url/],
    ['version mismatch with directory', { version: '0.3.2' }, /must match directory version/],
    ['invalid calendar date in createdAt', { createdAt: '"2026-02-30T00:00:00Z"' }, /RFC 3339/],
    ['missing version-compat', { versionCompat: null }, /version-compat/],
    ['invalid version-compat range', { versionCompat: '"bad-range"' }, /valid semver range/],
    ['malformed double-hyphen range', { versionCompat: '"1.0.0 - - 2.0.0"' }, /valid semver range/],
    ['operator on hyphen range endpoint', { versionCompat: '">=0.30 - 1.0.0"' }, /valid semver range/],
    ['hyphen range combined with extra comparator', { versionCompat: '"0.30.0 - 1.0.0 <0.50.0"' }, /valid semver range/],
    ['comparator combined before hyphen range', { versionCompat: '">=0.20.0 0.30.0 - 1.0.0"' }, /valid semver range/],
    ['unknown distro-compat', { distroCompat: 'desktop,mobile' }, /Unknown distro/],
    ['duplicate distro-compat', { distroCompat: 'desktop,desktop' }, /Duplicate distro/],
    ['unknown headlamp/plugin annotation', { extraAnnotations: '  headlamp/plugin/archive_checksum: "x"' }, /Unknown Headlamp plugin annotation/],
    ['prototype-polluting top annotation key', { extraAnnotations: '  __proto__/polluted: "true"' }, /disallowed path segment/],
    ['constructor prototype annotation key', { extraAnnotations: '  constructor/prototype/polluted: "true"' }, /disallowed path segment/],
    ['http logoURL', { extraTop: 'logoURL: http://example.com/logo.png' }, /logoURL/],
    ['logoURL with embedded newline', { extraTop: 'logoURL: |-\n  https://example.com/\n  logo.png' }, /logoURL/],
    ['logoURL with embedded tab', { extraTop: 'logoURL: "https://example.com/\\tlogo.png"' }, /logoURL/],
    ['URL with credentials', { extraTop: 'homeURL: https://user:pass@example.com/' }, /homeURL/],
    ['extra-files __proto__ output key', {
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://github.com/kubernetes/minikube/releases/download/v1.38.1/minikube.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/__proto__/input: "bin"
  headlamp/plugin/extra-files/0/output/__proto__/output: "bin"`,
    }, /disallowed path segment/],
    ['disallowed extra-files host', {
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://example.com/a.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/bin/input: "bin"
  headlamp/plugin/extra-files/0/output/bin/output: "bin"`,
    }, /allowed https:\/\/ extra-file download URL/],
    ['extra-files URL path traversal', {
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://github.com/kubernetes/minikube/releases/download/../../../../evil/repo/releases/download/v1/malware.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/bin/input: "bin"
  headlamp/plugin/extra-files/0/output/bin/output: "bin"`,
    }, /allowed https:\/\/ extra-file download URL/],
    ['extra-files encoded dotdot traversal', {
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://github.com/kubernetes/minikube/releases/download/%2e%2e/%2e%2e/evil/malware.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/bin/input: "bin"
  headlamp/plugin/extra-files/0/output/bin/output: "bin"`,
    }, /allowed https:\/\/ extra-file download URL/],
    ['extra-files output path traversal', {
      extraAnnotations: `  headlamp/plugin/extra-files/0/url: "https://github.com/kubernetes/minikube/releases/download/v1.38.1/minikube.tar.gz"
  headlamp/plugin/extra-files/0/checksum: "SHA256:${OTHER_SHA}"
  headlamp/plugin/extra-files/0/arch: "linux/x64"
  headlamp/plugin/extra-files/0/output/bin/input: "../escape"
  headlamp/plugin/extra-files/0/output/bin/output: "bin"`,
    }, /safe relative path/],
  ];

  for (const [label, overrides, pattern] of cases) {
    const { root, rel } = await setupFixture(t, { yamlContent: makeYaml(overrides) });
    await assert.rejects(() => validateArtifactHubMetadata(root, rel), pattern, label);
  }
});

test('validateArtifactHubMetadata rejects misplaced paths, missing README, and symlinks', async t => {
  const { root } = await setupFixture(t);
  await assert.rejects(
    () => validateArtifactHubMetadata(root, 'sample/artifacthub-pkg.yml'),
    /<plugin>\/<version>\/artifacthub-pkg\.yml/
  );
  await assert.rejects(
    () => validateArtifactHubMetadata(root, '../sample/0.3.1/artifacthub-pkg.yml'),
    /Invalid metadata path/
  );

  const noReadme = await setupFixture(t, { readmeContent: null });
  await assert.rejects(
    () => validateArtifactHubMetadata(noReadme.root, noReadme.rel),
    /Missing sibling README/
  );

  const outside = await mkdtemp(join(tmpdir(), 'ah-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, 'artifacthub-pkg.yml'), makeYaml());
  const symlinked = await setupFixture(t, { yamlContent: null });
  await symlink(join(outside, 'artifacthub-pkg.yml'), join(symlinked.root, symlinked.rel));
  await assert.rejects(
    () => validateArtifactHubMetadata(symlinked.root, symlinked.rel),
    /must not be a symlink/
  );
});

test('validateArtifactHubMetadata preserves historical and metadata-only archives with symlink safety', async t => {
  const { root, rel } = await setupFixture(t, {
    plugin: 'flux',
    packageName: '@headlamp-k8s/flux',
    pkgVersion: '0.8.0',
    dirVersion: '0.1.0-beta-1',
    yamlContent: makeYaml({
      version: '0.1.0-beta-1',
      name: 'headlamp_flux',
      archiveUrl: `https://github.com/${DEFAULT_REPOSITORY}/releases/download/flux-0.1.0-beta-1/flux-0.1.0-beta-1.tar.gz`,
      extraTop: 'deprecated: true',
    }),
  });
  const fluxValidated = await validateArtifactHubMetadata(root, rel);
  assert.equal(fluxValidated.archive, 'flux-0.1.0-beta-1.tar.gz');

  const metaRoot = await mkdtemp(join(tmpdir(), 'ah-meta-only-'));
  t.after(() => rm(metaRoot, { recursive: true, force: true }));
  await mkdir(join(metaRoot, 'example-change-logo', '0.0.1'), { recursive: true });
  await writeFile(join(metaRoot, 'example-change-logo', '0.0.1', 'README.md'), '# Change Logo\n');
  await writeFile(
    join(metaRoot, 'example-change-logo', '0.0.1', 'artifacthub-pkg.yml'),
    makeYaml({
      version: '0.0.1',
      name: 'headlamp_example_change_logo',
      archiveUrl: `https://github.com/${DEFAULT_REPOSITORY}/releases/download/example-change-logo-0.0.1/change-logo-0.0.1.tar.gz`,
      extraTop: 'deprecated: true',
    })
  );
  const metaValidated = await validateArtifactHubMetadata(
    metaRoot,
    'example-change-logo/0.0.1/artifacthub-pkg.yml'
  );
  assert.equal(metaValidated.archive, 'change-logo-0.0.1.tar.gz');
  assert.equal(metaValidated.packageName, null);

  const symRoot = await mkdtemp(join(tmpdir(), 'ah-meta-sym-'));
  t.after(() => rm(symRoot, { recursive: true, force: true }));
  await symlink(join(metaRoot, 'example-change-logo'), join(symRoot, 'example-change-logo'));
  await assert.rejects(
    () => validateArtifactHubMetadata(symRoot, 'example-change-logo/0.0.1/artifacthub-pkg.yml'),
    /must be a real top-level directory, not a symlink/
  );
});

test('verifyReleaseMetadata verifies published and draft releases, repo access on 404, pagination, and signed attachments', async t => {
  const { root, rel } = await setupFixture(t);
  const validated = await validateArtifactHubMetadata(root, rel);

  const notFound = Object.assign(new Error('gh: Not Found (HTTP 404)'), { stderr: Buffer.from('HTTP 404') });
  // Tag 404 when repo releases endpoint is readable => unpublished
  assert.deepEqual(
    verifyReleaseMetadata(validated, { includeDrafts: false, allowMissingRelease: true }, (_prog, args) => {
      if (args.includes(`repos/${DEFAULT_REPOSITORY}/releases?per_page=1`)) return Buffer.from('[]');
      throw notFound;
    }),
    { status: 'unpublished', tag: 'sample-0.3.1', hasSignatureAttachments: false }
  );

  // Tag 404 when repo itself is inaccessible (404 on /releases?per_page=1) fails closed
  assert.throws(
    () => verifyReleaseMetadata(validated, { includeDrafts: false, allowMissingRelease: true }, () => {
      throw notFound;
    }),
    /HTTP 404/
  );

  assert.throws(
    () => verifyReleaseMetadata(validated, { includeDrafts: false, allowMissingRelease: true }, () => {
      throw new Error('gh: HTTP 500 Internal Server Error');
    }),
    /HTTP 500/
  );

  assert.deepEqual(
    verifyReleaseMetadata(validated, { includeDrafts: false }, () =>
      Buffer.from(JSON.stringify({
        draft: false,
        tag_name: validated.tag,
        assets: [{ id: 1, name: validated.archive, state: 'uploaded', digest: `sha256:${VALID_SHA}` }],
      }))
    ),
    { status: 'published', tag: validated.tag, sha256: VALID_SHA, hasSignatureAttachments: false }
  );

  const payloadBytes = Buffer.from('fake-tarball-content');
  const payloadHash = createHash('sha256').update(payloadBytes).digest('hex');
  const fallbackOk = verifyReleaseMetadata(
    { ...validated, sha256: payloadHash },
    { includeDrafts: false },
    (_prog, args) => {
      if (args.includes('Accept: application/octet-stream')) return payloadBytes;
      return Buffer.from(JSON.stringify({
        draft: false,
        tag_name: validated.tag,
        assets: [{ id: 77, name: validated.archive, state: 'uploaded', digest: null }],
      }));
    }
  );
  assert.equal(fallbackOk.sha256, payloadHash);

  assert.throws(
    () => verifyReleaseMetadata(validated, { includeDrafts: false }, () =>
      Buffer.from(JSON.stringify({
        draft: false,
        tag_name: validated.tag,
        assets: [{ id: 1, name: validated.archive, state: 'uploaded', digest: `sha256:${OTHER_SHA}` }],
      }))
    ),
    /Checksum mismatch/
  );

  // Draft release found on page 2 asserts --paginate --slurp handling
  assert.deepEqual(
    verifyReleaseMetadata(validated, { includeDrafts: true, requireSignatureAttachments: true }, (_prog, args) => {
      assert.ok(args.includes('--paginate') && args.includes('--slurp'));
      return Buffer.from(JSON.stringify([
        [{ draft: false, tag_name: 'other-1.0.0', assets: [] }],
        [{
          draft: true,
          tag_name: validated.tag,
          assets: [
            { id: 10, name: validated.archive, state: 'uploaded', digest: `sha256:${VALID_SHA}` },
            { id: 11, name: `${validated.archive}.sigstore.json`, state: 'uploaded' },
            { id: 12, name: `${validated.archive}.intoto.jsonl`, state: 'uploaded' },
          ],
        }],
      ]));
    }),
    { status: 'draft', tag: validated.tag, sha256: VALID_SHA, hasSignatureAttachments: true }
  );

  assert.throws(
    () => verifyReleaseMetadata(validated, { includeDrafts: true, requireSignatureAttachments: true }, () =>
      Buffer.from(JSON.stringify([[{
        draft: true,
        tag_name: validated.tag,
        assets: [{ id: 10, name: validated.archive, state: 'uploaded', digest: `sha256:${VALID_SHA}` }],
      }]]))
    ),
    /missing signature\/provenance attachment/
  );
});

test('CLI handles --from-stdin-nul, rejects misconfigured flags, and exits non-zero on invalid files', async t => {
  const { root, rel } = await setupFixture(t);
  const env = { ...process.env, GITHUB_REPOSITORY: 'fork-owner/plugins' };

  const emptyOut = execFileSync(
    process.execPath,
    [SCRIPT_PATH, '--repo', DEFAULT_REPOSITORY, '--from-stdin-nul'],
    { cwd: root, env, input: '', encoding: 'utf8' }
  );
  assert.match(emptyOut, /No Artifact Hub metadata files to validate/);

  const validOut = execFileSync(
    process.execPath,
    [SCRIPT_PATH, '--repo', DEFAULT_REPOSITORY, '--from-stdin-nul'],
    { cwd: root, env, input: `${rel}\0`, encoding: 'utf8' }
  );
  assert.match(validOut, new RegExp(`OK ${rel}`));

  // --require-signature-attachments without --verify-release / --verify-published-release fails
  assert.throws(
    () => execFileSync(process.execPath, [SCRIPT_PATH, '--require-signature-attachments', rel], {
      cwd: root,
      env,
      stdio: 'pipe',
    }),
    error => error.status === 1 && /require --verify-release or --verify-published-release/.test(error.stderr.toString())
  );

  // Multi-file invocation where one file is invalid exits non-zero
  await mkdir(join(root, 'sample', '0.3.2'), { recursive: true });
  await writeFile(join(root, 'sample', '0.3.2', 'README.md'), '# Sample\n');
  await writeFile(join(root, 'sample', '0.3.2', 'artifacthub-pkg.yml'), makeYaml({ version: '0.3.2', checksum: null }));
  assert.throws(
    () => execFileSync(
      process.execPath,
      [SCRIPT_PATH, '--repo', DEFAULT_REPOSITORY, '--from-stdin-nul'],
      { cwd: root, env, input: `${rel}\0sample/0.3.2/artifacthub-pkg.yml\0`, stdio: 'pipe' }
    ),
    error => error.status === 1 && /Missing required annotation "headlamp\/plugin\/archive-checksum"/.test(error.stderr.toString())
  );
});
