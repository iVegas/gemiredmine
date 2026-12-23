// The pacman package of one release channel, for Arch Linux and the systems built on it, such as Omarchy. Pure
// functions: the names, the version pacman understands, and the PKGBUILD that package-arch.mjs gives to makepkg.
import { PUBLISHER, SUMMARY, desktopEntry } from './packaging.mjs';

/** pacman package names are lower case. Each channel is a package of its own, so channels install side by side. */
export function archPackageName(info) {
  return info.appName.toLowerCase();
}

/**
 * The version for pacman, which allows no hyphen in it. Letters straight after a number sort before the release, so
 * 1.0.0rc1 < 1.0.0rc10 < 1.0.0, and unstable builds sort by their number.
 */
export function archVersion(version) {
  return version.replace(/-([a-z]+)\.(\d+)$/, '$1$2').replaceAll('-', '_');
}

/** The file makepkg writes. The fixed-name copy on the pointer release has no version. */
export function archPackageFileName(info) {
  return `${archPackageName(info)}-${archVersion(info.version)}-1-x86_64.pkg.tar.zst`;
}
export function archPointerFileName(info) {
  return `${archPackageName(info)}-x86_64.pkg.tar.zst`;
}

/**
 * What the app needs from the system: the packages that own the libraries it is linked with. Their own dependencies
 * come with them. namcap, which package-arch.mjs runs, reports a library whose package is missing here. It suggests libgcc
 * in place of gcc-libs, which has libgcc in it or depends on it on every Arch, whether or not the two are split there.
 */
export const DEPENDS = Object.freeze([
  'cairo',
  'dbus',
  'gcc-libs',
  'gdk-pixbuf2',
  'glib2',
  'glibc',
  'gtk3',
  'hicolor-icon-theme',
  'libsoup3',
  'webkit2gtk-4.1',
]);

export const OPT_DEPENDS = Object.freeze([
  'org.freedesktop.secrets: keep the sign-in for the next start (Remember me)',
  "gst-plugins-good: the microphone, for the assistant's voice input",
]);

const quote = text => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * The PKGBUILD. It packs four files that lie next to it: the executable, the icon, the desktop entry and the licence. The app is
 * not compiled here: it comes from the Ubuntu 22.04 image, whose glibc is older than any Arch system's.
 */
export function pkgbuild(info, { license }) {
  const { appName } = info;
  return [
    `# Maintainer: ${PUBLISHER.name}`,
    `pkgname=${archPackageName(info)}`,
    `pkgver=${archVersion(info.version)}`,
    'pkgrel=1',
    `pkgdesc=${quote(info.channel === 'stable' ? SUMMARY : `${SUMMARY} (${info.channel} channel)`)}`,
    "arch=('x86_64')",
    `url=${quote(info.repositoryUrl)}`,
    `license=(${quote(license)})`,
    `depends=(${DEPENDS.map(quote).join(' ')})`,
    `optdepends=(${OPT_DEPENDS.map(quote).join('\n            ')})`,
    // The executable is packed as it was built and tested.
    "options=('!strip' '!debug')",
    '',
    'package() {',
    `  install -Dm755 "$startdir/${appName}" "$pkgdir/usr/bin/${appName}"`,
    `  install -Dm644 "$startdir/${appName}.png" "$pkgdir/usr/share/icons/hicolor/512x512/apps/${appName}.png"`,
    `  install -Dm644 "$startdir/${appName}.desktop" "$pkgdir/usr/share/applications/${appName}.desktop"`,
    `  install -Dm644 "$startdir/LICENSE" "$pkgdir/usr/share/licenses/${archPackageName(info)}/LICENSE"`,
    '}',
    '',
  ].join('\n');
}

/**
 * The desktop entry. The desktop finds a window's name and icon by the desktop file called like the window's app id,
 * which outside Flatpak is the name of the executable (src-tauri/src/lib.rs).
 */
export function archDesktopEntry(info) {
  return desktopEntry(info, { icon: info.appName });
}
