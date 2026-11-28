---
title: Calico eBPF
description: Networking and observability concepts in the DMLabs environment.
---

DMLabs uses **Calico eBPF** as its Kubernetes dataplane. Network-flow observability is provided locally using **Goldmane** and **Whisker**.

## Core ideas

- Pod-to-Pod and Service traffic traverse the Kubernetes networking stack.
- Workload policies express allowed paths between components.
- Network flow records support troubleshooting and architecture learning.
- Flow dashboards should be read alongside application metrics and logs.

## Operational guidance

Before changing a CNI dataplane, document the active encapsulation, kube-proxy management, API endpoint routing, and rollback strategy.

For real-time administration, internal dashboards are intentionally kept separate from this public documentation site.
