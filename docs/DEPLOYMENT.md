# Azure deployment and Jenkins

Run these commands from the repository root in a Bash shell with Azure CLI, Docker with Compose v2, kubectl and Git. Use an Azure subscription with permission to create AKS, ACR, and a VM or an existing class VM. The Azure script provisions billable resources. Set unique names and use the region and quotas assigned to your team.

## 1. AKS and ACR

```bash
az login
az account set --subscription YOUR_SUBSCRIPTION_ID
export AZURE_GROUP=smartshuttle-rg AZURE_REGION=eastus
export AZURE_REGISTRY=YOUR_GLOBALLY_UNIQUE_ACR_NAME AKS_NAME=smartshuttle-aks
export NAMESPACE=smartshuttle
bash ops/azure.sh
REGISTRY="$(az acr show -g "$AZURE_GROUP" -n "$AZURE_REGISTRY" --query loginServer -o tsv)"
kubectl -n "$NAMESPACE" apply -f ops/k8s/jenkins-rbac.yaml
```

The cluster kubelet pulls images through the ACR attachment. Jenkins pushes using a repository-scoped ACR token. Create the token from a private shell and save its generated password directly to the Jenkins credential store.

```bash
az acr scope-map create -r "$AZURE_REGISTRY" -n shuttle-ci \
  --repository smartshuttle-api content/read content/write \
  --repository smartshuttle-web content/read content/write
az acr token create -r "$AZURE_REGISTRY" -n shuttle-ci --scope-map shuttle-ci
```

Use the token name `shuttle-ci` as the registry username. See [Microsoft's AKS–ACR integration guide](https://learn.microsoft.com/en-us/azure/aks/cluster-container-registry-integration).

## 2. MongoDB and Kubernetes secrets

Create a MongoDB Atlas replica set on Azure and a database user with **readWrite on smartshuttle**. Allow networking from the AKS outbound public IP addresses or use an approved private endpoint. The default AKS load-balancer outbound public addresses can be located with these commands.

```bash
az aks show -g "$AZURE_GROUP" -n "$AKS_NAME" \
  --query 'networkProfile.loadBalancerProfile.effectiveOutboundIPs[].id' -o tsv |
while IFS= read -r resource_id; do az network public-ip show --ids "$resource_id" --query ipAddress -o tsv; done
```

Use those IP addresses in Atlas rather than a global allowlist. Copy the Atlas SRV connection string for that scoped database user. Store both MongoDB and Grafana credentials as Secrets using stdin or a team-approved secret manager. The helper below keeps credentials out of arguments and shell history.

```bash
read -rsp 'MongoDB connection string: ' SHUTTLE_MONGO; printf '\n'
printf '%s' "$SHUTTLE_MONGO" | kubectl -n "$NAMESPACE" create secret generic shuttle-secrets \
  --from-file=MONGO_URI=/dev/stdin --dry-run=client -o yaml | kubectl -n "$NAMESPACE" apply -f -
unset SHUTTLE_MONGO
read -rsp 'Grafana administrator password: ' SHUTTLE_GRAFANA; printf '\n'
printf '%s' "$SHUTTLE_GRAFANA" | kubectl -n "$NAMESPACE" create secret generic grafana-secrets \
  --from-file=password=/dev/stdin --dry-run=client -o yaml | kubectl -n "$NAMESPACE" apply -f -
unset SHUTTLE_GRAFANA
```

## 3. Jenkins on an Azure Ubuntu VM

On an existing class Ubuntu 24.04 VM or a new Azure VM with an SSH key, install Docker, Compose v2, Git, Java 21 and a kubectl release compatible with AKS. Azure VM example:

```bash
az vm create -g "$AZURE_GROUP" -n shuttle-jenkins-vm --image Ubuntu2404 \
  --size Standard_B2s --admin-username cloudadmin --ssh-key-values ~/.ssh/id_ed25519.pub
```

Restrict inbound SSH to your group’s IPs via the VM network security group. On the VM:

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 git openjdk-21-jre-headless curl
KUBE_VERSION="$(curl -fsSL https://dl.k8s.io/release/stable.txt)"
curl -fsSLo kubectl "https://dl.k8s.io/release/$KUBE_VERSION/bin/linux/amd64/kubectl"
curl -fsSLo kubectl.sha256 "https://dl.k8s.io/release/$KUBE_VERSION/bin/linux/amd64/kubectl.sha256"
printf '%s  kubectl\n' "$(cat kubectl.sha256)" | sha256sum --check
sudo install -m 0755 kubectl /usr/local/bin/kubectl
sudo useradd --create-home --shell /bin/bash shuttleci
sudo usermod -aG docker shuttleci
sudo docker volume create shuttle-jenkins-home
sudo docker run -d --name shuttle-jenkins --restart unless-stopped \
  -p 127.0.0.1:8088:8080 -v shuttle-jenkins-home:/var/jenkins_home jenkins/jenkins:lts-jdk21
sudo docker exec shuttle-jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

A Docker-capable account effectively controls the VM. Use a dedicated course VM and only trusted group repositories. The Jenkins controller does not mount the Docker socket. From your workstation, connect using `ssh -L 8088:127.0.0.1:8088 cloudadmin@VM_PUBLIC_IP`. Open localhost:8088, complete setup and install Pipeline, Git, Credentials Binding and GitHub Branch Source. Set the built-in node to zero executors. Add an inbound permanent agent named `shuttle-agent` with label `shuttle-docker`, one executor and its own working directory under /home/shuttleci. Use the UI's WebSocket launch command on the VM as `shuttleci`. Use http://127.0.0.1:8088 for its Jenkins URL. Supply the inbound agent secret with a permission-600 file and Jenkins Remoting's `-secret @PATH` syntax. Start this agent before the demo.

Use a dedicated Kubernetes context with the bootstrap namespace role. Generate a short-lived token and a self-contained kubeconfig from a private workstation. Verify the requested token duration fits your demo window and refresh it as required.

```bash
umask 077
shuttle_ci_dir="$(mktemp -d)"
export SHUTTLE_CI_CONFIG="$shuttle_ci_dir/shuttle-jenkins.kubeconfig"
kubectl config view --raw --flatten --minify -o json | python3 -c '
import json, os, subprocess, sys
cfg = json.load(sys.stdin)
namespace = os.environ["NAMESPACE"]
token = subprocess.check_output(["kubectl", "-n", namespace, "create", "token", "shuttle-jenkins", "--duration=8h"], text=True).strip()
cfg["clusters"][0]["name"] = "shuttle-aks"
cfg["users"] = [{"name":"shuttle-jenkins","user":{"token":token}}]
cfg["contexts"] = [{"name":"shuttle-jenkins","context":{"cluster":"shuttle-aks","user":"shuttle-jenkins","namespace":namespace}}]
cfg["current-context"] = "shuttle-jenkins"
with open(os.environ["SHUTTLE_CI_CONFIG"], "w") as out: json.dump(cfg, out)
'
KUBECONFIG="$SHUTTLE_CI_CONFIG" kubectl -n "$NAMESPACE" auth can-i patch deployments
```

In Jenkins, create credentials `shuttle-acr` (Username with password) and `shuttle-kubeconfig` (Secret file). Remove the temporary kubeconfig after uploading it. Protect these credentials in the course Jenkins folder. For shared or untrusted repos, run PR builds on a separate isolated agent without cloud credentials.

Create a **Multibranch Pipeline** connected to your shared GitHub repo and discover branches and PRs. Use the repository root Jenkinsfile. Enable periodic folder scanning to discover new branches and PRs. Each discovered branch runs `pollSCM('H/5 * * * *')`. First scan the repository and supply the ACR hostname as the main branch job’s `REGISTRY` parameter. To make Poll SCM builds inherit that value, set the public registry hostname as the Jenkinsfile parameter default in a reviewed infrastructure commit. Commit no credentials. Successful main builds push Git-SHA images and deploy both services. Feature branch and PR builds stop after testing.

## 4. Public address, HTTPS and demo data

```bash
kubectl -n "$NAMESPACE" get deployment,pods,svc -o wide
kubectl -n "$NAMESPACE" get svc web -w
```

The Azure load balancer provisions a public address. Point your demo hostname at the external IP. For live sign-ins, obtain a certificate for the hostname using your approved issuer or DNS challenge, then mount it through the optional TLS Secret.

```bash
kubectl -n "$NAMESPACE" create secret tls shuttle-web-tls \
  --cert=/path/to/fullchain.pem --key=/path/to/privkey.pem \
  --dry-run=client -o yaml | kubectl -n "$NAMESPACE" apply -f -
kubectl -n "$NAMESPACE" rollout restart deployment/web
kubectl -n "$NAMESPACE" rollout status deployment/web
curl -fsS https://YOUR_DEMO_HOST/api/health
```

When the certificate is mounted, Nginx listens on 8443 (load balancer port 443) and redirects port 80 to HTTPS except for its readiness probe. Use HTTP during initial provisioning for a health check only. Seed synthetic demo data interactively after deployment. Use distinct passwords for each role on the public instance and share them privately with reviewers.

```bash
kubectl -n "$NAMESPACE" exec -it deployment/api -- bash -c \
  'read -rsp "Student demo password: " DEMO_PASSWORD; printf "\n"
   read -rsp "Driver demo password: " DEMO_DRIVER_PASSWORD; printf "\n"
   read -rsp "Admin demo password: " DEMO_ADMIN_PASSWORD; printf "\n"
   export DEMO_PASSWORD DEMO_DRIVER_PASSWORD DEMO_ADMIN_PASSWORD
   npm run seed'
```

Use direct deployment only for initial troubleshooting. To reproduce deployment after building and pushing approved images, export `API_IMAGE` and `WEB_IMAGE` with their complete ACR image references and run `bash ops/deploy.sh`.

## 5. Monitoring and Kubernetes drills

```bash
bash ops/monitoring/install.sh
kubectl -n "$NAMESPACE" port-forward svc/grafana 3001:3000
# Optional second terminal
kubectl -n "$NAMESPACE" port-forward svc/prometheus 9090:9090
```

Open Grafana on localhost:3001 and Prometheus targets on localhost:9090/targets. Prometheus uses the headless service to scrape each ready API pod. The in-cluster monitoring instances are internal and use disposable history storage for the demo.

For self-healing, use two terminals. Watch the old pod disappear and a replacement become Ready.

```bash
kubectl -n "$NAMESPACE" get pods -l app=shuttle-api -w
# In a second terminal, in your course namespace
POD="$(kubectl -n "$NAMESPACE" get pod -l app=shuttle-api -o jsonpath='{.items[0].metadata.name}')"
kubectl -n "$NAMESPACE" delete pod "$POD"
```

For a rolling update, merge a reviewed change and watch Jenkins and Kubernetes. A failed pipeline rollout restores previous image references when available. For a controlled manual rollback, use deployment history and known revision numbers in the course namespace.

```bash
kubectl -n "$NAMESPACE" rollout status deployment/web
kubectl -n "$NAMESPACE" rollout history deployment/web
kubectl -n "$NAMESPACE" rollout undo deployment/web --to-revision=PREVIOUS_REVISION
kubectl -n "$NAMESPACE" rollout status deployment/web
```

Reapply the desired reviewed revision afterwards by running Jenkins on that commit. Kubernetes stores application revisions separately for each Deployment. See [Kubernetes rolling updates and rollback](https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/).
