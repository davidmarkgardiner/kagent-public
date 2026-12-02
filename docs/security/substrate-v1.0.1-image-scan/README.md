# Agent Substrate v1.0.1 image scan

Scanned 2 December 2026 with Trivy 0.77.0. The vulnerability database was updated at 07:01 UTC. Scans ran against public GHCR manifest digests and included operating-system and library vulnerabilities. They covered all 11 published components on Linux amd64 and arm64 for each publisher, plus both architectures of the `kagent-dev/substrate/ateapi:v1.0.0` image for comparison with kagent's pin. Each report's digest and architecture matched the registry inventory. [kagent-dev release](https://github.com/kagent-dev/substrate/releases/tag/v1.0.1) · [agent-substrate release](https://github.com/agent-substrate/substrate/releases/tag/v1.0.1) · [kagent version support](https://kagent.dev/docs/kagent/latest/reference/versions/)

| Publisher and tag | Digests scanned | Unique Critical CVEs | Unique High CVEs |
| --- | ---: | ---: | ---: |
| kagent-dev v1.0.1 | 22 | 0 | 8 |
| agent-substrate v1.0.1 | 22 | 0 | 8 |
| kagent-dev v1.0.0, ateapi comparison | 2 | 0 | 2 |

Counts deduplicate CVE IDs across each row. The v1.0.1 rows share the same eight High IDs. [Image inventory](images.csv) · [Findings by image and package](findings.csv) · [Database metadata](trivy-db-metadata.json) · [Additional atelet package inventory](atelet-package-inventory.csv)

## Findings that affect rollout decisions

- **OpenFGA authorization, CVE-2026-137181.** Every `ateapi` image scanned contains OpenFGA 1.20.0. The vendor fixes the issue in 1.23.0. Tagged Substrate source uses OpenFGA `Check` for access decisions and defines authorization rules containing `or`. The advisory requires specific timing conditions or caching behaviour. For shared AKS, verify which identities can reach `ateapi` and request a supported patched build before expanding access. [OpenFGA advisory](https://github.com/openfga/openfga/security/advisories/GHSA-637h-v79h-mvqf) · [Substrate authorization code](https://raw.githubusercontent.com/kagent-dev/substrate/v1.0.0/cmd/ateapi/internal/authz/authorizer.go) · [Substrate authorization model](https://raw.githubusercontent.com/kagent-dev/substrate/v1.0.1/cmd/ateapi/internal/authz/model.fga)
- **Egress hardening differs by publisher.** The November 20 `agent-substrate` release documents blocking loopback, link-local, unspecified, and metadata destinations after DNS resolution. The November 8 `kagent-dev` release does not document that fix. Verify the shipped digest and review wildcard HTTP(S) egress rules. Use explicit internal destinations where the workload supports them. [agent-substrate release](https://github.com/agent-substrate/substrate/releases/tag/v1.0.1) · [kagent-dev release](https://github.com/kagent-dev/substrate/releases/tag/v1.0.1)
- **Other High findings.** Both publishers have `go-jose` 4.1.4 in `atelet` and `objectstore-plugin`, an affected version for the CVE-2026-116587 denial of service when parsing untrusted JWKs. Most Substrate Go components also contain `x/net` 0.60.0, which Trivy flags for CVE-2026-78661. That advisory concerns HTML parsing, so exposure depends on the code path. `atelet` has additional Debian library findings and `envoy-dataplane` has an Ubuntu apt finding. [Go JOSE advisory](https://github.com/advisories/GHSA-mgcc-cww5-fp2q) · [Go HTML parser advisory](https://pkg.go.dev/vuln/GO-2026-6860)
- **Targeted package inventory.** The amd64 `atelet` binary from `agent-substrate` contains Go 1.27.4 and `klauspost/compress` 1.20.4. The corresponding `kagent-dev` image contains Go 1.27.3 and `compress` 1.19.1. Trivy did not report CVE-2026-116591, but 1.19.1 is in the upstream advisory's affected range. The inventory confirms the component is present. Reachability still needs assessment. [zstd advisory](https://github.com/advisories/GHSA-fpmh-frq8-7rj8) · [Go HTTP advisory](https://pkg.go.dev/vuln/GO-2026-6859)

The scan covered published images. Workplace mirror identity, runtime configuration, separately downloaded sandbox assets, host packages, and exploitability remain unverified. kagent v1.0.1 pins the kagent-dev Substrate 1.0.0 release. Use an upgrade pairing supported by the maintainers. [Version support](https://kagent.dev/docs/kagent/latest/reference/versions/)

## Reproduce a scan

Use a digest reference and the matching Linux architecture from the image inventory. Trivy can fetch a newer vulnerability database, so a rerun can produce different findings.

```sh
IMAGE='{{SCANNED_DIGEST_REFERENCE}}'
PLATFORM='linux/{{LINUX_ARCH}}'

trivy image --image-src remote --platform "$PLATFORM" \
  --scanners vuln --pkg-types os,library --format json "$IMAGE"
```
