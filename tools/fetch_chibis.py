#!/usr/bin/env python3
"""Fetch Azur Lane chibi sprites from the community wiki (azurlane.koumakan.jp).

Pipeline:
  1. page through Category:Chibi images to build a title index
  2. resolve a curated roster of ship names -> wiki file titles
  3. batch-query imageinfo for direct URLs
  4. download, trim transparent padding, write public/chibi/<id>.png
  5. emit src/data/chibis.json for the game manifest

Assets are (c) Manjuu / Yongshi / Yostar. Personal fan project only, do not
redistribute commercially.
"""

from __future__ import annotations

import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_IMG = ROOT / "public" / "chibi"
OUT_MANIFEST = ROOT / "src" / "data" / "chibis.json"
API = "https://azurlane.koumakan.jp/w/api.php"
UA = "Mozilla/5.0 (azl-roguelike prototype asset fetcher)"

ROSTER = [
    # destroyers
    "Laffey", "Javelin", "Ayanami", "Z23", "Shimakaze", "Yukikaze",
    # cruisers
    "Belfast", "Sirius", "Prinz Eugen", "Takao", "Atago", "Helena",
    "Cleveland", "Baltimore", "Cheshire", "Drake",
    # battleships / carriers
    "Akagi", "Kaga", "Amagi", "Enterprise", "Hood", "Warspite",
    "Bismarck", "Tirpitz", "Shinano", "Musashi", "Formidable",
    "Taihou", "Illustrious", "Saratoga", "Essex", "New Jersey",
]


def api(params: dict) -> dict:
    params = {**params, "format": "json"}
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001 - network flake retry
            if attempt == 3:
                raise e
            time.sleep(1.5 * (attempt + 1))
    return {}


def category_titles() -> list[str]:
    titles: list[str] = []
    cont: dict[str, str] = {}
    while True:
        data = api({
            "action": "query", "list": "categorymembers",
            "cmtitle": "Category:Chibi images", "cmtype": "file",
            "cmlimit": "500", **cont,
        })
        for m in data.get("query", {}).get("categorymembers", []):
            titles.append(m["title"])
        if "continue" not in data:
            break
        cont = data["continue"]
        print(f"  ...{len(titles)} titles", flush=True)
    return titles


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def pick(titles: list[str], name: str) -> str | None:
    """Prefer the plain `<Name>Chibi.png`, avoid skins like `<Name>BunnyChibi.png`."""
    plain = f"file:{name.lower()}chibi.png"
    exact = f"file:{name.lower()}(bb)chibi.png"
    by_lower = {t.lower(): t for t in titles}
    if plain in by_lower:
        return by_lower[plain]
    if exact in by_lower:
        return by_lower[exact]
    target = norm(name) + "chibi.png"
    for t in titles:
        if norm(t) == target:
            return t
    return None


def imageinfo(titles: list[str]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        data = api({
            "action": "query", "titles": "|".join(chunk),
            "prop": "imageinfo", "iiprop": "url|size",
        })
        for page in data.get("query", {}).get("pages", {}).values():
            info = page.get("imageinfo")
            if info:
                out[page["title"]] = info[0]
    return out


def download(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:
            if attempt == 3:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError("unreachable")


def main() -> int:
    from PIL import Image  # noqa: PLC0415 - optional dependency, clear error

    OUT_IMG.mkdir(parents=True, exist_ok=True)
    OUT_MANIFEST.parent.mkdir(parents=True, exist_ok=True)

    print("[1/4] indexing Category:Chibi images ...")
    titles = category_titles()
    print(f"      {len(titles)} chibi files on wiki")

    resolved: list[tuple[str, str]] = []
    for name in ROSTER:
        t = pick(titles, name)
        if t:
            resolved.append((name, t))
        else:
            print(f"      !! not found: {name}")
    print(f"[2/4] resolved {len(resolved)}/{len(ROSTER)} roster entries")

    print("[3/4] querying image urls ...")
    info = imageinfo([t for _, t in resolved])

    print("[4/4] downloading + trimming ...")
    manifest = []
    for name, title in resolved:
        meta = info.get(title)
        if not meta:
            print(f"      !! no imageinfo: {title}")
            continue
        sid = norm(name)
        raw = download(meta["url"])
        tmp = OUT_IMG / f"{sid}.raw.png"
        tmp.write_bytes(raw)
        im = Image.open(tmp).convert("RGBA")
        bbox = im.getchannel("A").getbbox()
        if bbox:
            im = im.crop(bbox)
        dest = OUT_IMG / f"{sid}.png"
        im.save(dest, optimize=True)
        tmp.unlink(missing_ok=True)
        manifest.append({
            "id": sid,
            "name": name,
            "file": f"chibi/{sid}.png",
            "w": im.width,
            "h": im.height,
        })
        print(f"      {name:<14} {im.width}x{im.height}")

    manifest.sort(key=lambda m: ROSTER.index(m["name"]))
    OUT_MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"done: {len(manifest)} sprites -> {OUT_IMG}")
    print(f"manifest -> {OUT_MANIFEST}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
