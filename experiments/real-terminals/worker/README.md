# DMLabs isolated execution worker — stage 1 (NOT public)

## Current state

This directory contains preflight and runtime checks only. **No VM has been provisioned or modified by GitHub, and the public LAB/DOCS and Kubernetes cluster are unchanged.** The PR intentionally has no workflow that SSHes to user systems or deploys Cloudflare Tunnel routes.

The current broker uses Docker Engine privileges to allocate containers and bridge networks; a compromised broker has host-admin-level access. A dedicated, disposable worker is mandatory and `runsc` mitigates some container attack surfaces but does not make arbitrary untrusted code execution fully safe.

## Required dedicated VM

- Ubuntu Server **24.04 LTS**, amd64 or arm64; separate VM from `dmlabs-cp01`, `dmlabs-cp02`, `dmlabs-cp03`.
- Initial staging sizing: **2 vCPU, 4 GiB RAM, 40 GiB disk**. Planning estimate, not a benchmark; adjust after resource tests.
- A **separate VM/host trust zone** with a hypervisor firewall that blocks new connections to control-plane subnets, home/private LANs, Kubernetes pod/service CIDRs, hypervisor management, metadata endpoints and all other sensitive infrastructure. Ideally no Internet access from workloads. Docker `internal: true` alone is insufficient.
- No shared folders, USB passthrough or credentials from the main DMLabs environment. No Kubernetes node enrollment, kubeconfig, cloud tokens or SSH agent forwarding.
- Docker Engine and Compose plugin installed on this VM from their official supported installation instructions. Install gVisor `runsc` using the **official gVisor documentation** on this VM only; verify it appears in `docker info`. Do not copy daemon.json from the control-plane nodes.
- Restrict SSH to the VM administration network and secure the VM/hypervisor firewall before starting any Docker services.

## Prepare without modifying a host

On the **new VM only**, clone the feature branch and run the audit:

```bash
git clone --branch feature/real-linux-terraform-local-poc --single-branch \
  https://github.com/diegomcap/dmlabs-public-platform.git
cd dmlabs-public-platform/experiments/real-terminals
bash worker/audit-worker.sh
```

This audit is intentionally **read-only**; a passing result does not establish network safety. It fails if it sees common K8s node artifacts or missing `runsc`; manually confirm hostname, VM identity and hypervisor rules too.

## Build and inspect a sandbox image

For isolated worker testing, promote the built image to a *private approved registry* and pin it by digest. Do not treat a locally built mutable `:local` tag as an approved production image. Review base-image versions and SBOM/vulnerability report before using an artifact.

```bash
# Once the approved digest has been obtained and pulled explicitly:
# docker pull <approved-registry>/<sandbox>@sha256:<64 hex>
bash worker/check-runtime.sh '<approved-registry>/<sandbox>@sha256:<64 hex>'
```

The runtime test starts a **single disposable runsc container** with no networking, no host mounts, no privileges, a read-only root filesystem and tmpfs work area; it checks UID, writability, Docker socket and Kubernetes token absence, and actual Terraform binary execution.

## Manual staging acceptance gates

- [ ] `audit-worker.sh` passes on the dedicated VM
- [ ] `check-runtime.sh` passes with a reviewed immutable image digest
- [ ] Hypervisor-level firewall tested by attempting connections from a sandbox to home-LAN IPs, every DMLabs node, pod/service CIDRs and metadata IPs; all attempts fail. Prove expected permitted localhost-private interactions work.
- [ ] `runsc` active in the Docker container's `HostConfig.Runtime`
- [ ] Terraform offline apply/destroy works, and Linux commands work; file changes isolated per session
- [ ] Limit tests: four concurrent sessions allowed, fifth rejected
- [ ] Test TTL and cleanup, broker process termination, worker restart and crash/recovery: no retained sessions, containers, networks or credentials
- [ ] Broker-to-engine administrative privilege is accepted ONLY on the disposable dedicated worker; restrict socket accessibility
- [ ] Cloudflare Access service and tunnel **not yet enabled**; no direct network path from the Internet or CP nodes to the Docker socket or ttyd
- [ ] Run threat-model review before any public shell enablement

## Next architecture phase

The existing `compose.sessions.yaml` is for **loopback local development**, with a configurable `runc` developer option. It is not a production runsc deployment recipe: the broker currently lacks robust recovery and orphan reconciliation after crashes/reboots; no separate public deployment compose will be supplied until those behaviors, network-deny tests and identity controls are verified.

Do **not** add an image `PUBLIC_REAL_TERMINALS_ENABLED=true` to Astro, enable `PUBLIC_RUNTIME_APPROVED=yes`, merge PR #2, or create `lab.dmlabs.stream/term/*` tunnel routes yet. The existing public LAB remains unchanged.
