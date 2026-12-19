#!/bin/sh
set -eu
cd "$(dirname "$0")"
export DAYTONA_API_KEY
DAYTONA_API_KEY=$(sed -n "s/^DAYTONA_API_KEY=//p" .env | tr -d "\r\"'")
: "${DAYTONA_API_KEY:?Missing Daytona API key}"
daytona sandbox list --limit 1 --output json >/dev/null
echo 'Daytona API connected. Sandbox listing succeeded.'
