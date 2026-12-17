import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertExpectedSource, releaseInfo, stageRelease } from './prepare-plugin-release.mjs';
import { publishRelease } from './publish-plugin-release.mjs';
import { parseGitHubRepository, startRelease } from './start-plugin-release.mjs';

const source = 'a'.repeat(40);
const repository = 'example/plugins';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'plugin-release-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugin = 'test-plugin';
  const pkg = {
    name: '@headlamp-k8s/test-plugin', version: '1.2.3-alpha.1',
    scripts: { build: 'headlamp-plugin build', package: 'headlamp-plugin package' },
  };
  await mkdir(join(root, plugin));
  await writeFile(join(root, plugin, 'package.json'), JSON.stringify(pkg));
  await writeFile(join(root, plugin, 'package-lock.json'), JSON.stringify({
    packages: { '': { name: pkg.name, version: pkg.version } },
  }));
  const directory = join(root, 'artifacts');
  await mkdir(directory);
  const info = await releaseInfo(root, plugin);
  await writeFile(join(directory, info.archive), 'actual packaged plugin bytes');
  await stageRelease(root, plugin, source, directory);
  await writeFile(join(directory, `${info.archive}.intoto.jsonl`), 'provenance');
  const tagSha = 'c'.repeat(40);
  const state = {
    releases: [],
    refs: [{ ref: `refs/tags/${info.tag}`, object: { type: 'tag', sha: tagSha } }],
    tags: {
      [tagSha]: {
        tag: info.tag,
        object: { type: 'commit', sha: source },
        verification: { verified: true, reason: 'valid' },
      },
    },
    assets: [],
    nextId: 1,
    calls: [],
    verifySignatureFailure: false, verifyProvenanceFailure: false,
    countDownloads: false,
    intercept: () => undefined,
  };
  const json = data => Buffer.from(JSON.stringify(data));
  const run = (program, args) => {
    state.calls.push({ program, args });
    const intercepted = state.intercept(program, args);
    if (intercepted !== undefined) return intercepted;
    if (program === 'cosign') {
      if (args[0] === 'sign-blob') {
        writeFileSync(args[args.indexOf('--bundle') + 1], 'signature');
      } else {
        assert.equal(args[0], 'verify-blob');
        assert.equal(args[args.indexOf('--certificate-identity') + 1],
          `https://github.com/${repository}/.github/workflows/prepare-plugin-release.yml@refs/heads/main`);
        assert.equal(args[args.indexOf('--certificate-oidc-issuer') + 1], 'https://token.actions.githubusercontent.com');
        if (state.verifySignatureFailure) throw new Error('Signature verification failed');
      }
      return Buffer.from('Verified');
    }
    assert.equal(program, 'gh');
    if (args[0] === 'attestation') {
      assert.equal(args[1], 'verify');
      assert.equal(args[args.indexOf('--source-digest') + 1], source);
      assert.equal(args[args.indexOf('--source-ref') + 1], 'refs/heads/main');
      assert.equal(args[args.indexOf('--cert-identity') + 1],
        `https://github.com/${repository}/.github/workflows/prepare-plugin-release.yml@refs/heads/main`);
      if (state.verifyProvenanceFailure) throw new Error('Provenance verification failed');
      return Buffer.from('Verified');
    }
    if (args[0] === 'release') {
      assert.equal(args[1], 'upload');
      assert.equal(args[2], info.tag);
      assert.ok(!args.includes('--clobber'));
      const name = args[3].split('/').at(-1);
      assert.ok(!state.assets.some(asset => asset.name === name));
      state.assets.push({
        id: state.nextId++, name, state: 'uploaded', size: readFileSync(args[3]).length, contents: readFileSync(args[3]),
      });
      return Buffer.from('');
    }
    assert.equal(args[0], 'api');
    const endpoint = args.find(arg => arg.startsWith('repos/'));
    assert.ok(endpoint.startsWith(`repos/${repository}/`));
    if (endpoint.includes('/git/matching-refs/')) return json(state.refs);
    if (endpoint.includes('/git/tags/')) {
      const sha = endpoint.split('/').at(-1);
      const tagObject = state.tags[sha];
      if (!tagObject) throw new Error(`Unknown tag object ${sha}`);
      return json(tagObject);
    }
    if (endpoint.endsWith('/releases?per_page=100')) return json([state.releases]);
    if (endpoint.endsWith('/releases') && args.includes('POST')) {
      assert.ok(args.includes('draft=true'));
      assert.ok(args.includes('make_latest=false'));
      const release = { id: 123, tag_name: info.tag, draft: true };
      state.releases.push(release);
      return json(release);
    }
    if (endpoint.endsWith('/releases/123')) return json(state.releases[0]);
    if (endpoint.endsWith('/releases/123/assets?per_page=100')) return json([state.assets]);
    if (endpoint.includes('/releases/assets/')) {
      const id = Number(endpoint.split('/').at(-1));
      if (args.includes('DELETE')) {
        state.assets = state.assets.filter(asset => asset.id !== id);
        return Buffer.from('');
      }
      const asset = state.assets.find(asset => asset.id === id);
      if (state.countDownloads) asset.download_count = (asset.download_count ?? 0) + 1;
      return asset.contents;
    }
    throw new Error(`Unexpected command ${JSON.stringify(args)}`);
  };
  const publish = () => publishRelease({ root, directory, plugin, source, repository }, run);
  const writes = () => state.calls.filter(call => call.args.includes('POST') || call.args[0] === 'release');
  return { root, plugin, pkg, info, directory, state, run, publish, writes };
}

test('creates a draft, uploads the original archive and both bundles, then verifies attached copies', async t => {
  const f = await fixture(t);
  const result = await f.publish();
  assert.equal(result.tag, f.info.tag);
  assert.equal(result.sha256, createHash('sha256').update('actual packaged plugin bytes').digest('hex'));
  assert.equal(f.state.releases[0].draft, true);
  assert.equal(f.state.assets.length, 3);
  assert.equal(f.state.calls.filter(call => call.program === 'gh' && call.args[0] === 'attestation').length, 2);
  assert.ok(f.state.calls.every(call => !call.args.includes('publish') && !call.args.includes('--clobber')));
});

test('rerunning an already complete draft verifies it without changing assets', async t => {
  const f = await fixture(t);
  await f.publish();
  const before = f.state.assets.map(asset => ({ ...asset }));
  f.state.calls.length = 0;
  await f.publish();
  assert.deepEqual(f.state.assets, before);
  assert.equal(f.writes().length, 0);
  assert.equal(f.state.calls.filter(call => call.args[0] === 'sign-blob').length, 0);
});

test('failed provenance upload is recoverable without replacing the archive or signature', async t => {
  const f = await fixture(t);
  f.state.intercept = (_program, args) => {
    if (args[0] === 'release' && args[3].endsWith('.intoto.jsonl')) throw new Error('Upload failed');
  };
  await assert.rejects(f.publish(), /Upload failed/);
  assert.equal(f.state.assets.length, 2);
  const ids = f.state.assets.map(asset => asset.id);
  f.state.intercept = () => undefined;
  await f.publish();
  assert.deepEqual(f.state.assets.slice(0, 2).map(asset => asset.id), ids);
  assert.equal(f.state.assets.length, 3);
});

for (const suffix of ['', '.sigstore.json', '.intoto.jsonl']) {
  test(`recovers an empty starter ${suffix || 'archive'} left by a failed upload`, async t => {
    const f = await fixture(t);
    let failed = false;
    f.state.intercept = (_program, args) => {
      if (!failed && args[0] === 'release' && args[3].endsWith(`${f.info.archive}${suffix}`)) {
        failed = true;
        f.state.assets.push({
          id: f.state.nextId++, name: `${f.info.archive}${suffix}`,
          state: 'starter', size: 0, contents: Buffer.alloc(0),
        });
        throw new Error('502 after asset creation');
      }
    };
    await assert.rejects(f.publish(), /502/);
    const completed = f.state.assets.filter(asset => asset.state === 'uploaded');
    f.state.intercept = () => undefined;
    await f.publish();
    assert.equal(f.state.assets.length, 3);
    assert.ok(f.state.assets.every(asset => asset.state === 'uploaded'));
    for (const asset of completed) assert.ok(f.state.assets.includes(asset));
  });
}

for (const scenario of ['nonempty', 'deletion-failure', 'published', 'changed-starter']) {
  test(`starter recovery fails closed for ${scenario}`, async t => {
    const f = await fixture(t);
    await f.publish();
    const starter = f.state.assets.find(asset => asset.name.endsWith('.intoto.jsonl'));
    starter.state = 'starter';
    starter.size = scenario === 'nonempty' ? 1 : 0;
    starter.contents = Buffer.alloc(starter.size);
    const original = f.state.assets.filter(asset => asset !== starter);
    f.state.calls.length = 0;
    f.state.intercept = (_program, args) => {
      const endpoint = args.find(arg => arg.startsWith('repos/'));
      if (scenario === 'deletion-failure' && args.includes('DELETE')) throw new Error('Delete failed');
      if (scenario === 'published' && endpoint?.endsWith('/releases/123')) {
        f.state.releases[0].draft = false;
      }
      if (scenario === 'changed-starter' && endpoint?.endsWith('/releases/123')) {
        starter.state = 'uploaded';
      }
    };
    await assert.rejects(f.publish(), /Incomplete upload|Delete failed|changed during recovery/);
    for (const asset of original) assert.ok(f.state.assets.includes(asset));
    assert.ok(!f.state.calls.some(call => call.args[0] === 'release'));
  });
}

test('completed mismatching archives prevent starter deletion', async t => {
  const f = await fixture(t);
  await f.publish();
  f.state.assets[0].contents = Buffer.from('different archive');
  f.state.assets[2].state = 'starter';
  f.state.assets[2].size = 0;
  f.state.calls.length = 0;
  await assert.rejects(f.publish(), /Draft archive differs/);
  assert.ok(!f.state.calls.some(call => call.args.includes('DELETE')));
});

for (const partial of [false, true]) {
  test(`verification downloads do not block ${partial ? 'partial' : 'complete'} draft reruns`, async t => {
    const f = await fixture(t);
    await f.publish();
    if (partial) f.state.assets.pop();
    f.state.countDownloads = true;
    for (const asset of f.state.assets) asset.download_count = 0;
    const existing = f.state.assets.map(asset => asset.id);
    await f.publish();
    assert.equal(f.state.assets.length, 3);
    for (const id of existing) {
      const asset = f.state.assets.find(asset => asset.id === id);
      assert.ok(asset);
      assert.equal(asset.download_count, 2);
    }
  });
}

for (const [field, value] of [['id', 999], ['size', 999], ['digest', 'changed'], ['updated_at', 'changed']]) {
  test(`verification still rejects concurrent asset ${field} changes`, async t => {
    const f = await fixture(t);
    await f.publish();
    f.state.intercept = (_program, args) => {
      const endpoint = args.find(arg => arg.startsWith('repos/'));
      if (endpoint?.endsWith('/releases/assets/1')) f.state.assets[0][field] = value;
      return endpoint?.endsWith('/releases/assets/1') ? f.state.assets[0].contents : undefined;
    };
    await assert.rejects(f.publish(), /Draft assets changed during recovery/);
  });
}

for (const suffix of ['', '.sigstore.json']) {
  test(`partial upload rejects replacement of verified ${suffix || 'archive'} with identical bytes`, async t => {
    const f = await fixture(t);
    await f.publish();
    f.state.assets.pop();
    f.state.intercept = (_program, args) => {
      if (args[0] === 'release') {
        const index = f.state.assets.findIndex(asset => asset.name === `${f.info.archive}${suffix}`);
        f.state.assets[index] = { ...f.state.assets[index], id: f.state.nextId++ };
      }
    };
    await assert.rejects(f.publish(), /Release changed during preparation/);
  });
}

test('different archive bytes on a rerun fail rather than changing the catalog checksum', async t => {
  const f = await fixture(t);
  await f.publish();
  await writeFile(join(f.directory, f.info.archive), 'rebuilt with different timestamps');
  await rm(join(f.directory, 'release.json'));
  await rm(join(f.directory, `${f.info.archive}.intoto.jsonl`));
  await rm(join(f.directory, `${f.info.archive}.sigstore.json`));
  await stageRelease(f.root, f.plugin, source, f.directory);
  await writeFile(join(f.directory, `${f.info.archive}.intoto.jsonl`), 'new provenance');
  f.state.calls.length = 0;
  await assert.rejects(f.publish(), /Draft archive differs/);
  assert.equal(f.writes().length, 0);
});

test('published releases are never modified', async t => {
  const f = await fixture(t);
  f.state.releases.push({ id: 123, tag_name: f.info.tag, draft: false });
  await assert.rejects(f.publish(), /published release/);
  assert.equal(f.writes().length, 0);
});

test('existing tags must identify the actual producing source commit', async t => {
  const f = await fixture(t);
  const tagSha = f.state.refs[0].object.sha;
  f.state.tags[tagSha].object.sha = 'b'.repeat(40);
  await assert.rejects(f.publish(), /different source commit/);
  assert.equal(f.writes().length, 0);
});

test('missing release tag is rejected with signed tag instructions', async t => {
  const f = await fixture(t);
  f.state.refs.length = 0;
  await assert.rejects(f.publish(), /does not exist.*git tag -s/);
  assert.equal(f.writes().length, 0);
});

test('lightweight release tag is rejected', async t => {
  const f = await fixture(t);
  f.state.refs[0].object = { type: 'commit', sha: source };
  await assert.rejects(f.publish(), /must be a signed annotated tag/);
  assert.equal(f.writes().length, 0);
});

for (const reason of ['unsigned', 'unknown_key']) {
  test(`unverified annotated tag (${reason}) is rejected`, async t => {
    const f = await fixture(t);
    const tagSha = f.state.refs[0].object.sha;
    f.state.tags[tagSha].verification = { verified: false, reason };
    await assert.rejects(f.publish(), new RegExp(`not verified by GitHub.*${reason}`));
    assert.equal(f.writes().length, 0);
  });
}

test('nested or mismatched annotated tag object is rejected', async t => {
  const f = await fixture(t);
  const tagSha = f.state.refs[0].object.sha;
  f.state.tags[tagSha].object.type = 'tag';
  await assert.rejects(f.publish(), /different source commit/);
  f.state.tags[tagSha].object.type = 'commit';
  f.state.tags[tagSha].tag = 'other-plugin-1.2.3';
  await assert.rejects(f.publish(), /does not match/);
  assert.equal(f.writes().length, 0);
});

test('tag replaced mid-preparation is rejected', async t => {
  const f = await fixture(t);
  const replacementSha = 'd'.repeat(40);
  f.state.tags[replacementSha] = {
    tag: f.info.tag,
    object: { type: 'commit', sha: source },
    verification: { verified: true, reason: 'valid' },
  };
  f.state.intercept = (_program, args) => {
    if (args[0] === 'release') {
      f.state.refs[0].object.sha = replacementSha;
    }
  };
  await assert.rejects(f.publish(), /Release tag changed during preparation/);
});

for (const field of ['source', 'sha256', 'archive', 'version']) {
  test(`mismatching build metadata ${field} is rejected before external commands`, async t => {
    const f = await fixture(t);
    const path = join(f.directory, 'release.json');
    const info = JSON.parse(await readFile(path, 'utf8'));
    info[field] = 'wrong';
    await writeFile(path, JSON.stringify(info));
    await assert.rejects(f.publish(), /metadata does not match/);
    assert.equal(f.state.calls.length, 0);
  });
}

test('invalid provenance fails before creating a tag or draft', async t => {
  const f = await fixture(t);
  f.state.verifyProvenanceFailure = true;
  await assert.rejects(f.publish(), /Provenance verification failed/);
  assert.equal(f.writes().length, 0);
});

test('signature verification failure prevents any asset upload', async t => {
  const f = await fixture(t);
  f.state.verifySignatureFailure = true;
  await assert.rejects(f.publish(), /Signature verification failed/);
  assert.equal(f.state.assets.length, 0);
});

test('an API failure is surfaced, not treated as an absent release', async t => {
  const f = await fixture(t);
  f.state.intercept = (_program, args) => {
    if (args.includes(`${`repos/${repository}`}/releases?per_page=100`)) throw new Error('API unavailable');
  };
  await assert.rejects(f.publish(), /API unavailable/);
  assert.equal(f.writes().length, 0);
});

test('ambiguous release tags are rejected', async t => {
  const f = await fixture(t);
  f.state.releases.push(...[123, 124].map(id => ({ id, tag_name: f.info.tag, draft: true })));
  await assert.rejects(f.publish(), /Multiple releases/);
  assert.equal(f.writes().length, 0);
});

test('unexpected draft attachments are not overwritten or ignored', async t => {
  const f = await fixture(t);
  f.state.releases.push({ id: 123, tag_name: f.info.tag, draft: true });
  f.state.assets.push({ id: 1, name: 'unexpected.tar.gz', state: 'uploaded', contents: Buffer.from('unexpected') });
  await assert.rejects(f.publish(), /unexpected or duplicate assets/);
  assert.equal(f.writes().length, 0);
});

test('a concurrent publication stops subsequent uploads', async t => {
  const f = await fixture(t);
  f.state.intercept = (_program, args) => {
    if (args[0] === 'release') f.state.releases[0].draft = false;
  };
  await assert.rejects(f.publish(), /Release changed/);
  assert.equal(f.state.assets.length, 1);
});

test('attached archive corruption is detected before reporting success', async t => {
  const f = await fixture(t);
  f.state.intercept = (_program, args) => {
    if (args.find(arg => arg.startsWith('repos/'))?.includes('/releases/assets/1')) return Buffer.from('corrupt');
  };
  await assert.rejects(f.publish(), /Uploaded archive differs/);
});

for (const plugin of ['../plugin', 'plugin/path', '-option', 'plugin\nname', 'Plugin']) {
  test(`rejects unsafe plugin ${JSON.stringify(plugin)}`, async t => {
    const f = await fixture(t);
    await assert.rejects(releaseInfo(f.root, plugin), /Invalid/);
  });
}

test('plugin directory cannot be a symlink', async t => {
  const f = await fixture(t);
  await symlink(join(f.root, f.plugin), join(f.root, 'alias'));
  await assert.rejects(releaseInfo(f.root, 'alias'), /symlink/);
});

for (const version of ['01.2.3', '1.2.3+build', '1.2.3-alpha.01', '$(whoami)', undefined]) {
  test(`rejects invalid package version ${JSON.stringify(version)}`, async t => {
    const f = await fixture(t);
    await writeFile(join(f.root, f.plugin, 'package.json'), JSON.stringify({ ...f.pkg, version }));
    await assert.rejects(releaseInfo(f.root, f.plugin), /release version/);
  });
}

test('package and lockfile version mismatch is rejected', async t => {
  const f = await fixture(t);
  await writeFile(join(f.root, f.plugin, 'package-lock.json'), '{"packages":{}}');
  await assert.rejects(releaseInfo(f.root, f.plugin), /disagree/);
});

test('unscoped plugin names preserve the existing archive naming convention', async t => {
  const f = await fixture(t);
  f.pkg.name = 'test-plugin';
  await writeFile(join(f.root, f.plugin, 'package.json'), JSON.stringify(f.pkg));
  await writeFile(join(f.root, f.plugin, 'package-lock.json'), JSON.stringify({
    packages: { '': { name: f.pkg.name, version: f.pkg.version } },
  }));
  const info = await releaseInfo(f.root, f.plugin);
  assert.equal(info.archive, 'test-plugin-1.2.3-alpha.1.tar.gz');
});

test('unexpected packaging commands are rejected', async t => {
  const f = await fixture(t);
  f.pkg.scripts.package = 'other-tool';
  await writeFile(join(f.root, f.plugin, 'package.json'), JSON.stringify(f.pkg));
  await assert.rejects(releaseInfo(f.root, f.plugin), /standard build/);
});

test('staging rejects empty archives and unexpected files', async t => {
  const f = await fixture(t);
  await rm(join(f.directory, 'release.json'));
  await rm(join(f.directory, `${f.info.archive}.intoto.jsonl`));
  await writeFile(join(f.directory, f.info.archive), '');
  await assert.rejects(stageRelease(f.root, f.plugin, source, f.directory), /empty/);
  await writeFile(join(f.directory, 'unexpected'), 'extra');
  await assert.rejects(stageRelease(f.root, f.plugin, source, f.directory), /exactly/);
});

test('workflow builds its own main commit and separates publishing privileges', async () => {
  const workflow = await readFile(new URL('../.github/workflows/prepare-plugin-release.yml', import.meta.url), 'utf8');
  assert.match(workflow, /if: github\.ref != 'refs\/heads\/main'/);
  assert.match(workflow, /test "\$\(git rev-parse HEAD\)" = "\$GITHUB_SHA"/);
  assert.match(workflow, /group: plugin-release-\$\{\{ inputs\.plugin \}\}/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /npm ci\n\s+npm run build\n\s+npm run package/);
  const build = workflow.split('  build:')[1].split('  publish:')[0];
  assert.ok(!build.includes('contents: write'));
  assert.match(workflow, /publish:\n\s+needs: build/);
  assert.match(workflow, /expected_source:\n[\s\S]*required: false/);
  assert.match(workflow, /EXPECTED_SOURCE: \$\{\{ inputs\.expected_source \}\}/);
  assert.equal((workflow.match(/EXPECTED_SOURCE: \$\{\{ inputs\.expected_source \}\}/g) ?? []).length, 2);
  assert.match(workflow, /prepare-plugin-release\.mjs validate "\$PLUGIN" "\$RUNNER_TEMP\/plugin-release" "\$GITHUB_SHA"/);
  assert.match(workflow, /cosign-release: 'v3\.0\.6'/);
  const docs = await readFile(new URL('../docs/releases.md', import.meta.url), 'utf8');
  assert.match(docs, /Use cosign v3\.0\.6 or newer/);
  assert.match(docs, /git tag -s /);
  assert.match(docs, /## Verifying signed Git tags/);
});

test('expected_source enforces exact main commit parity and pre-existing draft', async t => {
  assert.doesNotThrow(() => assertExpectedSource(source, ''));
  assert.doesNotThrow(() => assertExpectedSource(source, source));
  assert.throws(() => assertExpectedSource(source, 'not-a-sha'), /40-character/);
  assert.throws(() => assertExpectedSource(source, 'b'.repeat(40)), /does not match expected_source/);

  const f1 = await fixture(t);
  await assert.rejects(
    publishRelease(
      {
        root: f1.root, directory: f1.directory, plugin: f1.plugin,
        repository, source, expectedSource: 'b'.repeat(40),
      },
      f1.run
    ),
    /does not match expected_source/
  );
  assert.equal(f1.state.calls.length, 0);

  const f2 = await fixture(t);
  await assert.rejects(
    publishRelease(
      {
        root: f2.root, directory: f2.directory, plugin: f2.plugin,
        repository, source, expectedSource: source,
      },
      f2.run
    ),
    /Expected pre-existing draft release/
  );
  assert.equal(f2.state.releases.length, 0);

  const f3 = await fixture(t);
  f3.state.releases.push({ id: 123, tag_name: f3.info.tag, draft: true });
  await publishRelease(
    {
      root: f3.root, directory: f3.directory, plugin: f3.plugin,
      repository, source, expectedSource: source,
    },
    f3.run
  );
  assert.equal(f3.state.assets.length, 3);
});

function startFixture(overrides = {}) {
  const tagSha = 'b'.repeat(40);
  const pkg = {
    name: '@headlamp-k8s/test-plugin',
    version: '1.2.3-alpha.1',
    scripts: { build: 'headlamp-plugin build', package: 'headlamp-plugin package' },
  };
  const lock = { packages: { '': { name: pkg.name, version: pkg.version } } };
  const state = {
    plugin: 'test-plugin',
    remoteUrl: `https://github.com/${repository}.git`,
    pushUrls: null,
    source,
    githubMainSha: source,
    githubMainShaBeforePush: undefined,
    githubMainShaOnDispatch: undefined,
    mainRefCalls: 0,
    treeEntry: `040000 tree ${'c'.repeat(40)}\ttest-plugin`,
    manifestEntries: [
      `100644 blob ${'d'.repeat(40)}\ttest-plugin/package-lock.json`,
      `100644 blob ${'e'.repeat(40)}\ttest-plugin/package.json`,
    ].join('\n'),
    pkg,
    lock,
    viewer: 'maintainer',
    releases: [],
    remoteTag: null,
    remoteTagObjectName: null,
    remoteTagVerified: true,
    remoteTagReason: 'valid',
    dropPushedTag: false,
    localTag: null,
    localTagContent:
      `object ${source}\ntype commit\ntag test-plugin-1.2.3-alpha.1\n\ntest-plugin 1.2.3-alpha.1\n-----BEGIN PGP SIGNATURE-----\nsig\n-----END PGP SIGNATURE-----\n`,
    nextId: 100,
    calls: [],
    ...overrides,
  };
  const json = data => Buffer.from(JSON.stringify(data));
  const run = (program, args, options = {}) => {
    state.calls.push({ program, args, input: options.input });
    if (program === 'git') {
      if (args[0] === 'remote' && args[1] === 'get-url') {
        if (args.includes('--push')) {
          return Buffer.from(`${(state.pushUrls ?? [state.remoteUrl]).join('\n')}\n`);
        }
        return Buffer.from(`${state.remoteUrl}\n`);
      }
      if (args[0] === 'fetch') return Buffer.from('');
      if (args[0] === 'rev-parse' && args.includes('FETCH_HEAD^{commit}')) return Buffer.from(`${state.source}\n`);
      if (args[0] === 'ls-tree') {
        if (args.includes(`${state.plugin}/package.json`)) return Buffer.from(`${state.manifestEntries}\n`);
        return Buffer.from(`${state.treeEntry}\n`);
      }
      if (args[0] === 'show') {
        if (args[1].endsWith('/package.json')) return json(state.pkg);
        if (args[1].endsWith('/package-lock.json')) return json(state.lock);
      }
      if (args[0] === 'for-each-ref') {
        if (!state.localTag) return Buffer.from('');
        return Buffer.from(
          `${state.localTag.objectType}\t${state.localTag.tagSha}\t${state.localTag.targetType}\t${state.localTag.targetSha}\n`
        );
      }
      if (args[0] === 'cat-file' && args[1] === 'tag') {
        return Buffer.from(state.localTagContent);
      }
      if (args[0] === 'tag' && args[1] === '-s') {
        const sep = args.indexOf('--');
        state.localTag = { objectType: 'tag', tagSha, targetType: 'commit', targetSha: args[sep + 2] };
        return Buffer.from('');
      }
      if (args[0] === 'push') {
        if (!state.dropPushedTag) {
          state.remoteTag = {
            ref: `refs/tags/${state.plugin}-${state.pkg.version}`,
            object: { type: state.localTag.objectType, sha: state.localTag.tagSha },
            target: { type: state.localTag.targetType, sha: state.localTag.targetSha },
          };
        }
        return Buffer.from('');
      }
      throw new Error(`Unexpected git call: ${args.join(' ')}`);
    }
    assert.equal(program, 'gh');
    if (args[0] === 'workflow' && args[1] === 'run') {
      return Buffer.from('');
    }
    assert.equal(args[0], 'api');
    const endpoint = args.find(arg => arg === 'user' || arg.startsWith('repos/'));
    if (endpoint === 'user') return json({ login: state.viewer });
    if (endpoint === `repos/${repository}/git/ref/heads/main`) {
      state.mainRefCalls++;
      let sha = state.githubMainSha;
      if (state.mainRefCalls === 2 && state.githubMainShaBeforePush) {
        sha = state.githubMainShaBeforePush;
      } else if (state.mainRefCalls >= 3 && state.githubMainShaOnDispatch) {
        sha = state.githubMainShaOnDispatch;
      }
      return json({ object: { type: 'commit', sha } });
    }
    if (endpoint.startsWith(`repos/${repository}/releases?`)) {
      return json([state.releases]);
    }
    if (endpoint.startsWith(`repos/${repository}/git/matching-refs/tags/`)) {
      return json(state.remoteTag ? [{ ref: state.remoteTag.ref, object: state.remoteTag.object }] : []);
    }
    if (endpoint.startsWith(`repos/${repository}/git/tags/`)) {
      assert.ok(state.remoteTag);
      return json({
        tag: state.remoteTagObjectName ?? `${state.plugin}-${state.pkg.version}`,
        object: state.remoteTag.target,
        verification: { verified: state.remoteTagVerified, reason: state.remoteTagReason },
      });
    }
    if (args.includes('POST') && endpoint === `repos/${repository}/releases`) {
      const payload = JSON.parse(options.input);
      const created = {
        id: state.nextId++,
        tag_name: payload.tag_name,
        target_commitish: payload.target_commitish,
        name: payload.name,
        body: payload.body,
        draft: payload.draft,
        author: { login: state.viewer },
        html_url: `https://github.com/${repository}/releases/tag/${payload.tag_name}`,
      };
      state.releases.push(created);
      return json(created);
    }
    throw new Error(`Unexpected gh call: ${args.join(' ')}`);
  };
  return { state, run, tagSha };
}

test('parseGitHubRepository parses HTTPS, SSH, and scp-style GitHub remote URLs', () => {
  assert.equal(parseGitHubRepository('https://github.com/headlamp-k8s/plugins.git'), 'headlamp-k8s/plugins');
  assert.equal(parseGitHubRepository('https://github.com/headlamp-k8s/plugins/'), 'headlamp-k8s/plugins');
  assert.equal(parseGitHubRepository('git@github.com:headlamp-k8s/plugins.git'), 'headlamp-k8s/plugins');
  assert.equal(parseGitHubRepository('ssh://git@github.com/headlamp-k8s/plugins.git'), 'headlamp-k8s/plugins');
  assert.throws(() => parseGitHubRepository('https://example.com/headlamp-k8s/plugins.git'), /Could not infer/);
  assert.throws(() => parseGitHubRepository('https://github.com/../plugins.git'), /Could not infer/);
  assert.throws(() => parseGitHubRepository('https://github.com/headlamp-k8s/..'), /Could not infer/);
});

test('startRelease validates plugin and remote names', async () => {
  const { run } = startFixture();
  await assert.rejects(startRelease({ plugin: '../escape' }, run), /Invalid top-level/);
  await assert.rejects(startRelease({ plugin: 'test-plugin', remote: '-bad' }, run), /Invalid git remote/);
});

test('startRelease signs tag, verifies on GitHub, creates user draft, and dispatches workflow', async () => {
  const { state, run, tagSha } = startFixture();
  const result = await startRelease({ plugin: 'test-plugin' }, run);
  assert.equal(result.tag, 'test-plugin-1.2.3-alpha.1');
  assert.equal(result.author, 'maintainer');
  assert.equal(result.tagSha, tagSha);
  assert.equal(result.reusedTag, false);
  assert.equal(result.reusedDraft, false);
  assert.equal(state.releases.length, 1);
  assert.equal(state.releases[0].draft, true);
  assert.equal(state.releases[0].body, '');
  assert.equal(state.releases[0].author.login, 'maintainer');
  assert.ok(state.calls.some(c => c.program === 'git' && c.args[0] === 'tag' && c.args[1] === '-s'));
  assert.ok(state.calls.some(c => c.program === 'git' && c.args[0] === 'push' && !c.args.includes('--force')));
  const dispatch = state.calls.find(c => c.program === 'gh' && c.args[0] === 'workflow' && c.args[1] === 'run');
  assert.ok(dispatch);
  assert.ok(dispatch.args.includes(`plugin=${state.plugin}`));
  assert.ok(dispatch.args.includes(`expected_source=${source}`));
});

test('startRelease reuses verified signed tag and user-owned draft on retry', async () => {
  const { state, run, tagSha } = startFixture();
  state.remoteTag = {
    ref: 'refs/tags/test-plugin-1.2.3-alpha.1',
    object: { type: 'tag', sha: tagSha },
    target: { type: 'commit', sha: source },
  };
  state.releases.push({
    id: 42,
    tag_name: 'test-plugin-1.2.3-alpha.1',
    name: 'Test Plugin 1.2.3-alpha.1',
    draft: true,
    author: { login: 'maintainer' },
    html_url: `https://github.com/${repository}/releases/tag/test-plugin-1.2.3-alpha.1`,
  });

  const result = await startRelease({ plugin: 'test-plugin' }, run);
  assert.equal(result.reusedTag, true);
  assert.equal(result.reusedDraft, true);
  assert.equal(result.releaseId, 42);
  assert.ok(!state.calls.some(c => c.program === 'git' && (c.args[0] === 'tag' || c.args[0] === 'push')));
  assert.ok(!state.calls.some(c => c.program === 'gh' && c.args.includes('POST')));
  assert.ok(state.calls.some(c => c.program === 'gh' && c.args[0] === 'workflow'));
});

test('startRelease rejects published releases and bot-authored drafts', async () => {
  const f1 = startFixture({
    releases: [{ id: 1, tag_name: 'test-plugin-1.2.3-alpha.1', draft: false, author: { login: 'maintainer' } }],
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f1.run), /published release/);
  assert.ok(!f1.state.calls.some(c => c.program === 'git' && c.args[0] === 'tag'));

  const f2 = startFixture({
    releases: [{ id: 2, tag_name: 'test-plugin-1.2.3-alpha.1', draft: true, author: { login: 'github-actions[bot]' } }],
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f2.run), /authored by github-actions\[bot\]/);
});

test('startRelease rejects unsigned, unverified, wrong-commit, and symlinked targets', async () => {
  const f1 = startFixture({
    remoteTag: {
      ref: 'refs/tags/test-plugin-1.2.3-alpha.1',
      object: { type: 'commit', sha: source },
      target: { type: 'commit', sha: source },
    },
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f1.run), /not an annotated tag/);

  const f2 = startFixture({ remoteTagVerified: false, remoteTagReason: 'unverified_key' });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f2.run), /not verified by GitHub/);
  assert.equal(f2.state.releases.length, 0);
  assert.ok(!f2.state.calls.some(c => c.program === 'gh' && c.args[0] === 'workflow'));

  const f3 = startFixture({
    localTag: { objectType: 'commit', tagSha: source, targetType: '', targetSha: '' },
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f3.run), /lightweight/);

  const f4 = startFixture({
    localTag: { objectType: 'tag', tagSha: 'b'.repeat(40), targetType: 'commit', targetSha: source },
    localTagContent: `object ${source}\ntype commit\ntag test-plugin-1.2.3-alpha.1\n\nunsigned\n`,
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f4.run), /not signed/);

  const f5 = startFixture({ treeEntry: `120000 blob ${'c'.repeat(40)}\ttest-plugin` });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f5.run), /real top-level directory/);

  const f6 = startFixture({ githubMainSha: 'f'.repeat(40) });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f6.run), /does not match/);

  const f7 = startFixture({ githubMainShaOnDispatch: 'f'.repeat(40) });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f7.run), /advanced from/);
  assert.ok(!f7.state.calls.some(c => c.program === 'gh' && c.args[0] === 'workflow'));

  const f8 = startFixture({ githubMainShaBeforePush: 'f'.repeat(40) });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f8.run), /before pushing tag/);
  assert.ok(!f8.state.calls.some(c => c.program === 'git' && c.args[0] === 'push'));
  assert.equal(f8.state.releases.length, 0);

  // Remote signed tag object naming a different release at the same commit must be rejected.
  const f9 = startFixture({
    remoteTag: {
      ref: 'refs/tags/test-plugin-1.2.3-alpha.1',
      object: { type: 'tag', sha: 'b'.repeat(40) },
      target: { type: 'commit', sha: source },
    },
    remoteTagObjectName: 'other-plugin-1.2.3-alpha.1',
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f9.run), /named "other-plugin-1\.2\.3-alpha\.1"/);
  assert.equal(f9.state.releases.length, 0);

  // Local signed tag whose header names a different release must be rejected.
  const f10 = startFixture({
    localTag: { objectType: 'tag', tagSha: 'b'.repeat(40), targetType: 'commit', targetSha: source },
    localTagContent:
      `object ${source}\ntype commit\ntag other-plugin-1.2.3-alpha.1\n\nother\n-----BEGIN PGP SIGNATURE-----\nsig\n-----END PGP SIGNATURE-----\n`,
  });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f10.run), /header does not match/);

  // Missing remote tag after push (e.g. URL rewrite to a fork) must fail before creating a draft or dispatching.
  const f11 = startFixture({ dropPushedTag: true });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f11.run), /not found on example\/plugins after push/);
  assert.equal(f11.state.releases.length, 0);
  assert.ok(!f11.state.calls.some(c => c.program === 'gh' && c.args[0] === 'workflow'));

  // Remote push URL pointing to a different repository (e.g. fork) must be rejected before tagging or pushing.
  const f12 = startFixture({ pushUrls: ['git@github.com:someone/plugins.git'] });
  await assert.rejects(startRelease({ plugin: 'test-plugin' }, f12.run), /push URL \(someone\/plugins\) does not match/);
  assert.ok(!f12.state.calls.some(c => c.program === 'git' && (c.args[0] === 'tag' || c.args[0] === 'push')));
});
