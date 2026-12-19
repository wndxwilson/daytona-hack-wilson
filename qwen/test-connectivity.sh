#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ -f .env ]; then
  . ./.env
fi
: "${DASHSCOPE_API_KEY:?Set DASHSCOPE_API_KEY in qwen/.env or your environment}"
: "${DASHSCOPE_WORKSPACE_ID:?Set DASHSCOPE_WORKSPACE_ID for Singapore}"
case "$DASHSCOPE_WORKSPACE_ID" in
  *[!a-zA-Z0-9-]*) echo "Invalid workspace ID" >&2; exit 1 ;;
esac

response=$(printf 'Authorization: Bearer %s\n' "$DASHSCOPE_API_KEY" |
  curl -sS --max-time 30 -H @- -H 'Content-Type: application/json' \
    "https://${DASHSCOPE_WORKSPACE_ID}.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions" \
    -d '{"model":"qwen-plus","messages":[{"role":"user","content":"Reply only with OK"}],"max_tokens":32,"enable_thinking":false}')
printf '%s\n' "$response" | jq -er '
  if .error then error(.error.message // "Qwen API error")
  elif (.choices[0].message.content // "" | test("\\S")) then
    "Qwen API connected. Reply: \(.choices[0].message.content)"
  else error(.message // "Missing Qwen reply") end'
