#!/usr/bin/env bash
set -euo pipefail
: "${API_IMAGE:?Set API_IMAGE}" "${WEB_IMAGE:?Set WEB_IMAGE}"
namespace=${NAMESPACE:-smartshuttle}
k=(kubectl -n "$namespace")
manifest=$(mktemp)
trap 'rm -f "$manifest"' EXIT
for image in "$API_IMAGE" "$WEB_IMAGE"; do
  [[ "$image" =~ ^[a-zA-Z0-9./:_@-]+$ ]] || { echo 'Invalid image reference'; exit 2; }
done
sed -e "s|API_IMAGE_PLACEHOLDER|$API_IMAGE|g" -e "s|WEB_IMAGE_PLACEHOLDER|$WEB_IMAGE|g" ops/k8s/app.yaml > "$manifest"
old_api=$("${k[@]}" get deployment api --ignore-not-found -o 'jsonpath={.spec.template.spec.containers[0].image}')
old_web=$("${k[@]}" get deployment web --ignore-not-found -o 'jsonpath={.spec.template.spec.containers[0].image}')
if "${k[@]}" apply -f "$manifest" &&
  "${k[@]}" rollout status deployment/api --timeout=240s &&
  "${k[@]}" rollout status deployment/web --timeout=240s; then
  exit 0
fi
echo 'Deployment failed. Restoring previous images where available.' >&2
if [[ -n "$old_api" && "$old_api" != "$API_IMAGE" ]]; then
  "${k[@]}" set image deployment/api "api=$old_api" || echo "API image restore failed" >&2
fi
if [[ -n "$old_web" && "$old_web" != "$WEB_IMAGE" ]]; then
  "${k[@]}" set image deployment/web "web=$old_web" || echo "Web image restore failed" >&2
fi
if [[ -n "$old_api" ]]; then
  "${k[@]}" rollout status deployment/api --timeout=240s || echo "API recovery needs attention" >&2
fi
if [[ -n "$old_web" ]]; then
  "${k[@]}" rollout status deployment/web --timeout=240s || echo "Web recovery needs attention" >&2
fi
exit 1
