#!/usr/bin/env bash
# The runner starts this script inside fresh network and private mount namespaces.
# Fail closed before touching resolver mounts or adding fixture addresses.
set -euo pipefail
[[ $(id -u) == 0 && $1 == /* && -x $1 ]]
for ns in net mnt; do
  [[ $(readlink "/proc/self/ns/$ns") != "$(readlink "/proc/1/ns/$ns")" ]]
done
[[ $(ip -o link show | wc -l) == 1 ]]
ip link show dev lo >/dev/null
[[ $(findmnt -n -o PROPAGATION /) == private ]]
mount -t tmpfs -o nosuid,nodev,noexec,size=8m tmpfs /tmp
cd /tmp
printf '127.0.0.1 localhost\n::1 localhost\n' >hosts
printf 'hosts: files dns\n' >nsswitch.conf
printf 'nameserver 127.0.0.1\nsearch fixture.invalid\noptions ndots:5\n' >resolv.conf
for name in hosts nsswitch.conf resolv.conf; do
  mount --bind "$PWD/$name" "/etc/$name"
done
ip link set lo up
ip addr add 100.64.0.42/32 dev lo
ip addr add 203.0.113.42/32 dev lo
ip -6 addr add fd7a:115c:a1e0::42/128 dev lo nodad
ip -6 addr add fe80::42/64 dev lo nodad
[[ $(ip -o link show | wc -l) == 1 ]]
# Neither a real DNS resolver nor a delivery service is reachable here.
env -i PATH=/usr/bin:/bin HOME=/tmp ARTEX_MANAGEMENT_NET_TEST=1 \
  setpriv --no-new-privs "$1" -test.run '^TestManagementNetworkIsolatedDelivery$' \
    -test.v -test.timeout=60s | tee result
grep -q '^--- PASS: TestManagementNetworkIsolatedDelivery ' result
grep -q -- '--- PASS: TestManagementNetworkIsolatedDelivery/ASCII_hostname_SMTP_relay ' result
grep -q -- '--- PASS: TestManagementNetworkIsolatedDelivery/zoned_SMTP_relay ' result
if grep -q -- '--- SKIP:' result; then exit 1; fi
