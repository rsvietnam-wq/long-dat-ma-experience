"""Package clean static files for shared-host deployment."""

from __future__ import annotations

import hashlib
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = ROOT / "dist"
STAGE_DIR = DIST_DIR / "shared-host"
ZIP_PATH = DIST_DIR / "long-dat-ma-shared-host.zip"

ROOT_FILES = [
    ".htaccess",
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
    "motorbike.html",
    "motorbike.css",
    "motorbike.js",
    "motorbike-catalog.js",
    "motorbike-rental-rules.js",
    "motorbike-rental-contract.js",
    "motorbike-rental.js",
]

DATA_FILES = [
    "data/menu.csv",
    "data/bbq-menu.csv",
    "data/motorbike-rentals.csv",
]

PUBLIC_STATIC_FILES = [
    "public-static/index.html",
    "public-static/detail.html",
    "public-static/styles.css",
    "public-static/data/experiences.csv",
]

HOMEPAGE_MAPPINGS = [
    ("index.html", "home.html"),
    ("public-static/index.html", "index.html"),
    ("public-static/detail.html", "detail.html"),
    ("public-static/data/experiences.csv", "data/experiences.csv"),
]

REQUIRED_STAGING_PATHS = [
    "index.html",
    "home.html",
    "detail.html",
    "data/experiences.csv",
    "motorbike.html",
    "data/motorbike-rentals.csv",
    "public-static/index.html",
    "public-static/detail.html",
    "public-static/styles.css",
    "public-static/data/experiences.csv",
]

REQUIRED_MOTORBIKE_ASSETS = [
    "honda-wave-110i.svg",
    "honda-vision-110.svg",
    "yamaha-nozza-grande.svg",
    "honda-lead-125.svg",
    "honda-airblade-125.svg",
]

FORBIDDEN_BASENAMES = {
    "server.js",
    "supabase-config.js",
    "start.bat",
    "verify-ui.js",
    "partners.csv",
}

EXCLUDED_ASSET_NAMES = {
    "long-dat-ma-app-logo-1024.png",
    ".gitkeep",
}


def clean_build_outputs() -> None:
    if STAGE_DIR.parent != DIST_DIR or STAGE_DIR.name != "shared-host":
        raise RuntimeError(f"Refusing to clean unexpected staging path: {STAGE_DIR}")
    if STAGE_DIR.exists():
        shutil.rmtree(STAGE_DIR)
    if ZIP_PATH.exists():
        ZIP_PATH.unlink()
    STAGE_DIR.mkdir(parents=True, exist_ok=True)


def staged_files() -> list[Path]:
    return sorted(p for p in STAGE_DIR.rglob("*") if p.is_file())


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def copy_file(rel: str, dest_rel: str | None = None) -> None:
    src = ROOT / rel
    if not src.is_file():
        raise FileNotFoundError(f"Missing required production file: {src}")
    dest = STAGE_DIR / (dest_rel or rel)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)


def verify_staging() -> list[str]:
    files = staged_files()
    relative = [p.relative_to(STAGE_DIR).as_posix() for p in files]

    missing = [rel for rel in REQUIRED_STAGING_PATHS if rel not in relative]
    for name in REQUIRED_MOTORBIKE_ASSETS:
        rel = f"assets/motorbike/{name}"
        if rel not in relative:
            missing.append(rel)

    violations: list[str] = []
    for path, rel in zip(files, relative):
        parts = Path(rel).parts
        basename = path.name
        lower = basename.lower()
        if ".git" in parts:
            violations.append(f"{rel} (.git content)")
        elif basename in FORBIDDEN_BASENAMES:
            violations.append(f"{rel} (forbidden file)")
        elif basename.startswith(".env"):
            violations.append(f"{rel} (environment/secret file)")
        elif "manager" in lower:
            violations.append(f"{rel} (admin/manager file)")
        elif lower.startswith("admin."):
            violations.append(f"{rel} (admin file)")
        elif ".bak" in lower:
            violations.append(f"{rel} (backup file)")

    for source_rel, staged_rel in HOMEPAGE_MAPPINGS:
        source = ROOT / source_rel
        staged = STAGE_DIR / staged_rel
        if source.is_file() and staged.is_file() and sha256_of(source) != sha256_of(staged):
            violations.append(f"{staged_rel} (hash mismatch vs source {source_rel})")

    if missing or violations:
        details = []
        if missing:
            details.append("Missing required staging files: " + ", ".join(missing))
        if violations:
            details.append("Forbidden staging files: " + "; ".join(violations))
        raise SystemExit("Staging verification failed: " + " | ".join(details))

    return relative


def main() -> None:
    clean_build_outputs()

    for rel in [*ROOT_FILES, *DATA_FILES, *PUBLIC_STATIC_FILES]:
        copy_file(rel)

    for source_rel, dest_rel in HOMEPAGE_MAPPINGS:
        copy_file(source_rel, dest_rel)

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

    relative = verify_staging()

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel in relative:
            zf.write(STAGE_DIR / rel, rel)

    size_mb = ZIP_PATH.stat().st_size / (1024 * 1024)
    print(f"Built {ZIP_PATH} ({len(relative)} files, {size_mb:.2f} MB)")
    for rel in relative:
        print(f"STAGED {rel}")


if __name__ == "__main__":
    main()
