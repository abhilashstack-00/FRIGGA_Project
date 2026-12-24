#!/bin/bash
# Installs the EnvBook login guard on a Linux test server: sudo ./install.sh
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

read -rp 'Address of EnvBook, such as https://envbook.example.com: ' url
read -rsp 'Login key of this server, from the Servers page: ' key
echo

# Before anything changes: does EnvBook answer, and does it know this key?
curl --silent --fail --max-time 90 --output /dev/null --header @- "${url%/}/api/server-access" \
  <<< "Authorization: Bearer $key" || stop 'EnvBook did not answer, or it does not know this key.'

getent group envbook > /dev/null || groupadd envbook
id envbook-guard > /dev/null 2>&1 ||
  useradd --system --no-create-home --shell /usr/sbin/nologin envbook-guard

install -m 640 -g envbook-guard /dev/null /etc/envbook-guard.conf
printf 'ENVBOOK_URL=%q\nENVBOOK_SERVER_KEY=%q\n' "${url%/}" "$key" > /etc/envbook-guard.conf
install -m 755 envbook-guard /usr/local/bin/envbook-guard

settings=/etc/ssh/sshd_config.d/envbook-guard.conf
install -m 644 sshd.conf "$settings"
# With broken settings SSH would not start again, and nobody could log in.
sshd -t || { rm "$settings"; stop 'SSH refused the new settings, so they were taken out again.'; }

if [[ -d /run/systemd/system ]]; then
  install -m 644 envbook-guard.service envbook-guard.timer /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable --now envbook-guard.timer
  # Debian and Ubuntu call it ssh, others sshd.
  systemctl reload ssh 2> /dev/null || systemctl reload sshd
else
  echo 'There is no systemd here. Restart SSH, and run "envbook-guard close-sessions" every minute.'
fi

echo 'The guard is installed. Put each developer under it with: usermod -aG envbook NAME'
