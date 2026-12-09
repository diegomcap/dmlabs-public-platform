# Public rollout — lab.dmlabs.stream real terminals

Status: **PREPARATION ONLY. NOT ENABLED.** This guide accompanies PR #2.
The current Astro site remains public and uses simulated terminals. This does **not** authorize running arbitrary shell commands on the DMLabs Kubernetes control planes.

## Public routing target

| Path | Access rule | Backend |
| --- | --- | --- |
| `/`, `/projects/*`, `/playground/linux/*`, `/playground/terraform/*` | Public | Existing Astro/Nginx LAB |
| `/term/linux/*`, `/term/terraform/*` | Cloudflare Access **Allow** only named users | Dedicated gateway over private Cloudflare Tunnel |

The Access Application must match the **full path hierarchy including trailing paths** used for ttyd assets and WebSockets (not just the HTML page).
Keep the default LAB hostname route intact. Route the `/term/*` requests to the dedicated gateway *before* the general catch-all LAB origin route, using Cloudflare's supported per-path application/tunnel configuration, and test both HTTP and WebSocket routing. Do not invent or apply an unverified hostname route.

## Before any DNS, Tunnel, Access or feature-flag changes

- [ ] Dedicated, disposable Linux execution worker outside the CP01/CP02/CP03 control planes and the home LAN trust zone. Broker requires Docker admin rights: never mount the Docker socket on a host serving sensitive workloads.
- [ ] Use gVisor `runsc` or tested microVM isolation; runtime verified with real Linux and Terraform workflows.
- [ ] Pin trusted runtime and sandbox images by immutable digest, scan for vulnerabilities and rebuild regularly.
- [ ] No inbound access to broker or ttyd; only private gateway ingress over a tunnel. No direct public port/port-forward route.
- [ ] Firewall egress from sandboxes to RFC1918 home LAN, cluster networks, host networking, service networks and metadata IPs; prove via negative tests. Prefer no outbound network unless Terraform provider use is explicitly designed and restricted.
- [ ] No cloud provider credentials, Kubernetes service account token, Docker socket, hostPath, host mounts or persistent secrets in sandboxes.
- [ ] Verify gateway/broker lifecycle after Docker restart, session expiration, browser disconnect, crash and host reboot; verify orphan cleanup and resource quotas.
- [ ] Require Access MFA and an explicit email allowlist. Create an Access Self-hosted Application scoped to `lab.dmlabs.stream/term/*`, not to the entire LAB domain.
- [ ] Configure `ACCESS_TEAM_DOMAIN` = `https://<team>.cloudflareaccess.com`, `ACCESS_AUD` from the exact Access application, and `ALLOWED_EMAILS` only after its identity policy exists. Never put these into Git, and use managed secrets on the dedicated worker.
- [ ] Protect the ingress so user-supplied `Cf-Access-Jwt-Assertion` headers are stripped/replaced by the trusted edge. The origin *must* validate the JWT signature, issuer, AUD, expiry and allowed user on every HTTP and WebSocket upgrade. Block direct origin access.
- [ ] Confirm origin and WebSocket header routing (including ttyd's `-b /term/linux` and `-b /term/terraform`). Cloudflare Access cookies alone are not a valid origin authorization check.
- [ ] Run e2e tests with two different identities to confirm distinct sandboxes. Exceed 4-session cap; test 12-minute TTL and web browser refresh/idle behavior.
- [ ] Capture only limited security audit metadata (not typed terminal commands/secrets), alerts, rate limiting and abuse protection.
- [ ] Review broker kill/recovery semantics and remove orphan resources on restart, **before** treating it as multi-tenant secure.
- [ ] Get an independent security review before allowing arbitrary shell execution from the public Internet.

## Application controls

The gateway Cloudflare mode now fails at startup unless all are set:

- `GATEWAY_MODE=cloudflare`
- `GATEWAY_ORIGIN=https://lab.dmlabs.stream`
- `SESSION_PROVIDER=broker`
- `PUBLIC_RUNTIME_APPROVED=yes` (deliberate operator opt-in, **not** a replacement for security review)
- `SESSION_SECRET` >=48 chars and `BROKER_TOKEN` >=48 chars
- `BROKER_URL` points to the private broker and is not Internet-accessible
- `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_EMAILS`

No public Cloudflare Compose or Kubernetes manifest is provided intentionally: the isolated worker and its private network have not yet been selected or tested. Do not set `PUBLIC_RUNTIME_APPROVED=yes` until the checklist has been proven.

Astro's optional real-terminal links are gated by `PUBLIC_REAL_TERMINALS_ENABLED=true` **at build time**. Keep this unset for now. Turning on links does not enable a backend or make the terminal secure.

## Safe checks while the real backend is disabled

```bash
curl -I https://lab.dmlabs.stream/
curl -I https://lab.dmlabs.stream/playground/linux/
curl -I https://lab.dmlabs.stream/playground/terraform/
curl -I https://docs.dmlabs.stream/
```

`/term/*` should NOT expose an executable terminal until every gate above is complete. If a proxy route is tested in staging, it must have a non-executing stub origin until security validation is complete.

**Rollback:** keep the current Astro image pin, disable real-terminal flag, disable new tunnel ingress route, and stop the dedicated worker. Do not modify DOCS or the existing Kubernetes LAB deployment until this plan passes.
