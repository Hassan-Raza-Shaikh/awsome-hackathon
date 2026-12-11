#!/usr/bin/env bash
# Option B from docs/07: one EC2 t3.small (Ubuntu 24.04) with an instance role for Bedrock + S3.
# Run on the instance after cloning the repo and creating .env (no AWS keys needed with a role).
set -euo pipefail
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 caddy
sudo usermod -aG docker "$USER"
sudo docker compose up -d --build
echo "App on :8000. Edit deploy/Caddyfile with your domain, then:"
echo "  sudo cp deploy/Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy"
