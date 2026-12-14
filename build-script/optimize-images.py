#!/usr/bin/env python3
"""
笔记图片优化（构建前置步骤）。

做三件事：
1. 把 notes/ 里的 PNG/JPEG 转成两档 WebP（宽 ≤1600 与 ≤800），输出到 public/notes-assets-opt/。
2. 在 src/data/assets.json 记录每张原图的原始宽高和可用档位，供前端写 width/height 与 srcset。
3. 增量：源图比输出新才重新转，否则跳过。

找不到 Pillow 时不会中断构建：外层包装脚本会兜底成空映射，页面自动回退到原图。
"""

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "notes"
OUT = ROOT / "public" / "notes-assets-opt"
META = ROOT / "src" / "data" / "assets.json"

EXTS = {".png", ".jpg", ".jpeg"}
BIG_W = 1600
SM_W = 800
QUALITY = 82


def collect_sources():
    """按文件名去重，先到先得，和 parse.mjs 的 copyAssets 保持一致。"""
    seen = {}
    for dirpath, dirnames, filenames in os.walk(NOTES):
        dirnames[:] = [d for d in dirnames if d not in (".git", "node_modules")]
        for fn in filenames:
            if Path(fn).suffix.lower() in EXTS:
                seen.setdefault(fn, Path(dirpath) / fn)
    return seen


def main():
    try:
        from PIL import Image
    except ImportError:
        print("[optimize] 未安装 Pillow，跳过图片优化", file=sys.stderr)
        return 2

    if not NOTES.exists():
        print("[optimize] notes/ 不存在，跳过", file=sys.stderr)
        return 0

    OUT.mkdir(parents=True, exist_ok=True)
    sources = collect_sources()
    meta = {}
    made = skipped = failed = 0

    for name, src in sorted(sources.items()):
        try:
            with Image.open(src) as im:
                w, h = im.size
                entry = {"w": w, "h": h, "set": []}
                last_width = None
                for cap, suffix in ((BIG_W, ""), (SM_W, "-800")):
                    tw = min(cap, w)
                    if last_width is not None and tw >= last_width:
                        continue
                    th = max(1, round(h * tw / w))
                    out_path = OUT / f"{Path(name).stem}{suffix}.webp"
                    fresh = (not out_path.exists()) or out_path.stat().st_mtime < src.stat().st_mtime
                    if fresh:
                        frame = im.convert("RGBA") if ("A" in im.getbands()) else im.convert("RGB")
                        if tw < w:
                            frame = frame.resize((tw, th), Image.LANCZOS)
                        frame.save(out_path, "WEBP", quality=QUALITY, method=6)
                        made += 1
                    else:
                        skipped += 1
                    entry["set"].append([out_path.name, tw, th])
                    last_width = tw
                entry["set"].sort(key=lambda s: s[1])
                meta[name] = entry
        except Exception as err:  # 单张坏图不该拖垮整个构建
            failed += 1
            print(f"[optimize] 跳过 {name}: {err}", file=sys.stderr)

    META.parent.mkdir(parents=True, exist_ok=True)
    META.write_text(
        json.dumps(meta, ensure_ascii=False, separators=(",", ":"), sort_keys=True),
        encoding="utf-8",
    )

    src_bytes = sum(p.stat().st_size for p in sources.values())
    out_bytes = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(
        f"[optimize] 图片 {len(meta)} 张，新转 {made} 档，复用 {skipped} 档，失败 {failed}；"
        f"原始 {src_bytes / 1048576:.1f} MB → WebP {out_bytes / 1048576:.1f} MB"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
