#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${GCP_PROJECT_ID:-nightproof-prod-2026}"
ZONE="${GCP_ZONE:-us-central1-a}"
INSTANCE="${GCP_INSTANCE:-nightproof-worker-vm}"
MACHINE_TYPE="${GCP_MACHINE_TYPE:-e2-small}"

gcloud config set project "$PROJECT_ID" --quiet
gcloud compute instances create "$INSTANCE" \
  --project="$PROJECT_ID" \
  --zone="$ZONE" \
  --machine-type="$MACHINE_TYPE" \
  --image-family="ubuntu-2404-lts-amd64" \
  --image-project="ubuntu-os-cloud" \
  --boot-disk-size="30GB" \
  --boot-disk-type="pd-standard" \
  --tags="http-server,https-server" \
  --metadata=startup-script='#!/usr/bin/env bash
set -euo pipefail
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi
apt-get update && apt-get install -y docker.io docker-compose-v2 bubblewrap git curl ca-certificates
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
mkdir -p /var/lib/nightproof/runs /etc/nightproof
if [ ! -d /var/lib/nightproof/repo ]; then
  git clone https://github.com/devprashant19/NightProof.git /var/lib/nightproof/repo
fi
'

echo "Provisioned $INSTANCE ($MACHINE_TYPE, 30GB pd-standard) in $PROJECT_ID ($ZONE)."
