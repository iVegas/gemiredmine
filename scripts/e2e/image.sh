#!/usr/bin/env bash
# Makes an end-to-end test image available and prints the variable that points scripts/e2e/run.sh at it, for `eval`:
#
#   eval "$(scripts/e2e/image.sh ubuntu-22.04)"
#
# The image is the published one (scripts/release/image-tags.sh e2e) when it can be pulled. When it is not published yet,
# as in a pull request that changes its Dockerfile, it is built here under the same tag; build-images.yml publishes it
# once the change is on main. Progress goes to stderr.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
distro="${1:?usage: image.sh ubuntu-22.04|fedora|arch}"
var="E2E_IMAGE_$(echo "$distro" | tr 'a-z.-' 'A-Z__')"
image="$("$root/scripts/release/image-tags.sh" e2e | sed -n "s/^$var=//p")"
[ -n "$image" ] || { echo "No e2e image for $distro" >&2; exit 2; }

if docker image inspect "$image" > /dev/null 2>&1 || docker pull -q "$image" >&2; then
  echo "Using $image" >&2
else
  echo "Not published yet, so building $image" >&2
  docker build -t "$image" -f "$root/docker/e2e/$distro.Dockerfile" "$root" >&2
fi
echo "export $var=$image"
