#!/bin/sh
# Pull the published worker image and recreate the container only when the image changed.
# Run from cron in the deployment folder; prints a line only on an update or an error.
set -eu
cd "$(dirname "$0")"
exec 9>.update.lock
flock -n 9 || exit 0

compose() { docker compose -f compose.deploy.yml "$@"; }
revision() {
	id=$(compose ps -q market-analyzer 2>/dev/null || true)
	[ -n "$id" ] && docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$id" || echo none
}

before=$(revision)
out=$(compose pull --quiet market-analyzer 2>&1) || { echo "$out"; exit 1; }
# Recreates only when the pulled image differs from the running one; SIGTERM lets a flush finish.
out=$(compose up -d market-analyzer 2>&1) || { echo "$out"; exit 1; }
after=$(revision)
if [ "$before" != "$after" ]; then
	echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) updated market-analyzer ${before} -> ${after}"
	docker image prune -f >/dev/null
fi
