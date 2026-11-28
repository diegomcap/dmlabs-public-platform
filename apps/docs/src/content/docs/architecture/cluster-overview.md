---
title: Cluster Overview
description: A public overview of the DMLabs Kubernetes architecture.
---

DMLabs is an experimental **three-control-plane Kubernetes** environment used to evaluate platform engineering ideas with real workloads.

## Design principles

- Keep infrastructure changes declarative wherever practical.
- Prefer clear boundaries between public demo sites and internal applications.
- Use a dedicated CNI dataplane and explicit network policies.
- Protect administrative interfaces with separate authentication and authorization.
- Review availability and rollback plans before high-impact changes.

## Platform layers

| Layer | Technology | Purpose |
| --- | --- | --- |
| Orchestration | Kubernetes | Workload orchestration |
| Control-plane availability | kube-vip | Virtual API endpoint |
| Networking | Calico eBPF | Network dataplane |
| Delivery | Argo CD | GitOps reconciliation |
| Publishing | Cloudflare Tunnel | HTTP ingress without public inbound ports |
| Documentation | Astro / Starlight | Public engineering content |

> This is a conceptual reference. Internal addresses, credentials and production-level design details are not published here.
