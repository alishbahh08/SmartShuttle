#!/bin/sh
set -eu
dns=$(awk '/^nameserver / { print $2; exit }' /etc/resolv.conf)
test -n "$dns"
tls=''
if [ -r /etc/shuttle-tls/tls.crt ] && [ -r /etc/shuttle-tls/tls.key ]; then
  tls='listen 8443 ssl; ssl_certificate /etc/shuttle-tls/tls.crt; ssl_certificate_key /etc/shuttle-tls/tls.key; ssl_protocols TLSv1.2 TLSv1.3; if ($shuttle_redirect) { return 308 https://$host$request_uri; }'
fi
sed -e "s|__DNS_RESOLVER__|$dns|" -e "s|__API_HOST__|${API_HOST:-api}|" -e "s|__TLS__|$tls|" /tmp/site.conf > /tmp/smartshuttle.conf
