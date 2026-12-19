#!/bin/sh
set -eu

markets=$(curl -fsS --max-time 15 https://dashboard.k8s.prd.nos.ci/api/markets)
printf '%s\n' "$markets" | jq -er -s '
  if length == 1 and (.[0] | type == "array" and (.[0].address and .[0].name))
  then "Nosana API connected. Market count \(.[0] | length). First market \(.[0][0].name)."
  else error("Expected a Nosana GPU market list")
  end'
