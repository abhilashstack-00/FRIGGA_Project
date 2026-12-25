#!/bin/bash
# Installs the guard, then does by hand what systemd does on a real server.
set -e
printf '%s\n%s\n' "$ENVAULT_URL" "$ENVAULT_SERVER_KEY" | bash /guard/install.sh
/usr/sbin/sshd
cron
echo 'The practice server is ready.'
while sleep 60; do envault-guard close-sessions || true; done
