#!/usr/bin/env bash
# On a NEW, dedicated worker VM only. Creates ONE disposable container.
# Usage: bash worker/check-runtime.sh registry.example/sandbox@sha256:<64 hex chars>
set -Eeuo pipefail
fail(){ printf 'BLOCKED: %s\n' "$*" >&2; exit 2; }
IMAGE="${1:-}"
[[ "$IMAGE" =~ ^[A-Za-z0-9._:/-]+@sha256:[a-fA-F0-9]{64}$ ]] || fail "Pass an image pinned by immutable sha256 digest."
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$DIR/audit-worker.sh"
echo "===== Docker runtime availability ====="
docker info --format '{{json .Runtimes}}' | grep -q '"runsc"' || fail "runsc absent"
echo "===== Verify local image digest (no implicit registry pull) ====="
docker image inspect "$IMAGE" >/dev/null || fail "Digest image not present locally; review and pull it explicitly first."
echo "===== Run isolated process (no host mounts, no network, 128Mi tmpfs) ====="
docker run --rm \
  --runtime=runsc \
  --network=none \
  --pull=never \
  --user=10001:10001 \
  --read-only \
  --cap-drop=ALL \
  --security-opt=no-new-privileges \
  --memory=384m \
  --memory-swap=384m \
  --cpus=0.5 \
  --pids-limit=96 \
  --tmpfs /tmp:rw,nosuid,nodev,size=32m \
  --tmpfs /workspace:rw,nosuid,nodev,size=128m,uid=10001,gid=10001,mode=0700 \
  --workdir=/workspace \
  --entrypoint=/bin/bash \
  "$IMAGE" -euc '
    test "$(id -u)" = "10001"
    test -w /workspace
    echo isolated-ok > /workspace/smoke.txt
    test "$(cat /workspace/smoke.txt)" = "isolated-ok"
    if touch /etc/dmlabs-must-not-write 2>/dev/null; then echo "Readonly filesystem failure"; exit 5; fi
    if [ -r /var/run/docker.sock ]; then echo "Docker socket unexpectedly mounted"; exit 6; fi
    if [ -r /var/run/secrets/kubernetes.io/serviceaccount/token ]; then echo "Kubernetes credentials unexpectedly mounted"; exit 7; fi
    terraform version >/dev/null
    echo "PASS: runsc, non-root, read-only root, private tmpfs, Terraform executable"
  '
echo "===== IMPORTANT ====="
echo "This test does NOT prove LAN egress denial, VM isolation, disaster recovery or public readiness."
