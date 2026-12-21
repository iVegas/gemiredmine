# The end-to-end test environment on Ubuntu 22.04, the oldest system the app supports. It builds the app (the same
# glibc floor as the release build) and drives it: WebKitWebDriver and tauri-driver, a headless Wayland compositor
# (weston or mutter), a D-Bus session with GNOME Keyring for the saved sign-ins and the accessibility bus that GTK
# looks for (at-spi2-core, as Fedora has it), and Node for WebdriverIO and the mock Redmine. scripts/e2e/run.sh starts
# a container from it; CI pulls the published copy (scripts/release/image-tags.sh).
#
#   docker build -f docker/e2e/ubuntu-22.04.Dockerfile -t gemiredmine-e2e-ubuntu-22.04 .
#
# Behind a proxy that inspects TLS, give its certificate authority as a build secret, and the proxy as build arguments:
#   docker build --network host --secret id=extra_ca,src=<ca.pem> --build-arg HTTPS_PROXY=... -f ... .
#
FROM ubuntu:22.04

ARG DEBIAN_FRONTEND=noninteractive
# The Rust release rust-toolchain.toml pins (tauri-setup.test.ts checks that they agree), and the tauri-driver release.
ARG RUST_VERSION=1.99.0
ARG TAURI_DRIVER_VERSION=2.2.0

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl git file pkg-config build-essential \
      libwebkit2gtk-4.1-dev libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
      webkit2gtk-driver weston libweston-9-dev mutter gnome-keyring libsecret-tools dbus dbus-x11 \
      at-spi2-core \
      fonts-dejavu-core procps \
 && rm -rf /var/lib/apt/lists/*

RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then \
      cp /run/secrets/extra_ca /usr/local/share/ca-certificates/extra-ca.crt && update-ca-certificates; \
    fi

# A seat for weston's headless backend, which has none: GTK asks the default seat for its keyboard and logs a critical
# assertion each time there is no seat. scripts/e2e/in-container.sh loads it with --modules. The Ubuntu and Fedora
# Dockerfiles carry the same source (e2e-setup.test.ts checks that they agree), so each image is built from its
# Dockerfile alone.
COPY <<'EOF' /usr/local/src/e2e-seat.c
/* Gives weston's headless backend a seat with a keyboard and a pointer, as a desktop session has. */
#include <stdlib.h>
#include <libweston/libweston.h>

/* Exported by libweston, but declared only in its internal header (libweston-internal.h). */
void weston_seat_init(struct weston_seat *seat, struct weston_compositor *compositor, const char *name);
int weston_seat_init_keyboard(struct weston_seat *seat, struct xkb_keymap *keymap);
/* Returns void in weston 9 and int in later versions; the result is not used. */
void weston_seat_init_pointer(struct weston_seat *seat);

WL_EXPORT int
wet_module_init(struct weston_compositor *compositor, int *argc, char *argv[])
{
	struct weston_seat *seat = calloc(1, sizeof *seat);

	if (!seat)
		return -1;
	weston_seat_init(seat, compositor, "e2e");
	if (weston_seat_init_keyboard(seat, NULL) < 0)
		return -1;
	weston_seat_init_pointer(seat);
	return 0;
}
EOF
RUN mkdir -p /usr/local/lib/e2e \
 && libweston="$(pkg-config --list-all | grep -o '^libweston-[0-9]*' | head -n 1)" \
 && gcc -Wall -Werror=implicit-function-declaration -Werror=incompatible-pointer-types -shared -fPIC \
      -o /usr/local/lib/e2e/e2e-seat.so /usr/local/src/e2e-seat.c $(pkg-config --cflags --libs "$libweston")

# Node from the official image: its binaries need glibc 2.28, which this system exceeds.
COPY --from=node:24-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:24-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Rust in a shared place, so the tests can run as the host's user. A run keeps its own CARGO_HOME for the registry.
ENV RUSTUP_HOME=/opt/rustup \
    PATH=/opt/cargo/bin:$PATH \
    HUSKY=0
RUN curl -fsSL -o /tmp/rustup-init.sh https://sh.rustup.rs \
 && CARGO_HOME=/opt/cargo sh /tmp/rustup-init.sh -y --no-modify-path --profile minimal --default-toolchain "$RUST_VERSION" \
 && rm /tmp/rustup-init.sh \
 && CARGO_HOME=/opt/cargo cargo install tauri-driver --version "$TAURI_DRIVER_VERSION" --locked \
 && rm -rf /opt/cargo/registry /opt/cargo/git \
 && chmod -R a+rX /opt/rustup /opt/cargo

# The tests run as the host's user (scripts/e2e/run.sh), whom the image does not know. D-Bus needs an entry in the
# user database, so in-container.sh adds one; the file is writable for that alone.
RUN chmod a+w /etc/passwd
WORKDIR /work
