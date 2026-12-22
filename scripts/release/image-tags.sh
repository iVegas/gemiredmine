#!/usr/bin/env bash
# Prints the published image names a build starts from. The tag is the hash of what the image is built from, so an
# image is reused exactly while its inputs are unchanged. Usage: image-tags.sh android|flatpak|e2e
set -eu
root="$(cd "$(dirname "$0")/../.." && pwd)"
registry="ghcr.io/ivegas"

case "${1:-}" in
  android)
    env_tag="$(sha256sum "$root/docker/android/env.Dockerfile" | cut -c1-12)"
    deps_tag="$(cat "$root/docker/android/deps.Dockerfile" "$root/package-lock.json" "$root/src-tauri/Cargo.lock" \
      | sha256sum | cut -c1-12)"
    echo "ENV=$registry/gemiredmine-android-env:$env_tag"
    echo "DEPS=$registry/gemiredmine-android-deps:${deps_tag}-${env_tag}"
    ;;
  flatpak)
    env_tag="$(sha256sum "$root/docker/flatpak/env.Dockerfile" | cut -c1-12)"
    echo "ENV=$registry/gemiredmine-flatpak-env:$env_tag"
    ;;
  e2e)
    # The end-to-end test environments (scripts/e2e/run.sh). Each is built from its Dockerfile alone.
    for distro in ubuntu-22.04 fedora arch; do
      tag="$(sha256sum "$root/docker/e2e/$distro.Dockerfile" | cut -c1-12)"
      echo "E2E_IMAGE_$(echo "$distro" | tr 'a-z.-' 'A-Z__')=$registry/gemiredmine-e2e-$distro:$tag"
    done
    ;;
  *)
    echo "Usage: image-tags.sh android|flatpak|e2e" >&2
    exit 2
    ;;
esac
