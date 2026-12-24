#!/usr/bin/env bash
set -euo pipefail
: "${AZURE_GROUP:?Set AZURE_GROUP}" "${AZURE_REGISTRY:?Set AZURE_REGISTRY (globally unique)}" "${AKS_NAME:?Set AKS_NAME}"
region=${AZURE_REGION:-eastus}
az group create -n "$AZURE_GROUP" -l "$region" -o none
az acr create -g "$AZURE_GROUP" -n "$AZURE_REGISTRY" --sku Basic -o none
az aks create -g "$AZURE_GROUP" -n "$AKS_NAME" --node-count 2 --generate-ssh-keys --attach-acr "$AZURE_REGISTRY" -o none
az aks get-credentials -g "$AZURE_GROUP" -n "$AKS_NAME"
kubectl create namespace "${NAMESPACE:-smartshuttle}" --dry-run=client -o yaml | kubectl apply -f -
