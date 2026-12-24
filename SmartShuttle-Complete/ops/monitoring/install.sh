#!/usr/bin/env bash
set -euo pipefail
k=(kubectl -n "${NAMESPACE:-smartshuttle}")
p=ops/monitoring
"${k[@]}" create configmap shuttle-prometheus --from-file=prometheus.yml="$p/prometheus-aks.yml" --dry-run=client -o yaml | "${k[@]}" apply -f -
"${k[@]}" create configmap shuttle-grafana --from-file="$p/datasource.yml" --from-file="$p/provider.yml" --from-file="$p/dashboard.json" --dry-run=client -o yaml | "${k[@]}" apply -f -
"${k[@]}" apply -f ops/k8s/monitoring.yaml
"${k[@]}" rollout restart deployment/prometheus deployment/grafana
"${k[@]}" rollout status deployment/prometheus --timeout=180s
"${k[@]}" rollout status deployment/grafana --timeout=180s
