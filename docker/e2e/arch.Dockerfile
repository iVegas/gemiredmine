# The end-to-end test environment on Arch Linux, which Omarchy is built on. It also makes the pacman package
# (scripts/release/package-arch.mjs): makepkg comes with it. The app itself is built in the Ubuntu 22.04 image, as for
# Fedora, so the package also runs on an Arch whose libraries are behind the current ones, as Omarchy's are. See
# docker/e2e/ubuntu-22.04.Dockerfile for what is in it and how to build it behind a proxy.
#
#   docker build -f docker/e2e/arch.Dockerfile -t gemiredmine-e2e-arch .
#
# Arch has no releases, and the image is built again only when this file changes. Move the date to get current packages.
# Arch update: 2026-12-22

# tauri-driver and the seat module, built here so the image carries no Rust toolchain.
FROM ghcr.io/archlinux/archlinux:base-devel AS build
ARG TAURI_DRIVER_VERSION=2.2.0
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then \
      cp /run/secrets/extra_ca /etc/ca-certificates/trust-source/anchors/extra-ca.crt && update-ca-trust; \
    fi \
 && pacman -Syu --noconfirm --needed rust weston \
 && cargo install tauri-driver --version "$TAURI_DRIVER_VERSION" --locked --root /opt/tauri-driver
# A seat for weston's headless backend, which has none: GTK asks the default seat for its keyboard and logs a critical
# assertion each time there is no seat. scripts/e2e/in-container.sh loads it with --modules. The Dockerfiles
# here carry the same source (e2e-setup.test.ts checks that they agree), so each image is built from its Dockerfile
# alone.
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

FROM ghcr.io/archlinux/archlinux:base-devel
# webkitgtk-6.0 is for WebKitWebDriver, as on Fedora. namcap checks the package that makepkg made.
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -f /run/secrets/extra_ca ]; then \
      cp /run/secrets/extra_ca /etc/ca-certificates/trust-source/anchors/extra-ca.crt && update-ca-trust; \
    fi \
 && pacman -Syu --noconfirm --needed \
      webkit2gtk-4.1 webkitgtk-6.0 weston mutter gnome-keyring libsecret dbus at-spi2-core \
      nodejs-lts-krypton npm namcap ttf-dejavu procps-ng which \
 && pacman -Scc --noconfirm
COPY --from=build /opt/tauri-driver/bin/tauri-driver /usr/local/bin/tauri-driver
COPY --from=build /usr/local/lib/e2e/e2e-seat.so /usr/local/lib/e2e/e2e-seat.so
ENV HUSKY=0
# The tests run as the host's user (scripts/e2e/run.sh), whom the image does not know. D-Bus needs an entry in the
# user database, so in-container.sh adds one; the file is writable for that alone. That user installs the package under
# test with pacman, and may run nothing else as root.
RUN chmod a+w /etc/passwd \
 && echo 'ALL ALL=(root) NOPASSWD: /usr/bin/pacman' > /etc/sudoers.d/e2e \
 && chmod 440 /etc/sudoers.d/e2e
WORKDIR /work
