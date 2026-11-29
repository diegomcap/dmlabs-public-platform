# DMLabs Real Terminals — per-session isolated broker (local development)

**NOT SAFE FOR PUBLIC INTERNET. NEVER ENABLE THE LAB BUILD FLAG OR CONFIGURE A CLOUDFLARE ROUTE YET.**

This opt-in variant adds a session broker. It never changes the default `compose.yaml`, the Astro website, or the DMLabs Kubernetes manifests.

## Key boundaries

- An authenticated browser session and mode map to a 128-bit opaque session ID (HMAC; not a user-controlled container name).
- Broker API receives only `{id,mode}`. It selects a **fixed image** and predefined resource settings. It cannot run an arbitrary image, choose a privileged flag, mount volumes, or run host commands on request.
- Broker holds Docker Engine access, gateway does **not**. Docker socket is equivalent to host administration; use a **disposable dedicated host** only.
- Broker creates **one new container and one new internal Docker network per browser login and mode**, then attaches only that container and the gateway to the private network. No host ports are published for shell containers.
- Limits per container: 384 MiB memory, 0.5 CPU, 96 processes, 128 MiB in-memory workspace, no capabilities, non-root, readonly root filesystem. Maximum 4 sessions; hard TTL 12 minutes; only one ttyd WebSocket client per container.
- Terraform example uses `terraform_data`, so `init`, `plan`, `apply`, `state`, and `destroy` are real but do not touch cloud or DMLabs.
- No Docker socket or host volumes inside either shell. Network marked `Internal:true`; no outbound access to cloud provider plugins.
- Broker checks `runsc` runtime by default; `runc` is allowed only with explicit local developer opt-in. **runc-only containers are not approved for untrusted multi-user execution.**

## Local test (disposable Docker workstation, not DMLabs control planes)

In the feature branch, change into `experiments/real-terminals`. Create a unique `.env` file:

```powershell
$Password = [guid]::NewGuid().ToString('N')
$CookieSecret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$BrokerToken = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
@(
  "LOCAL_GATEWAY_PASSWORD=$Password"
  "SESSION_SECRET=$CookieSecret"
  "BROKER_TOKEN=$BrokerToken"
  "SANDBOX_RUNTIME=runc"
  "BROKER_LOCAL_DEV=1"
) | Set-Content -Encoding ASCII .env
Write-Host "Gateway login password: $Password"
```

The `runc` option is for **one trusted developer on a local Docker workstation only**, never for public endpoints. On a dedicated Linux worker with gVisor installed, use `SANDBOX_RUNTIME=runsc` and `BROKER_LOCAL_DEV=0`; pin images to digests before considering a remote environment.

```powershell
docker compose -f compose.sessions.yaml config --quiet
docker compose -f compose.sessions.yaml build sandbox-image broker gateway
docker compose -f compose.sessions.yaml up -d broker gateway
docker compose -f compose.sessions.yaml ps
```

Open **http://127.0.0.1:8787**. Log in and navigate to `/term/linux/` and `/term/terraform/`. Two browser sessions with different login cookies must get different workspaces.

Inspect broker-created containers and session networks:

```powershell
docker ps --filter label=dmlabs.terminal.managed=true
docker network ls --filter label=dmlabs.terminal.managed=true
```

Stop the gateway and broker, and remove any lab-owned temporary containers and networks (run only on the dedicated test workstation):

```powershell
docker compose -f compose.sessions.yaml down --remove-orphans
# Broker handles SIGTERM and TTL cleanup. Inspect the two lists above for stranded resources.
```

In case of leftover resources, inspect labels and stop/remove them manually; **do not run blanket prune commands**.

## What is still missing before a public deployment

- A **separate execution host** or hardened VM/microVM fleet and a penetration review; don't install broker on existing cluster control planes.
- `runsc`/microVM isolation tested with Terraform and shell workloads, including network egress and resource-exhaustion tests.
- Origin network locked behind a trusted Cloudflare Tunnel, origin-side Access JWT validation for **every HTTP and WS request**, a narrow `/term/*` Access rule, rejection of header spoofing and a fail-closed gateway.
- Broker lifecycle recovery on crash/reboot, persistent lease metadata or orphan cleanup, idle eviction, metrics, rate limits across multiple instances, session termination on logout, quotas, audit events, and safe upgrades.
- Cloudflare Access and infrastructure identities must be kept separate from end-user sandboxes; no provider API credentials or secrets inside those sandboxes.
- No external provider installation: sandbox network has no egress. Terraform support here is real CLI for offline/local workflows, not real remote resource creation.

## Verification

From `experiments/real-terminals`, run `node --test gateway/*.test.mjs broker/*.test.mjs` (Node 24). GitHub PR CI also checks tests and Docker build without pushing images.

