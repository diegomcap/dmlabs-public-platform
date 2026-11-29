#!/usr/bin/env bash
# Non-destructive preflight. Only run on the NEW dedicated, isolated Ubuntu worker VM.
set -Eeuo pipefail
fail(){ echo "BLOCKED: $*" >&2; exit 2; }
say(){ printf '\n===== %s =====\n' "$*"; }

[[ "$(uname -s)" == "Linux" ]] || fail "Requires a Linux VM"
[[ -r /etc/os-release ]] || fail "Cannot identify operating system"
. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || fail "Use dedicated Ubuntu Server 24.04 LTS VM"
[[ "${VERSION_ID:-}" == "24.04" ]] || fail "Tested worker profile requires Ubuntu 24.04"
[[ "$(dpkg --print-architecture)" == "amd64" || "$(dpkg --print-architecture)" == "arm64" ]] || fail "Requires amd64/arm64"
case "$(hostname -s)" in
  dmlabs-cp*|masterk8s*|MasterK8s*) fail "Refusing to run on a Kubernetes control-plane" ;;
esac
[[ ! -e /etc/kubernetes/kubelet.conf && ! -d /etc/kubernetes/manifests ]] || fail "This machine has Kubernetes node artifacts"
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet kubelet; then
  fail "Active kubelet detected; do not run on Kubernetes nodes"
fi
[[ ! -e /var/lib/kubelet/config.yaml ]] || fail "Kubelet config exists"
say "Host"
hostnamectl --static || hostname
uname -r
printf 'Virtualization: '; systemd-detect-virt 2>/dev/null || true
say "Resources"
if command -v free >/dev/null; then free -h; fi
if command -v df >/dev/null; then df -h /; fi
say "Network routes (MANUAL REVIEW REQUIRED)"
ip -4 address show scope global || true
ip -4 route show || true
command -v docker >/dev/null || fail "Docker Engine not installed. Install it from Docker official documentation, then retry."
docker info >/dev/null || fail "Docker Engine unavailable. Test with your own dedicated worker user; no access to production Docker sockets."
docker compose version || fail "Docker Compose plugin unavailable"
say "Docker runtimes"
docker info --format '{{json .Runtimes}}'
docker info --format '{{json .Runtimes}}' | grep -q '"runsc"' || fail "gVisor runsc not registered; install on THIS DEDICATED VM using the official gvisor.dev guide"
say "Docker unsafe settings (MANUAL REVIEW REQUIRED)"
docker info --format 'Security options: {{json .SecurityOptions}}'
echo "PASS: OS, non-K8s worker checks, Docker and runsc detected."
echo "NOT APPROVED for Internet: verify VM hypervisor network segmentation and host-level egress filtering separately."
