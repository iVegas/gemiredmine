#!/usr/bin/env bash
# Builds the app and runs the end-to-end tests in a container (docs/tauri-migration/progress.md, "PR 3b").
#
#   scripts/e2e/run.sh build                         build the app in the Ubuntu 22.04 image (the release glibc floor)
#   scripts/e2e/run.sh test <distro> <compositor>    run the tests against that build: distro ubuntu-22.04, fedora or
#                                                    arch, compositor weston or mutter. On Arch the build is packaged
#                                                    and installed with pacman first
#   scripts/e2e/run.sh all <distro> <compositor>     both
#   scripts/e2e/run.sh package                       make the pacman package from that build, in the Arch image, install
#                                                    it and check that the app opens a window (dist/arch/<channel>/)
#
# Everything a run keeps (node_modules for Linux, the cargo registry, the build, the test output) is under .e2e/, so the
# host's own node_modules and src-tauri/target are not touched. The container runs as your user.
#
# Environment:
#   CHANNEL             the channel that build and package make (default unstable; the tests need unstable)
#   E2E_IMAGE_<DISTRO>  the image to use (default: the local tag gemiredmine-e2e-<distro>; CI passes the GHCR tag from
#                       scripts/release/image-tags.sh). Build one with: docker build -f docker/e2e/<distro>.Dockerfile ...
#   E2E_DOCKER_ARGS     more arguments for `docker run`, such as `--network host -e HTTPS_PROXY` behind a proxy
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"

usage() {
  sed -n 2,21p "$0" >&2
  exit 2
}

image_for() {
  local var="E2E_IMAGE_$(echo "$1" | tr 'a-z.-' 'A-Z__')"
  echo "${!var:-gemiredmine-e2e-$1}"
}

in_container() {
  local distro="$1"
  shift
  mkdir -p "$root/.e2e/node_modules" "$root/.e2e/home"
  # shellcheck disable=SC2086 # E2E_DOCKER_ARGS is a list of arguments.
  docker run --rm --init \
    --user "$(id -u):$(id -g)" \
    --shm-size 1g \
    -v "$root:/work" \
    -v "$root/.e2e/node_modules:/work/node_modules" \
    -e HOME=/work/.e2e/home \
    -e CARGO_HOME=/work/.e2e/cargo \
    -e CARGO_TARGET_DIR=/work/.e2e/target \
    -e npm_config_cache=/work/.e2e/npm \
    -e E2E_DISTRO="$distro" \
    -e CI -e CHANNEL -e GITHUB_RUN_NUMBER -e GITHUB_SHA -e BUILD_DATE \
    ${E2E_DOCKER_ARGS:-} \
    "$(image_for "$distro")" \
    /work/scripts/e2e/in-container.sh "$@"
}

case "${1:-}" in
  build)
    in_container ubuntu-22.04 build
    ;;
  package)
    in_container arch package
    ;;
  test | all)
    [ $# -eq 3 ] || usage
    case "$2" in ubuntu-22.04 | fedora | arch) ;; *) usage ;; esac
    case "$3" in weston | mutter) ;; *) usage ;; esac
    [ "$1" = all ] && in_container ubuntu-22.04 build
    in_container "$2" test "$3"
    ;;
  *)
    usage
    ;;
esac
