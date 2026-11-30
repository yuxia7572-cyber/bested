#!/usr/bin/env python3
"""
Headless Playwright Visual Audit & Frame Capture Tool for 《上海商帅》 (final-main).
Captures multi-phase scene shots (early, mid/hero, late) and 50% transition frames,
checks zero console/page/WebGL shader errors, and reports per-frame image statistics.

Usage:
  python scripts/visual_audit.py --url http://localhost:3000 --scenes all --angles hero,mid,late,transition
  python scripts/visual_audit.py --scenes S01,S02,S08,S10,S11,S12,S21,S22,S23,S24 --angles hero,transition
"""

import argparse
import os
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

try:
    from PIL import Image, ImageStat
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

ALL_SCENES = [f"S{i:02d}" for i in range(1, 25)]

# Scene end transitions (matching src/core/timeline.ts)
TRANSITION_SCENES = [
    ("S01", "portal"),
    ("S02", "daybreak"),
    ("S03", "line"),
    ("S04", "flaps"),
    ("S05", "slam"),
    ("S06", "tear"),
    ("S07", "portal"),
    ("S08", "flaps"),
    ("S09", "wash"),
    ("S10", "line"),
    ("S11", "slam"),
    ("S12", "daybreak"),
    ("S13", "tear"),
    ("S14", "slam"),
    ("S15", "wash"),
    ("S16", "wash"),
    ("S17", "fold"),
    ("S18", "line"),
    ("S19", "tear"),
    ("S20", "fold"),
    ("S21", "flaps"),
    ("S22", "portal"),
    ("S23", "daybreak"),
]

SCENE_TIMES = {
    "early": 1.6,
    "hero": 4.8,
    "mid": 5.5,
    "late": 7.6,
    "closeup": 3.4,
    "45deg": 6.2,
}


def compute_image_metrics(png_path: Path) -> dict:
    if not HAS_PIL:
        return {}
    im = Image.open(png_path).convert("RGB")
    stat = ImageStat.Stat(im)
    r_m, g_m, b_m = stat.mean
    r_s, g_s, b_s = stat.stddev
    luma = 0.2126 * r_m + 0.7152 * g_m + 0.0722 * b_m
    contrast = (r_s + g_s + b_s) / 3.0
    return {
        "luma": round(luma, 1),
        "stddev": round(contrast, 1),
        "rgb": (round(r_m, 1), round(g_m, 1), round(b_m, 1)),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Playwright WebGL2 visual audit for final-main")
    parser.add_argument("--url", default="http://localhost:3000", help="Running Next.js app URL")
    parser.add_argument("--scenes", default="all", help="Comma-separated scene IDs or 'all'")
    parser.add_argument("--angles", default="hero,late,transition", help="Comma-separated phase keys: early,hero,mid,late,closeup,45deg,transition")
    parser.add_argument("--out", default="audit_frames", help="Output directory relative to repo root")
    parser.add_argument("--width", type=int, default=1280)
    parser.add_argument("--height", type=int, default=720)
    args = parser.parse_args()

    scenes = ALL_SCENES if args.scenes.strip().lower() == "all" else [s.strip().upper() for s in args.scenes.split(",") if s.strip()]
    angles = [a.strip().lower() for a in args.angles.split(",") if a.strip()]

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    console_errors = []
    page_errors = []
    webgl_warnings = []

    chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    launch_kwargs = {
        "headless": True,
        "args": [
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-webgl",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--no-sandbox",
        ],
    }
    if os.path.exists(chrome_path):
        launch_kwargs["executable_path"] = chrome_path

    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(viewport={"width": args.width, "height": args.height}, device_scale_factor=1)
        page = context.new_page()

        def on_console(msg):
            txt = msg.text
            if msg.type == "error":
                console_errors.append(txt)
            elif "THREE.WebGLProgram" in txt or "Shader Error" in txt or "INVALID_OPERATION" in txt:
                webgl_warnings.append(txt)

        page.on("console", on_console)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        target_url = f"{args.url.rstrip('/')}/?scene=S01&local=2.4&px=1"
        print(f"[audit] Navigating to {target_url}")
        page.goto(target_url, wait_until="networkidle", timeout=45000)

        # Wait for window.__director and fonts to settle
        page.wait_for_function("() => Boolean(window.__director)", timeout=20000)
        page.evaluate("() => document.fonts.ready")
        page.wait_for_timeout(450)

        # Dismiss any floating HUD controls for clean framing if desired, or verify canvas directly
        # Hide bottom transport dock while taking pure cinema screenshots so canvas metrics are accurate
        page.add_style_tag(content="[role='slider'], button { opacity: 0.0 !important; pointer-events: none !important; } .z-20 { opacity: 0.0 !important; }")

        captured = []
        for sid in scenes:
            for angle in angles:
                if angle == "transition":
                    continue
                t_val = SCENE_TIMES.get(angle, 4.5)
                page.evaluate(f"() => {{ window.__director.seekScene('{sid}', {t_val}); }}")
                page.wait_for_timeout(160)
                # Render a second tick to let TAA/dynamics settle cleanly
                page.evaluate(f"() => {{ window.__director.seekScene('{sid}', {t_val + 0.016}); }}")
                page.wait_for_timeout(120)

                out_file = out_dir / f"{sid}_{angle}.png"
                page.screenshot(path=str(out_file))
                metrics = compute_image_metrics(out_file)
                stats = page.evaluate("() => window.__director.getMemoryStats()")
                captured.append((f"{sid}_{angle}", out_file, metrics, stats))
                print(f"  [frame] {sid}_{angle}.png | calls={stats.get('calls')} tris={stats.get('triangles')} {metrics}")

        if "transition" in angles:
            for sid, tname in TRANSITION_SCENES:
                if sid not in scenes:
                    continue
                # Seek into the outgoing transition boundary of sid (using real timeline transition window)
                page.evaluate(f"""() => {{
                    window.__director.seekScene('{sid}', 7.2);
                    window.__director.previewTransition('{tname}', 0.5);
                }}""")
                page.wait_for_timeout(180)
                out_file = out_dir / f"{sid}_trans_{tname}_50.png"
                page.screenshot(path=str(out_file))
                metrics = compute_image_metrics(out_file)
                print(f"  [trans] {sid}_trans_{tname}_50.png | {metrics}")

        browser.close()

    print("\n=== Visual Audit Summary ===")
    print(f"Frames captured: {len(captured)}")
    print(f"Console errors : {len(console_errors)}")
    print(f"Page errors    : {len(page_errors)}")
    print(f"WebGL warnings : {len(webgl_warnings)}")

    for e in console_errors[:10]:
        print(f"  [console.error] {e}")
    for e in page_errors[:10]:
        print(f"  [pageerror] {e}")
    for w in webgl_warnings[:10]:
        print(f"  [webgl.warn] {w}")

    # Flag near-blank or crushed frames
    for label, path, m, st in captured:
        if m and m.get("stddev", 99) < 3.5:
            print(f"  [WARN low-contrast/blank] {label}: {m}")

    if console_errors or page_errors or webgl_warnings:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
