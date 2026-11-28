---
title: Zero Trust Principles
description: Practical approaches to limiting trust boundaries across services.
---

DMLabs explores **least privilege**, workload isolation, and identity-aware application access.

## Principles

- Keep public sites read-only, without service-account permissions.
- Do not publish Kubernetes API, etcd, Argo CD or Keycloak administrative access here.
- Use separate policies and identity controls for privileged labs.
- Keep secrets in protected stores, never in public Git content.

## Exposure review

Before publishing a new hostname, verify its origin Service, authorization posture and whether its content is intentionally public.
