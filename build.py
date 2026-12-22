#!/usr/bin/env python3
"""Valideert bestanden en werkt version.json bij voor FlitsCut Studio."""
import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

APP_NAME = "FlitsCut Studio"
DEFAULT_VERSION = "1.0.0"
REQUIRED_FILES = ["index.html", "styles.css", "manifest.json", "sw.js", "version.json"]


def get_git_hash(root: str) -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=root,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            check=True,
        )
        return res.stdout.strip()
    except Exception:
        return "online"


def update_version(root: str, ci_mode: bool = False, sha: str = "", build_num: str = "") -> dict:
    version_path = os.path.join(root, "version.json")
    data = {}
    if os.path.exists(version_path):
        try:
            with open(version_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            pass

    data["app_name"] = APP_NAME
    data["version"] = data.get("version", DEFAULT_VERSION)
    cur = int(data.get("build", 1))
    if build_num:
        try:
            data["build"] = int(build_num)
        except ValueError:
            data["build"] = cur + 1
    elif ci_mode:
        data["build"] = cur + 1
    else:
        data["build"] = cur

    data["git_hash"] = sha[:7] if sha else get_git_hash(root)
    data["timestamp"] = datetime.now(timezone.utc).isoformat(timespec="seconds")

    with open(version_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    return data


def verify_assets(root: str) -> None:
    missing = [
        req
        for req in REQUIRED_FILES
        if not os.path.isfile(os.path.join(root, req))
        or os.path.getsize(os.path.join(root, req)) == 0
    ]
    if missing:
        sys.exit(f"Ontbrekend of leeg: {', '.join(missing)}")
    for req in REQUIRED_FILES:
        p = os.path.join(root, req)
        print(f"  ✓ {req:<14} ({os.path.getsize(p)/1024:.1f} KB)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ci", action="store_true")
    parser.add_argument("--sha", default="")
    parser.add_argument("--build", dest="build_num", default="")
    args = parser.parse_args()

    root_dir = os.path.dirname(os.path.abspath(__file__))
    v = update_version(root_dir, ci_mode=args.ci, sha=args.sha, build_num=args.build_num)
    print(f"✅ version.json bijgewerkt: v{v['version']} Build {v['build']} ({v['git_hash']})")
    verify_assets(root_dir)
