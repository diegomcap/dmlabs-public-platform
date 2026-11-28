#!/usr/bin/env bash
set -euo pipefail
printf '\n=== Nodes ===\n'
kubectl get nodes -o wide
printf '\n=== Argo CD ===\n'
kubectl -n argocd get applications.argoproj.io 2>/dev/null || true
printf '\n=== Existing names and services ===\n'
kubectl get namespace dmlabs-public --ignore-not-found
kubectl get svc -A | grep -Ei 'dmlabs-lab|dmlabs-docs' || true
printf '\n=== Cloudflare workload ===\n'
kubectl get pods -A -o wide | grep -Ei 'cloudflared|cloudflare-tunnel' || true
printf '\n=== CRDs ===\n'
kubectl get crd applications.argoproj.io --ignore-not-found
