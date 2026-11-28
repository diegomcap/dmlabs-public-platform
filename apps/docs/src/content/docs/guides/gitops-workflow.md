---
title: GitOps Workflow
description: The lifecycle for making auditable Kubernetes changes.
---

## Workflow

1. Make the source or manifest change in Git.
2. Validate site builds and Kubernetes manifests in CI.
3. Publish immutable container images with commit-specific tags.
4. Update the image reference in the environment manifests.
5. Let Argo CD reconcile the desired state.
6. Verify readiness and external routing after sync.

## Rollback

Rollback means restoring a previously reviewed Git commit or immutable image tag and allowing Argo CD to reconcile. Avoid ad-hoc changes to an Argo-managed Deployment because GitOps may revert them.

For the public sites, the deployment manifests live under `k8s/public` in the source package.
