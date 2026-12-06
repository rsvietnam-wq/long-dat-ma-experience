"""Package clean static files for shared-host deployment."""

from __future__ import annotations

import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
STAGE_DIR = DIST_DIR / "shared-host"
ZIP_PATH = DIST_DIR / "long-dat-ma-shared-host.zip"

ROOT_FILES = [
    ".htaccess",
    "index.html",
    "styles.css",
    "food-order.css",
    "food-detail.css",
    "config.js",
    "food-menu.js",
    "bbq-menu.js",
    "local-menu.js",
    "food-order.js",
    "app.js",
    "sw.js",
    "manifest.webmanifest",
    "icon-192.png",
    "icon-512.png",
    "icon.svg",
    "menu-manager.html",
    "bbq-manager.html",
    "menu-manager.js",
    "menu-manager.css",
    "menu-manager-ui.css",
]

DATA_FILES = [
    "data/menu.csv",
    "data/bbq-menu.csv",
]

EXCLUDED_ASSET_NAMES = {
    "long-dat-ma-app-logo-1024.png",
    ".gitkeep",
}


def main() -> None:
    if STAGE_DIR.exists():
        shutil.rmtree(STAGE_DIR)
    STAGE_DIR.mkdir(parents=True, exist_ok=True)

    for rel in [*ROOT_FILES, *DATA_FILES]:
        src = ROOT / rel
        if not src.is_file():
            raise FileNotFoundError(f"Missing required production file: {src}")
        dest = STAGE_DIR / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)

    assets_src = ROOT / "assets"
    assets_dest = STAGE_DIR / "assets"
    for item in assets_src.rglob("*"):
        if not item.is_file():
            continue
        if item.name in EXCLUDED_ASSET_NAMES or ".bak" in item.name.lower():
            continue
        rel = item.relative_to(assets_src)
        dest = assets_dest / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(item, dest)

    if ZIP_PATH.exists():
        ZIP_PATH.unlink()

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(STAGE_DIR.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, file_path.relative_to(STAGE_DIR).as_posix())

    file_count = sum(1 for p in STAGE_DIR.rglob("*") if p.is_file())
    size_mb = ZIP_PATH.stat().st_size / (1024 * 1024)
    print(f"Built {ZIP_PATH} ({file_count} files, {size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
