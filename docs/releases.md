# Preparing signed plugin releases

The **Prepare signed plugin release** workflow builds the release archive once
in GitHub Actions, records SLSA build provenance, signs the archive with cosign,
and stages a GitHub release draft. Maintainers still review Artifact Hub metadata,
release notes, and the final publication.

Existing archive formats, package names, `<plugin>-<version>` release tags, and
Artifact Hub URL/checksum annotations are unchanged. Signatures and provenance
are additional release attachments, not files inside the plugin archive.

## Release preparation

1. Prepare and merge the plugin source and version bump into `main`. Update both
   the plugin's `package.json` and `package-lock.json`. Do not calculate the
   release checksum from a separate local build.
2. Start the release locally with the launcher script (using a GPG or SSH
   signing key registered on GitHub):

   ```sh
   node scripts/start-plugin-release.mjs <plugin> [remote]
   ```

   `remote` defaults to `origin` (pass `upstream` if your `origin` is a fork).
   The launcher fetches `main`, creates and pushes a signed
   `<plugin>-<version>` annotated tag, verifies its signature on GitHub, creates
   the draft release, and dispatches **Prepare signed plugin release** on `main`
   with `expected_source` pinned to that commit SHA so the workflow fails closed
   if `main` advances before dispatch.

   To run those steps manually instead, create and push the signed annotated Git
   tag at that `main` commit:

   ```sh
   git fetch origin main
   git tag -s <plugin>-<version> origin/main -m "<plugin> <version>"
   git push origin refs/tags/<plugin>-<version>
   ```

   For example, `git tag -s plugin-catalog-0.5.0 origin/main -m "plugin-catalog 0.5.0"`.
   Then select **Prepare signed plugin release** in Actions, choose `main`, and
   enter the top-level plugin directory, for example `ai-assistant`. In either
   flow, the publishing job requires the signed tag to already exist, point
   directly to the workflow's `main` commit, and verify cleanly on GitHub
   (`Verified`).
3. Actions checks out the exact workflow commit, installs with `npm ci`, builds,
   and runs the existing `npm run package` command. It attests that archive in
   the producing job, then passes the archive and provenance to a separate
   publishing job. It accepts neither arbitrary source refs nor prebuilt uploads
   as inputs.
4. The publishing job verifies the signed release tag and the provenance's
   workflow identity and source commit, signs the archive, and attaches the
   release assets to the **draft** release for that tag:
   - `<package>.tar.gz`
   - `<package>.tar.gz.sigstore.json`
   - `<package>.tar.gz.intoto.jsonl`
5. After the run succeeds, use its summary to prepare the existing versioned
   metadata directory, such as `ai-assistant/0.4.2-alpha/`, and snapshot the
   release documentation as usual. Add release notes and the reported
   `headlamp/plugin/archive-url` and `headlamp/plugin/archive-checksum` values
   to `artifacthub-pkg.yml`. Validate the metadata against the staged draft
   release's archive checksum and expected `.sigstore.json`/`.intoto.jsonl`
   attachment presence before opening the metadata PR (cryptographic
   verification still uses `cosign` and `gh attestation verify` below):

   ```sh
   node scripts/validate-artifacthub-metadata.mjs --verify-release ai-assistant/0.4.2-alpha/artifacthub-pkg.yml
   ```

   Pull requests touching `artifacthub-pkg.yml` (or `artifacthub-pkg.yaml`) also
   run this validator automatically in CI (offline checks plus checksum
   verification against any published GitHub release). Open a metadata PR for
   review.
6. Publish the verified draft when metadata and release notes are approved.
   Coordinate metadata merging and publication: Artifact Hub cannot download
   draft assets, so a metadata entry merged before publication temporarily
   points to an unavailable archive.

The release tag identifies the source used to build the plugin, not the later
metadata-only commit. A published version cannot be reused. Bump the version
for source changes rather than rebuilding and replacing its released archive.

The workflow builds only its own `main` commit so provenance accurately names
the source. To release older source or a maintenance branch, first design and
document a matching provenance/identity policy; do not simply remove this guard.

## Failures and reruns

Preparation runs for the same plugin are serialized. Do not edit the tag,
release assets, or publish the draft while a run is in progress.

On a publishing failure (including if the signed tag was not pushed before
triggering the workflow), fix the cause—for example, push the signed tag at the
build's source commit—and use **Re-run failed jobs** within seven days. The
successful build job's saved artifact is reused; missing attachments are added
without overwriting existing ones. Existing signatures and provenance must
verify, the archive must match byte for byte, and the signed tag must remain
verified and point to the original source commit. The helper verifies all
downloaded release attachments before reporting success.

GitHub can leave an empty `starter` asset after an upload error. Failed-job
reruns remove only expected zero-byte starter placeholders, after verifying
all completed attachments and rechecking the draft, tag, and placeholder.
Completed archives are never deleted or replaced. Nonempty incomplete assets,
concurrent edits, and deletion errors stop recovery with an explicit error;
inspect the draft before retrying.
Download counters are excluded from attachment comparisons because verification
itself can increment them; the other attachment fields remain checked.
Previously verified attachments are compared again after uploading missing
files, so replacing an attachment with identical bytes but a new asset ID
still fails preparation.

Re-running the entire workflow rebuilds the archive. Packaging is not assumed
to be byte-reproducible, so a different archive is rejected rather than silently
invalidating the reviewed Artifact Hub checksum. After artifacts expire, recover
the original bytes through a maintainer-controlled process or prepare a new
version. Do not bypass the mismatch check.

An unsuccessful run can leave an incomplete **draft**. It is not automatically
deleted or published. Inspect errors and rerun failed jobs; if abandoning a
preparation, manually remove only its draft and unused tag.

## Verifying a downloaded plugin

Download the archive, signature, and provenance from the same GitHub release.
Choose the intended release tag independently of the downloaded filenames.
For example, run the following in a shell that stops on verification errors:

```sh
set -eu
tag=ai-assistant-0.4.2-alpha
package=headlamp-k8s-ai-assistant-0.4.2-alpha.tar.gz
source=$(gh api "repos/headlamp-k8s/plugins/commits/${tag}" --jq .sha)

cosign verify-blob "$package" \
  --bundle "${package}.sigstore.json" \
  --certificate-identity 'https://github.com/headlamp-k8s/plugins/.github/workflows/prepare-plugin-release.yml@refs/heads/main' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

gh attestation verify "$package" \
  --repo headlamp-k8s/plugins \
  --bundle "${package}.intoto.jsonl" \
  --cert-identity 'https://github.com/headlamp-k8s/plugins/.github/workflows/prepare-plugin-release.yml@refs/heads/main' \
  --source-digest "$source" \
  --source-ref refs/heads/main
```

Use cosign v3.0.6 or newer (the workflow explicitly installs v3.0.6) and a current
GitHub CLI. This supports the signed timestamps in Rekor v2 bundles; the example
does not target older cosign versions that need additional timestamp flags.
The commit API resolves the intended tag to its source commit, including
annotated tags. `--source-digest` enforces that commit rather than accepting
any archive built by the workflow; renaming an older release's attachments
does not make their provenance match a different source commit.
`--source-ref` additionally requires the producing run to have built `main`.
The default human-readable verification output is not a substitute for these
checks. Omitting `--bundle` lets `gh` retrieve the attestation from GitHub
instead; retain both source constraints.

The existing Artifact Hub checksum continues to identify the same archive.
Publishing these additional attachments does not automatically make plugin
installers enforce signature or provenance verification.

## Verifying signed Git tags

Plugin release tags prepared through this workflow are cryptographically signed
by a release maintainer using a GPG or SSH signing key. Historical tags prior to
`app-catalog-0.10.0` and `plugin-catalog-0.5.0` may be lightweight or unsigned
annotated tags and cannot be verified with `git tag -v`.

Before trusting a signed tag, confirm the expected release maintainer (see
[`.github/CODEOWNERS`](../.github/CODEOWNERS) and [`README.md`](../README.md))
and signing-key fingerprint through a trusted project channel; the tagger name
and email alone are not proof of authorization.

On [GitHub](https://github.com/headlamp-k8s/plugins/tags), the **Verified**
label means GitHub verified the tag signature against a registered signing key.
Confirm that the signer and key match an authorized project maintainer.

### SSH-signed tags

Download candidate SSH signing keys for the confirmed maintainer's GitHub
username (`USERNAME`) and inspect their fingerprints first (do not use
authentication keys as signing keys):

```sh
curl --fail --silent --show-error "https://api.github.com/users/USERNAME/ssh_signing_keys" \
  --output signing-keys.json
jq -r '.[].key' signing-keys.json > candidate-signing-keys.pub
ssh-keygen -lf candidate-signing-keys.pub
```

Copy only the single public-key line matching the independently confirmed
fingerprint into `release-signing-key.pub` (do not add the entire candidate list
to `allowed_signers`), then verify the tag with the confirmed signer's `EMAIL`:

```sh
ssh-keygen -lf release-signing-key.pub
printf 'EMAIL namespaces="git" %s\n' "$(cat release-signing-key.pub)" > allowed_signers
git -c gpg.ssh.allowedSignersFile="$PWD/allowed_signers" tag -v <plugin>-<version>
```

### GPG-signed tags

Obtain the public-key file containing only the independently confirmed signing
key from the release maintainer's published channel and inspect its primary and
subkey fingerprints before importing:

```sh
gpg --show-keys --fingerprint --with-subkey-fingerprint release-signing-key.asc
```

After confirming the fingerprints match:

```sh
gpg --import release-signing-key.asc
git tag -v <plugin>-<version>
```

Local verification must exit with status `0` and match the confirmed signer and
fingerprint. A `Good "git" signature` message followed by `No principal matched`
is not a successful verification.

## Scope and testing

This workflow applies to new releases prepared through it. Existing release
archives and metadata are not changed, and historical build provenance is not
fabricated. Container image builds are a separate publishing path.

Helpers use the current repository identity so fork tests do not write to the
upstream repository. Fork signatures must not be trusted as upstream signatures.

Run the dependency-free helper tests with:

```sh
node --test scripts/plugin-release.test.mjs scripts/validate-artifacthub-metadata.test.mjs
```

Tests substitute the GitHub CLI and cosign boundary while exercising real
files and hashing. Validate OIDC, real attestations, and a draft release in a
fork before using the workflow for a production release.
