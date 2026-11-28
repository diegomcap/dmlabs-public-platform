# DMLabs Public Platform — Astro + Starlight

Two **public-only static sites** designed for your DMLabs Kubernetes cluster.

| Public hostname | Kubernetes Service | Technology |
| --- | --- | --- |
| `lab.dmlabs.stream` | `dmlabs-lab.dmlabs-public.svc.cluster.local:80` | Astro |
| `docs.dmlabs.stream` | `dmlabs-docs.dmlabs-public.svc.cluster.local:80` | Astro + Starlight |

## Status: project prepared, NOT deployed

This bundle contains source code, multi-stage Dockerfiles, Kubernetes YAML, GitHub Actions publishing, an Argo CD Application template and Cloudflare Tunnel routing instructions. It has **not** been applied to your cluster; no DNS records, cloudflare routes, registry packages or repositories have been changed.

## Prerequisites

- A Git repository accessible to GitHub Actions and Argo CD, with this project at the repository root. Existing DMLabs GitOps root may alternatively point to this folder.
- Node.js >= 22.23.4, for local development, or GitHub Actions (images build with Node 24).
- A working container registry and immutable image tags; examples use GHCR.
- A working Cloudflare Tunnel with network access to `dmlabs-public` Services.

## 1. Preflight (read only)

```bash
bash scripts/preflight.sh
python3 scripts/validate-render.py
```

## 2. Develop and build

```bash
cd apps/lab
npm install
npm run build
cd ../docs
npm install
npm run build
```

Commit both `package-lock.json` files after `npm install`. Docker will use `npm ci` when lockfiles are present.

For previews, use `npm run dev` inside either app (Astro's default development port is 4321).

## 3. Push to GitHub and publish GHCR images

The workflow `.github/workflows/build-publish.yml` publishes two images for every `main` change in `apps/**`:

```
ghcr.io/<owner-lowercase>/dmlabs-lab:<git-commit-sha>
ghcr.io/<owner-lowercase>/dmlabs-docs:<git-commit-sha>
```

**GHCR package visibility:** images may initially be private. Either set both packages to Public (since these sites contain only public assets) or configure `imagePullSecrets` in the `dmlabs-public` namespace using your preferred protected secret-management workflow. Never commit registry tokens.

## 4. Update image refs (GitOps)

Edit these YAML files to reference the **actual immutable published image tags**, then commit:

```
k8s/public/lab.yaml
k8s/public/docs.yaml
```

Replace `ghcr.io/REPLACE_OWNER/...:REPLACE_SHA` with the corresponding GHCR images. Keep tag immutable and repeat this update for each release. The initial manifests intentionally contain placeholders to prevent accidental deployment from an unrelated registry.

## 5. Argo CD

Copy `argocd/application-template.yaml` to `argocd/application.yaml` and set `repoURL` to your real Git URL (and `path` if this project is nested). Commit the file. Have Argo CD create/reconcile the Application using your established DMLabs app-of-apps strategy, or explicitly apply it:

```bash
kubectl -n argocd apply -f argocd/application.yaml
kubectl -n argocd get application dmlabs-public
kubectl -n dmlabs-public rollout status deploy/dmlabs-lab --timeout=180s
kubectl -n dmlabs-public rollout status deploy/dmlabs-docs --timeout=180s
kubectl -n dmlabs-public get pods,svc -o wide
```

No automatic sync is enabled for first deploy. Once validated, enable it if it matches your established GitOps flow.

## 6. Cloudflare Tunnel (existing tunnel)

In the Cloudflare dashboard, choose the **existing** DMLabs Tunnel and add *published application* routes:

```
Hostname: lab.dmlabs.stream
Service URL: http://dmlabs-lab.dmlabs-public.svc.cluster.local:80

Hostname: docs.dmlabs.stream
Service URL: http://dmlabs-docs.dmlabs-public.svc.cluster.local:80
```

The exact setup depends on whether your tunnel is remotely managed from the dashboard or locally managed by a config file/ConfigMap. Do not configure the same hostname twice or edit a cloudflared ConfigMap managed by Argo CD without updating Git.

**Do not create another tunnel, open router ports, or expose Kubernetes API ports.**

If Cloudflare Tunnel cannot reach the Services, inspect egress policies from the Cloudflare namespace and ingress policies affecting `dmlabs-public` (including Calico tier policies). Test in-cluster name resolution and HTTP access before adjusting policy.

## 7. Validate

```bash
kubectl -n dmlabs-public get svc,endpointslice,pods
kubectl -n dmlabs-public port-forward svc/dmlabs-lab 18080:80
# In another terminal: curl -I http://localhost:18080/
```

Repeat for docs on local port 18081. Then, after publishing the tunnel routes:

```bash
curl -IL https://lab.dmlabs.stream/
curl -IL https://docs.dmlabs.stream/
```

Both sites have `GET /healthz` probes, are static, run as UID 101 with a read-only root filesystem, use CPU/memory limits, and carry no Kubernetes API token.

## Network policies

An optional inbound Kubernetes NetworkPolicy is included at `k8s/optional/networkpolicy-cloudflare-only.yaml`. It restricts inbound network traffic to namespace `cloudflare`. It is **not activated** in the default Kustomize file. Validate the actual Cloudflare namespace and other access paths before enabling it. Also review pre-existing Calico policy tiers.

## Security & publication checklist

- Do not publish kubeconfigs, Secrets, internal IPs, kube-vip address, tokens, Argo CD administration or other private operational data.
- Lock down GitHub branch protection and workflow permissions before sharing repositories or accepting PRs.
- The sample docs are educational summaries, not an automatic export of the live cluster.
- Scan resulting container images, adopt digest pinning, and keep dependencies and runtime images current.
- Keep public static sites separated from admin interfaces and interactive lab sandboxes.

## Rollback

Revert the Git commit containing the image change, sync the Argo CD Application, and verify both deployments become Ready. Do not patch Argo-owned objects manually without tracking the Git change.

## Technical references

- https://docs.astro.build/en/install-and-setup/
- https://starlight.astro.build/manual-setup/
- https://docs.astro.build/en/recipes/docker/
- https://argo-cd.readthedocs.io/en/latest/user-guide/kustomize/
- https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/deployment-guides/kubernetes/
