#!/bin/sh
set -eu
if [ "${LAB_MODE:-linux}" = "terraform" ] && [ ! -f /workspace/main.tf ]; then
  cp /opt/examples/main.tf /workspace/main.tf
fi
# Only one client per container. Compose binds the service to host loopback.
exec ttyd -W -O -m 1 -p 7681 -w /workspace /bin/bash --noprofile --norc
