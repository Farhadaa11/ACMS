#!/bin/sh
set -eu
mkdir -p /var/lib/clamav /run/clamav
chown -R clamav:clamav /var/lib/clamav /run/clamav
# Fail closed: do not start the application antivirus endpoint without signatures.
su -s /bin/sh clamav -c 'freshclam --quiet'
# Keep signatures updated in the background; clamd remains PID 1.
su -s /bin/sh clamav -c 'freshclam --daemon --checks=24' || true
exec /usr/sbin/clamd --foreground=true --config-file=/etc/clamav/clamd.conf
