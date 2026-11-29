# DMLabs Real Linux + Terraform — authenticated local gateway PoC

**LOCAL TRUSTED USER ONLY. NOT APPROVED FOR PUBLIC DEPLOYMENT.** This proof of concept demonstrates authenticated HTTP + WebSocket proxying to **real** Linux Bash and Terraform CLI processes inside Docker containers. It is not a safe multi-user arbitrary-code execution service. **Do not run on Kubernetes control-plane nodes or publish via Cloudflare Tunnel.**

## What's new over the initial PoC

- Dedicated `gateway` on **127.0.0.1:8787**: local password login with signed `HttpOnly; SameSite=Strict` cookie; login Origin check, authentication check on **every** HTTP/WS request, one WebSocket client per mode, 15-minute WS cutoff, 30-minute cookie expiry, rejected access to unknown paths, request/connection limits.
- Linux and Terraform ttyd containers no longer publish host ports. They are reachable **only** on Compose's internal Docker network.
- Each mode retains its own `ttyd` and in-memory workspace. No host volumes, root privilege, Docker socket, Kubernetes credentials or cloud tokens.
- Experimental **Cloudflare Access JWT verification mode** in gateway code (JWKS signature, issuer, audience, email allowlist) as a *reference design only*, not a supported public deployment. The stronger per-user sandbox isolation, network controls and external security review remain unimplemented.
- Optional links from Astro pages to `/term/linux/` and `/term/terraform/` are controlled by `PUBLIC_REAL_TERMINALS_ENABLED=true` **at Astro build time**; default = off. Do **not** enable for the public LAB until the entire access/isolated-runtime architecture exists.

## Test locally on a trusted Docker Desktop / Docker Engine workstation

**Do not deploy this Compose file to CP01/CP02/CP03 or an Internet-accessible host.**

From `experiments/real-terminals` of the feature branch:

On **Windows PowerShell 5.1**, create local credentials that are never committed:

```powershell
$Password = [guid]::NewGuid().ToString('N')
$Secret = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
@("LOCAL_GATEWAY_PASSWORD=$Password", "SESSION_SECRET=$Secret") | Set-Content -Encoding ASCII .env
Write-Host "Local gateway password: $Password"
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

Open `http://127.0.0.1:8787` and sign in using the displayed password. Navigate to Linux or Terraform through the gateway. **Ports 7681 and 7682 must NOT be exposed on the workstation.**

Run Linux commands such as `pwd`, `ls`, `mkdir demo`, `python3`, `git`, `jq`, `grep`, `find`, `vim`, `bash` and explore the ephemeral workspace. Terraform uses a built-in `terraform_data` example with **real** `terraform init`, `validate`, `plan`, `apply -auto-approve`, `state list`, `output` and `destroy -auto-approve`, without external provider access or cloud charges.

Stop and wipe memory-only files:

```powershell
docker compose down --remove-orphans
Remove-Item .env
```

## CI validation

`node --test` within `gateway/` checks failed authentication, CSRF Origin, signed session cookie, HTTP proxy and rejection of unauthorized WebSockets. GitHub Actions validates Compose, the Node tests and builds both images. Builds are **not published** to GHCR.

## Production readiness blockers

This gateway is suitable only for **one trusted local user**. Login **does not provide remote shell isolation**. The container still allows arbitrary code execution within itself; a container escape or abuse is a serious risk. Cloudflare Access plus JWT validation is an authentication layer, **not** an execution sandbox. Before integrating real terminals into `lab.dmlabs.stream`, implement and review:

1. Dedicated worker hosts, a separate cluster, or VM/microVM runtime (gVisor/Kata may reduce risks; microVMs preferred for untrusted public code). **Never use the shared control-plane nodes as execution workers.**
2. Per-user/per-session **fresh** sandbox with immutable image, workspace separation, TTL, concurrency caps, idle shutdown, no reuse between users, hard deletion at expiry, quotas and rigorous auditing.
3. Default-deny egress with allowlists for any approved Terraform provider plugins. Block access to LAN/cluster network ranges and metadata endpoints. No cloud credentials by default. No Docker socket or host mount.
4. Cloudflare Access application policies applying to `/term/*` paths while leaving the rest of `lab.dmlabs.stream` public; trusted ingress must strip any incoming forged Access assertion header before JWT validation; WebSocket handling and Origin enforcement; authenticated session issuance and authorization; defense in depth against direct-origin bypass.
5. Security assessment, abuse/rate limits, logging without secrets, patching and live failure drills.

The Astro site remains `output: static` and is **not changed in production** by this PoC; default playgrounds stay simulated. `docs.dmlabs.stream` unchanged.

## References

- [Cloudflare: validate Access JWTs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
- [ttyd options: --check-origin, --base-path, --max-clients](https://github.com/tsl0922/ttyd)
