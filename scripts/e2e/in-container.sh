#!/usr/bin/env bash
# Runs inside an e2e container (scripts/e2e/run.sh starts it, with the repository at /work).
#   in-container.sh build                 builds the unstable channel of the app into $CARGO_TARGET_DIR
#   in-container.sh test weston|mutter    starts a D-Bus session with an unlocked GNOME Keyring and a headless Wayland
#                                         compositor, then runs WebdriverIO (e2e/wdio.conf.ts) against the build
set -euo pipefail
cd /work

# node_modules here is for Linux and belongs to the container (run.sh mounts .e2e/node_modules over it). Install it
# again only when the lock file changed.
install_dependencies() {
  local stamp=node_modules/.e2e-lock-hash
  local hash
  hash="$(sha256sum package-lock.json | cut -c1-64)"
  if [ "$(cat "$stamp" 2>/dev/null)" != "$hash" ]; then
    find node_modules -mindepth 1 -maxdepth 1 -exec rm -rf {} +
    npm ci --no-audit --no-fund
    echo "$hash" > "$stamp"
  fi
}

# GNOME Keyring as the Secret Service, unlocked, with a keyring of its own for this run.
start_keyring() {
  local keyring=(gnome-keyring-daemon --unlock --components=secrets --daemonize)
  # As root (a local run as root), the daemon tries to drop root's capabilities, which a container does not allow, and
  # aborts. Started without any, it has nothing to drop. A normal user has none to begin with.
  [ "$(id -u)" = 0 ] && keyring=(setpriv --inh-caps=-all --bounding-set=-all "${keyring[@]}")
  mkdir -p "$XDG_RUNTIME_DIR/keyring-data"
  printf 'e2e' | XDG_DATA_HOME="$XDG_RUNTIME_DIR/keyring-data" "${keyring[@]}" > "$E2E_OUT/keyring.log"
}

start_compositor() {
  local compositor="$1"
  export WAYLAND_DISPLAY=wayland-e2e
  case "$compositor" in
    weston)
      # The headless backend has no seat of its own; the image's module adds one (docker/e2e/*.Dockerfile).
      weston --backend=headless-backend.so --use-pixman --socket="$WAYLAND_DISPLAY" --width=1280 --height=900 \
        --idle-time=0 --modules=/usr/local/lib/e2e/e2e-seat.so > "$E2E_OUT/compositor.log" 2>&1 &
      ;;
    mutter)
      mutter --headless --wayland --no-x11 --virtual-monitor 1280x900 --wayland-display="$WAYLAND_DISPLAY" \
        > "$E2E_OUT/compositor.log" 2>&1 &
      ;;
  esac
  local i=0
  until [ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]; do
    i=$((i + 1))
    if [ "$i" -gt 60 ]; then
      cat "$E2E_OUT/compositor.log" >&2
      echo "The $compositor compositor did not create its socket." >&2
      exit 1
    fi
    sleep 0.5
  done
  echo "$compositor is running on $WAYLAND_DISPLAY"
}

# The container runs as the host's user, whom the image does not know; D-Bus refuses to start for a user that is not in
# the user database.
if ! getent passwd "$(id -u)" > /dev/null; then
  echo "e2e:x:$(id -u):$(id -g):e2e:${HOME:-/tmp}:/bin/bash" >> /etc/passwd
fi

case "${1:-}" in
  build)
    install_dependencies
    CHANNEL=unstable npm run build:desktop
    ;;
  test)
    install_dependencies
    export E2E_OUT=/work/.e2e/out/${E2E_DISTRO:-local}-$2
    rm -rf "$E2E_OUT"
    mkdir -p "$E2E_OUT"
    XDG_RUNTIME_DIR="$(mktemp -d)"
    export XDG_RUNTIME_DIR
    chmod 700 "$XDG_RUNTIME_DIR"
    eval "$(dbus-launch --sh-syntax)"
    export DBUS_SESSION_BUS_ADDRESS
    start_keyring
    start_compositor "$2"
    # Wayland only: there is no X server to fall back to, as on the users' systems that Linux targets.
    unset DISPLAY
    export GDK_BACKEND=wayland
    export E2E_APP=${E2E_APP:-$CARGO_TARGET_DIR/release/Gemiredmine-Unstable}
    npx wdio run e2e/wdio.conf.ts
    ;;
  *)
    sed -n 2,5p "$0" >&2
    exit 2
    ;;
esac
