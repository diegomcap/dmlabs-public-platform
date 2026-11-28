# Argo CD Integration

After committing this repository, edit `application-template.yaml`: replace `REPLACE_GIT_REPO_URL` with the actual accessible repository (ending in `.git`).

Do **not** blindly `kubectl apply` this Application before validating repository access and before setting both image references under `k8s/public`.

```
kubectl -n argocd apply -f argocd/application.yaml
kubectl -n argocd get application dmlabs-public
```

If Argo CD already has an app-of-apps root, add a reference to this Application in the existing root instead of applying it manually.
