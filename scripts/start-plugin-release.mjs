import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseReleaseInfo } from './prepare-plugin-release.mjs';

const WORKFLOW_FILE = 'prepare-plugin-release.yml';
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const REMOTE_PATTERN = /^[A-Za-z0-9._-]+$/;
const SHA_PATTERN = /^[a-f0-9]{40}$/;
const SIGNATURE_BLOCKS = [
  ['-----BEGIN PGP SIGNATURE-----', '-----END PGP SIGNATURE-----'],
  ['-----BEGIN SSH SIGNATURE-----', '-----END SSH SIGNATURE-----'],
  ['-----BEGIN SIGNED MESSAGE-----', '-----END SIGNED MESSAGE-----'],
];

export function command(program, args, options = {}) {
  return execFileSync(program, args, {
    maxBuffer: 128 * 1024 * 1024,
    timeout: 300_000,
    ...options,
  });
}

export function parseGitHubRepository(remoteUrl) {
  if (typeof remoteUrl !== 'string') {
    throw new Error('Expected a GitHub remote URL');
  }
  const trimmed = remoteUrl.trim();
  const patterns = [
    /^https?:\/\/(?:[^/@]+@)?github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i,
    /^ssh:\/\/(?:[^/@]+@)?github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i,
    /^git@github\.com:([^/]+\/[^/]+?)(?:\.git)?$/i,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match && REPO_PATTERN.test(match[1])) {
      const [owner, repo] = match[1].split('/');
      if (owner !== '.' && owner !== '..' && repo !== '.' && repo !== '..') {
        return match[1];
      }
    }
  }
  throw new Error(`Could not infer a GitHub owner/repo from remote URL "${trimmed}"`);
}

function hasSignatureBlock(tagBody) {
  return SIGNATURE_BLOCKS.some(([begin, end]) => {
    const start = tagBody.indexOf(begin);
    return start !== -1 && tagBody.indexOf(end, start + begin.length) !== -1;
  });
}

function verifyLocalSignedTag(run, tag, source) {
  const ref = `refs/tags/${tag}`;
  const summary = run('git', [
    'for-each-ref',
    '--format=%(objecttype)\t%(objectname)\t%(*objecttype)\t%(*objectname)',
    '--',
    ref,
  ]).toString('utf8').trim();
  if (!summary) {
    return { exists: false };
  }
  const [objectType, tagSha, targetType, targetSha] = summary.split('\t');
  if (objectType !== 'tag') {
    throw new Error(
      `Local tag ${tag} is a lightweight (${objectType}) tag; delete it (git tag -d ${tag}) so a signed annotated tag can be created`
    );
  }
  if (targetType !== 'commit' || targetSha !== source) {
    throw new Error(
      `Local tag ${tag} points to ${targetType || 'unknown'} ${targetSha || 'unknown'}, not commit ${source}; inspect or delete it before retrying`
    );
  }
  const tagObject = run('git', ['cat-file', 'tag', ref]).toString('utf8');
  const separatorIndex = tagObject.indexOf('\n\n');
  if (separatorIndex === -1) {
    throw new Error(`Local annotated tag ${tag} has an invalid format`);
  }
  const headerLines = tagObject.slice(0, separatorIndex).split('\n');
  const tagBody = tagObject.slice(separatorIndex + 2);
  if (
    !headerLines.includes(`object ${source}`) ||
    !headerLines.includes('type commit') ||
    !headerLines.includes(`tag ${tag}`)
  ) {
    throw new Error(
      `Local annotated tag ${tag} header does not match commit ${source} and tag name ${tag}; delete it (git tag -d ${tag}) before retrying`
    );
  }
  if (!hasSignatureBlock(tagBody)) {
    throw new Error(
      `Local annotated tag ${tag} is not signed; delete it (git tag -d ${tag}) so a signed tag can be created`
    );
  }
  return { exists: true, tagSha };
}

function verifyRemoteSignedTag(api, endpoint, tag, source, remote) {
  const refs = api(`${endpoint}/git/matching-refs/tags/${tag}`);
  if (!Array.isArray(refs)) {
    throw new Error(`Unexpected response querying remote tag ${tag}`);
  }
  const match = refs.find(ref => ref.ref === `refs/tags/${tag}`);
  if (!match) {
    return { exists: false };
  }
  if (match.object?.type !== 'tag' || !SHA_PATTERN.test(match.object?.sha ?? '')) {
    throw new Error(
      `Remote tag ${tag} is not an annotated tag (type: ${match.object?.type ?? 'unknown'}); remove it before creating a signed release tag`
    );
  }
  const tagObject = api(`${endpoint}/git/tags/${match.object.sha}`);
  if (tagObject.tag !== tag) {
    throw new Error(
      `Remote tag ref ${tag} points to a signed tag object named "${tagObject.tag ?? 'unknown'}" instead of "${tag}"`
    );
  }
  if (tagObject.object?.type !== 'commit' || tagObject.object?.sha !== source) {
    throw new Error(
      `Remote tag ${tag} points to ${tagObject.object?.sha ?? 'unknown'}, not ${source}`
    );
  }
  if (tagObject.verification?.verified !== true) {
    const reason = tagObject.verification?.reason ?? 'unknown';
    throw new Error(
      `Remote tag ${tag} signature is not verified by GitHub (reason: ${reason}); ensure your GPG/SSH signing key is added to GitHub (or remove the tag with "git push ${remote} :refs/tags/${tag}") before retrying`
    );
  }
  return { exists: true, tagSha: match.object.sha };
}

export async function startRelease({ plugin, remote = 'origin' }, run = command) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(plugin)) {
    throw new Error('Invalid top-level plugin directory');
  }
  if (!REMOTE_PATTERN.test(remote) || remote.startsWith('-')) {
    throw new Error(`Invalid git remote name "${remote}"`);
  }

  const repository = parseGitHubRepository(
    run('git', ['remote', 'get-url', '--', remote]).toString('utf8')
  );
  const pushUrls = run('git', ['remote', 'get-url', '--all', '--push', '--', remote])
    .toString('utf8')
    .trim()
    .split('\n')
    .filter(Boolean);
  if (pushUrls.length === 0) {
    throw new Error(`Git remote "${remote}" has no push URL`);
  }
  for (const pushUrl of pushUrls) {
    const pushRepository = parseGitHubRepository(pushUrl);
    if (pushRepository.toLowerCase() !== repository.toLowerCase()) {
      throw new Error(
        `Git remote "${remote}" push URL (${pushRepository}) does not match fetch repository (${repository})`
      );
    }
  }
  const endpoint = `repos/${repository}`;
  const api = (...args) => JSON.parse(run('gh', ['api', ...args]).toString('utf8'));

  run('git', ['fetch', '--no-tags', '--', remote, 'refs/heads/main']);
  const source = run('git', ['rev-parse', '--verify', 'FETCH_HEAD^{commit}']).toString('utf8').trim();
  if (!SHA_PATTERN.test(source)) {
    throw new Error(`Could not resolve commit SHA for ${remote}/main`);
  }

  const githubMainSha = api(`${endpoint}/git/ref/heads/main`)?.object?.sha;
  if (githubMainSha !== source) {
    throw new Error(
      `Remote ${remote}/main (${source}) does not match ${repository} main (${githubMainSha})`
    );
  }

  const treeEntry = run('git', ['ls-tree', '--full-tree', source, '--', plugin]).toString('utf8').trim();
  if (!treeEntry.startsWith('040000 tree ')) {
    throw new Error(`Plugin "${plugin}" must be a real top-level directory on ${remote}/main`);
  }

  const manifestEntries = run('git', [
    'ls-tree',
    '--full-tree',
    source,
    '--',
    `${plugin}/package.json`,
    `${plugin}/package-lock.json`,
  ]).toString('utf8').trim().split('\n').filter(Boolean);
  if (
    manifestEntries.length !== 2 ||
    manifestEntries.some(entry => !/^100(?:644|755) blob /.test(entry))
  ) {
    throw new Error(
      `Plugin "${plugin}" must contain regular package.json and package-lock.json files on ${remote}/main`
    );
  }

  const pkg = JSON.parse(run('git', ['show', `${source}:${plugin}/package.json`]).toString('utf8'));
  const lock = JSON.parse(run('git', ['show', `${source}:${plugin}/package-lock.json`]).toString('utf8'));
  const info = parseReleaseInfo(plugin, pkg, lock);

  const releaseTitle = `${info.plugin} ${info.version}`;

  const viewer = api('user')?.login;
  if (typeof viewer !== 'string' || viewer.length === 0) {
    throw new Error('Could not determine the authenticated GitHub user via gh');
  }

  const releases = api('--paginate', '--slurp', `${endpoint}/releases?per_page=100`).flat();
  const matches = releases.filter(release => release.tag_name === info.tag);
  if (matches.length > 1) {
    throw new Error(`Multiple releases already exist for tag ${info.tag}`);
  }
  const existingRelease = matches[0];
  if (existingRelease && !existingRelease.draft) {
    throw new Error(`Refusing to modify published release ${info.tag}`);
  }
  if (existingRelease && existingRelease.author?.login !== viewer) {
    throw new Error(
      `Existing draft release for ${info.tag} is authored by ${existingRelease.author?.login ?? 'unknown'}, not ${viewer}; delete or inspect it before retrying`
    );
  }

  const remoteTag = verifyRemoteSignedTag(api, endpoint, info.tag, source, remote);
  const localTag = remoteTag.exists ? { exists: true, tagSha: remoteTag.tagSha } : verifyLocalSignedTag(run, info.tag, source);

  if (!remoteTag.exists) {
    if (!localTag.exists) {
      run(
        'git',
        ['tag', '-s', '-m', `${info.plugin} ${info.version}`, '--', info.tag, source],
        { stdio: ['inherit', 'pipe', 'inherit'] }
      );
      const createdLocalTag = verifyLocalSignedTag(run, info.tag, source);
      if (!createdLocalTag.exists) {
        throw new Error(`Signed local tag ${info.tag} was not found after creation`);
      }
    }
    const prePushMainSha = api(`${endpoint}/git/ref/heads/main`)?.object?.sha;
    if (prePushMainSha !== source) {
      throw new Error(
        `${repository} main advanced from ${source} to ${prePushMainSha} before pushing tag ${info.tag}; delete the local tag (git tag -d ${info.tag}) and retry`
      );
    }
    run('git', ['push', '--', remote, `refs/tags/${info.tag}:refs/tags/${info.tag}`]);
  }

  const verifiedTag = verifyRemoteSignedTag(api, endpoint, info.tag, source, remote);
  if (!verifiedTag.exists) {
    throw new Error(
      `Remote tag ${info.tag} was not found on ${repository} after push; check git remote "${remote}" push URLs and URL rewrite rules`
    );
  }

  let draftRelease = existingRelease;
  if (!draftRelease) {
    draftRelease = JSON.parse(
      run(
        'gh',
        ['api', '--method', 'POST', `${endpoint}/releases`, '--input', '-'],
        {
          input: JSON.stringify({
            tag_name: info.tag,
            target_commitish: source,
            name: releaseTitle,
            body: '',
            draft: true,
            make_latest: 'false',
          }),
        }
      ).toString('utf8')
    );
  }

  if (
    !Number.isSafeInteger(draftRelease?.id) ||
    !draftRelease.draft ||
    draftRelease.tag_name !== info.tag ||
    draftRelease.author?.login !== viewer
  ) {
    throw new Error('Unexpected draft release response from GitHub');
  }

  const currentMainSha = api(`${endpoint}/git/ref/heads/main`)?.object?.sha;
  if (currentMainSha !== source) {
    throw new Error(
      `${repository} main advanced from ${source} to ${currentMainSha} before workflow dispatch; signed tag ${info.tag} was left pointing at ${source} without starting the workflow`
    );
  }

  run('gh', [
    'workflow',
    'run',
    WORKFLOW_FILE,
    '--repo',
    repository,
    '--ref',
    'main',
    '-f',
    `plugin=${info.plugin}`,
    '-f',
    `expected_source=${source}`,
  ]);

  return {
    ...info,
    repository,
    source,
    author: viewer,
    title: draftRelease.name,
    tagSha: verifiedTag.tagSha,
    releaseId: draftRelease.id,
    releaseUrl: draftRelease.html_url,
    reusedTag: remoteTag.exists,
    reusedDraft: Boolean(existingRelease),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [plugin, remote = 'origin', ...extra] = process.argv.slice(2);
    if (plugin === '-h' || plugin === '--help') {
      console.log('Usage: node scripts/start-plugin-release.mjs <plugin> [remote]');
    } else if (!plugin || extra.length > 0) {
      throw new Error('Usage: node scripts/start-plugin-release.mjs <plugin> [remote]');
    } else {
      const result = await startRelease({ plugin, remote });
      console.log(
        [
          `Started signed release preparation for ${result.tag}`,
          `  Source commit: ${result.source}`,
          `  Signed tag:    ${result.tag} (${result.tagSha})`,
          `  Draft release: ${result.releaseUrl ?? `id ${result.releaseId}`}`,
          `  Workflow:      https://github.com/${result.repository}/actions/workflows/${WORKFLOW_FILE}`,
        ].join('\n')
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
