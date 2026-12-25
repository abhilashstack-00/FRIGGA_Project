#!/bin/bash
# Installs the Envault login guard on a Linux test server: sudo ./install.sh
# You can run it again, for example with a new key.
set -euo pipefail
cd "$(dirname "$0")"

stop() { echo "$1" >&2; exit 1; }

[[ $EUID == 0 ]] || stop 'Run this as root.'
for program in sshd curl pkill; do
  command -v "$program" > /dev/null || stop "Install $program first."
done
grep -qiE '^\s*Include\s+/etc/ssh/sshd_config\.d/' /etc/ssh/sshd_config ||
  stop 'This server does not read /etc/ssh/sshd_config.d, so the guard would do nothing.'

read -rp 'Address of Envault, such as https://envault.example.com: ' url
read -rsp 'Login key of this server, from the Servers page: ' key
echo

# Before anything changes: does Envault answer, and does it know this key?
curl --silent --fail --max-time 90 --output /dev/null --header @- "${url%/}/api/server-access" \
  <<< "Authorization: Bearer $key" || stop 'Envault did not answer, or it does not know this key.'

getent group envault > /dev/null || groupadd envault
id envault-guard > /dev/null 2>&1 ||
  useradd --system --no-create-home --shell /usr/sbin/nologin envault-guard

install -m 640 -g envault-guard /dev/null /etc/envault-guard.conf
printf 'ENVAULT_URL=%q\nENVAULT_SERVER_KEY=%q\n' "${url%/}" "$key" > /etc/envault-guard.conf
install -m 755 envault-guard /usr/local/bin/envault-guard

settings=/etc/ssh/sshd_config.d/envault-guard.conf
install -m 644 sshd.conf "$settings"
# With broken settings SSH would not start again, and nobody could log in.
sshd -t || { rm "$settings"; stop 'SSH refused the new settings, so they were taken out again.'; }

# cron and at start planned jobs without a login, so nobody would ask the guard. With this line
# they refuse the accounts under the guard. Everyone else's jobs run as before.
for service in cron crond atd; do
  file=/etc/pam.d/$service
  if [[ -f $file ]] && ! grep -q 'notingroup envault' "$file"; then
    sed -i '1i account required pam_succeed_if.so quiet user notingroup envault' "$file"
  fi
done

if [[ -d /run/systemd/system ]]; then
  install -m 644 envault-guard.service envault-guard.timer /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable --now envault-guard.timer
  # Debian and Ubuntu call it ssh, others sshd.
  systemctl reload ssh 2> /dev/null || systemctl reload sshd
else
  echo 'There is no systemd here. Restart SSH, and run "envault-guard close-sessions" every minute.'
fi

echo 'The guard is installed. Put each developer under it with: usermod -aG envault NAME'
