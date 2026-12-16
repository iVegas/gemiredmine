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
