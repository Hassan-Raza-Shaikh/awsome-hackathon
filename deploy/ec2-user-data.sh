#!/bin/bash
# EC2 user data used for the live demo: launch Ubuntu 24.04 on a free-tier-eligible instance
# (m7i-flex.large) with an instance role that allows bedrock:InvokeModel and s3 Put/Get on the
# voice bucket, open ports 80/443, and set IMDS hop limit 2 so the container can use the role.
# It installs Docker + Caddy, serves https://<ip-with-dashes>.sslip.io, and runs docker compose.
# No keys or secrets: AWS access comes from the instance role.
set -x
exec > /var/log/udhaar-setup.log 2>&1
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2 caddy git
TOKEN=$(curl -s -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 300")
IP=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4)
HOST="$(echo $IP | tr . -).sslip.io"
cat > /etc/caddy/Caddyfile <<CADDY
$HOST {
  # RSA key + X1 chain: some networks/clients don't trust Let's Encrypt's newer ECDSA (YE) chain yet
  tls {
    key_type rsa2048
    issuer acme {
      preferred_chains {
        root_common_name "ISRG Root X1"
      }
    }
  }
  reverse_proxy localhost:8000
}
:80 {
  redir https://$HOST{uri}
}
CADDY
systemctl restart caddy
cd /opt && git clone https://github.com/Hassan-Raza-Shaikh/awsome-hackathon.git app && cd app
cat > .env <<ENV
DEMO_SHOP_ID=00000000-0000-4000-8000-000000000001
DEMO_OWNER_ID=00000000-0000-4000-8000-000000000002
APP_TIMEZONE=Asia/Karachi
MAX_TXN_AMOUNT=500000
CORS_ORIGINS=https://$HOST
PUBLIC_BASE_URL=https://$HOST
AWS_REGION=us-east-1
AWS_DEFAULT_REGION=us-east-1
BEDROCK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
S3_BUCKET=udhaaros-demo-voice-983160804596
WHISPER_MODEL=small
AUTO_POST=true
ENV
docker compose up -d --build
echo SETUP_DONE
