# DMLabs — real Linux & Terraform terminals (local PoC only)

**NOT FOR PUBLIC DEPLOYMENT.** A working shell behind ttyd is arbitrary code execution. This is a **local, single-user proof of concept**, not a finished public sandbox. Do not deploy on DMLabs control-plane nodes or behind a public Cloudflare Tunnel.

## What is real

- Ubuntu 24.04 Bash shell with genuine installed commands such as git, python3, jq, find, grep, sed, awk, curl, vim, and process utilities.
- Genuine Terraform 1.17.2 CLI, real HCL parsing, fmt, init, validate, plan, apply, state, output and destroy.
- Built-in terraform_data example works offline, without provider plugins, accounts, credentials, or cloud infrastructure. State is ephemeral in RAM.
- Read-only image, no host mounts, no service-account token, non-root user, capability drop, no-new-privileges, container resource limits, private internal bridge network and ports bound to 127.0.0.1.

A container is **not a full Linux machine**. No systemd, root privileges, package installation at runtime, host filesystem, Kubernetes, cloud credentials, or arbitrary external network. Terraform provider downloads and remote cloud operations requiring network access are deliberately disabled. These are real executables, **not 100% feature-complete public sandboxes**.

## Start — your own trusted workstation with Docker Engine/Desktop

```bash
cd experiments/real-terminals
docker compose config
docker compose up --build -d
docker compose ps
```

Open **http://127.0.0.1:7681** for the Linux shell and **http://127.0.0.1:7682** for the real Terraform CLI inside Bash.

Linux exercises:

```bash
pwd
ls -la
mkdir demo && cd demo
printf 'Hello DMLabs\n' > hello.txt
cat hello.txt
python3 -c 'print(2+2)'
```

Terraform exercises:

```bash
terraform version
terraform fmt -check
terraform init
terraform validate
terraform plan
terraform apply -auto-approve
terraform state list
terraform output
terraform destroy -auto-approve
```

Stop and delete all ephemeral data:

```bash
docker compose down --remove-orphans
```

## Requirements before integration with lab.dmlabs.stream

This PoC **does not replace the existing browser simulators** and is **not integrated into Astro**. To serve real terminals safely behind those cards, build a session gateway that verifies identity on each WebSocket connection (Cloudflare Access / Keycloak), creates one fresh sandbox for each authenticated session, enforces a time limit, concurrency quotas, and rate limits, separates workspaces, prevents session hijacking and cross-origin WebSocket connections, and cleans everything on expiration. Deploy execution sandboxes on **dedicated hosts or separate cluster** using stronger VM/microVM isolation such as Kata Containers or gVisor, not the shared K8s control planes. Use default-deny networking with audited outbound allowlists (if providers are supported), block access to LAN/cluster/cloud metadata and prohibit credentials by default. No Docker socket, hostPath, privilege escalation, host networking, or Kubernetes API permissions.

Do not connect these ttyd ports to the current public LAB without that security layer. This PoC has no public authentication, no multi-user session isolation, and its Docker build/runtime is not tested in DMLabs.
