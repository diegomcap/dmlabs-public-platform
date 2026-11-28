#!/usr/bin/env python3
# Requires PyYAML. Validates basic YAML syntax without touching the Kubernetes API.
from pathlib import Path
import yaml
root = Path(__file__).resolve().parents[1]
for path in [*sorted((root/'k8s').rglob('*.yaml')), *sorted((root/'argocd').rglob('*.yaml'))]:
    docs=list(yaml.safe_load_all(path.read_text()))
    assert all(x is None or isinstance(x, dict) for x in docs), path
    print(f'OK {path.relative_to(root)}: {len(docs)} YAML document(s)')
