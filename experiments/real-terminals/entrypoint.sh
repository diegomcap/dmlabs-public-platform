#!/bin/sh
set -eu
if [ "${LAB_MODE:-linux}" = "terraform" ] && [ ! -f /workspace/main.tf ]; then
  cp /opt/examples/main.tf /workspace/main.tf
fi
if [ "${LAB_MODE:-linux}" = "terraform" ]; then
  BASE=/term/terraform
else
  BASE=/term/linux
fi
# This web server is private to the Compose network. All browser traffic must cross gateway.
exec ttyd -W -O -m 1 -b "$BASE" -p 7681 -w /workspace /bin/bash --noprofile --norc
