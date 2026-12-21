# The end-to-end test environment on a current Fedora: a newer WebKitGTK, GTK and mutter than Ubuntu 22.04. It only
# runs the app; the build comes from the Ubuntu 22.04 image (scripts/e2e/run.sh), as the released app does. See
# docker/e2e/ubuntu-22.04.Dockerfile for what is in it and how to build it behind a proxy.
#
#   docker build -f docker/e2e/fedora.Dockerfile -t gemiredmine-e2e-fedora .
#
ARG FEDORA_VERSION=45

# tauri-driver, built here and copied into the image, so the image carries no Rust toolchain.
FROM fedora:${FEDORA_VERSION} AS driver
ARG TAURI_DRIVER_VERSION=2.2.0
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then \
      cp /run/secrets/extra_ca /etc/pki/ca-trust/source/anchors/extra-ca.crt && update-ca-trust; \
    fi \
 && dnf install -y --setopt=install_weak_deps=False cargo gcc \
 && cargo install tauri-driver --version "$TAURI_DRIVER_VERSION" --locked --root /opt/tauri-driver

# The seat module for headless weston, built here so the image carries no compiler.
FROM fedora:${FEDORA_VERSION} AS seat
RUN dnf install -y --setopt=install_weak_deps=False gcc pkgconf-pkg-config weston-devel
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

FROM fedora:${FEDORA_VERSION}
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then \
      cp /run/secrets/extra_ca /etc/pki/ca-trust/source/anchors/extra-ca.crt && update-ca-trust; \
    fi \
 && dnf install -y --setopt=install_weak_deps=False \
      webkit2gtk4.1 libayatana-appindicator-gtk3 librsvg2 xdotool \
      webkitgtk6.0 \
      weston mutter gnome-keyring libsecret dbus-daemon dbus-tools dbus-x11 \
      dejavu-sans-fonts procps-ng findutils which util-linux \
 && dnf clean all
# WebKitWebDriver comes only with webkitgtk6.0 on Fedora. It speaks to the app's WebKitGTK 4.1 of the same release over
# WebKit's remote inspector protocol, which does not depend on the GTK version.
COPY --from=driver /opt/tauri-driver/bin/tauri-driver /usr/local/bin/tauri-driver
COPY --from=seat /usr/local/lib/e2e/e2e-seat.so /usr/local/lib/e2e/e2e-seat.so
# The same Node as the Ubuntu image, from the official image, rather than Fedora's own release of it.
COPY --from=node:24-bookworm-slim /usr/local/bin/node /usr/local/bin/node
COPY --from=node:24-bookworm-slim /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
ENV HUSKY=0
# The tests run as the host's user (scripts/e2e/run.sh), whom the image does not know. D-Bus needs an entry in the
# user database, so in-container.sh adds one; the file is writable for that alone.
RUN chmod a+w /etc/passwd
WORKDIR /work
