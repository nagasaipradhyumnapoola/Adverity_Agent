"""Genuine multimodal creative inspector using Pillow, FFmpeg, OpenCV, and Windows WinRT OCR."""
from __future__ import annotations

import hashlib
import json
import sqlite3
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from PIL import Image

from backend.config import CACHE_DIR, CODE_DIR, DATASET_DIR

MEDIA_INDEX_PATH = CACHE_DIR / "media_index.json"
WIN_OCR_PS1 = CODE_DIR / "scripts" / "win_ocr.ps1"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def analyze_image_stats(img: Image.Image) -> dict[str, Any]:
    rgb = img.convert("RGB")
    w, h = rgb.size
    small = rgb.resize((64, 64))
    pixels = list(small.getdata())
    n = len(pixels)
    avg_r = sum(p[0] for p in pixels) / n
    avg_g = sum(p[1] for p in pixels) / n
    avg_b = sum(p[2] for p in pixels) / n
    brightness = (0.299 * avg_r + 0.587 * avg_g + 0.114 * avg_b) / 255.0
    dark_frac = sum(1 for p in pixels if (p[0] + p[1] + p[2]) / 3 < 70) / n
    light_frac = sum(1 for p in pixels if (p[0] + p[1] + p[2]) / 3 > 190) / n
    purple_frac = sum(1 for r, g, b in pixels if r > 90 and b > 110 and g < min(r, b) * 0.85) / n
    green_frac = sum(1 for r, g, b in pixels if g > r * 1.15 and g > b * 1.1) / n
    red_frac = sum(1 for r, g, b in pixels if r > g * 1.35 and r > b * 1.35) / n
    blue_frac = sum(1 for r, g, b in pixels if b > r * 1.25 and b > g * 1.1) / n
    return {
        "width": w,
        "height": h,
        "aspect_ratio": round(w / max(1, h), 3),
        "brightness": round(brightness, 3),
        "dark_fraction": round(dark_frac, 3),
        "light_fraction": round(light_frac, 3),
        "color_fractions": {
            "purple": round(purple_frac, 3),
            "green": round(green_frac, 3),
            "red": round(red_frac, 3),
            "blue": round(blue_frac, 3),
        },
        "avg_rgb": [round(avg_r, 1), round(avg_g, 1), round(avg_b, 1)],
    }


def run_win_ocr_batch(paths: list[Path]) -> dict[str, str]:
    if not paths or not WIN_OCR_PS1.exists():
        return {}
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as tf:
        for p in paths:
            tf.write(str(p.resolve()) + "\n")
        list_file = Path(tf.name)
    try:
        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(WIN_OCR_PS1),
                "-PathsFile",
                str(list_file),
            ],
            capture_output=True,
            text=True,
            timeout=120,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0 and proc.stdout.strip():
            raw = json.loads(proc.stdout)
            return {str(Path(k).resolve()): (v or "").strip() for k, v in raw.items()}
    except Exception:
        pass
    finally:
        list_file.unlink(missing_ok=True)
    return {}


def probe_video(video_path: Path) -> dict[str, Any]:
    try:
        proc = subprocess.run(
            [
                "ffprobe",
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(video_path),
            ],
            capture_output=True,
            text=True,
            timeout=20,
        )
        data = json.loads(proc.stdout or "{}")
        fmt = data.get("format", {})
        streams = data.get("streams", [])
        vstream = next((s for s in streams if s.get("codec_type") == "video"), {})
        astream = next((s for s in streams if s.get("codec_type") == "audio"), None)
        return {
            "duration_s": round(float(fmt.get("duration", 0.0)), 3),
            "width": vstream.get("width"),
            "height": vstream.get("height"),
            "has_audio": astream is not None,
        }
    except Exception:
        return {"duration_s": 0.0, "width": None, "height": None, "has_audio": False}


def extract_video_frame(video_path: Path, timestamp_s: float, out_path: Path) -> bool:
    try:
        proc = subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-ss",
                f"{timestamp_s:.3f}",
                "-i",
                str(video_path),
                "-frames:v",
                "1",
                "-q:v",
                "2",
                str(out_path),
            ],
            capture_output=True,
            timeout=15,
        )
        return proc.returncode == 0 and out_path.exists()
    except Exception:
        return False


def build_or_load_media_index(force_rebuild: bool = False) -> dict[str, Any]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if MEDIA_INDEX_PATH.exists() and not force_rebuild:
        return json.loads(MEDIA_INDEX_PATH.read_text(encoding="utf-8"))

    # Collect played windows per media_path from delivery_report + video_segment_metrics + ads
    ads_conn = sqlite3.connect(f"file:{DATASET_DIR / 'ads.sqlite'}?mode=ro", uri=True)
    del_conn = sqlite3.connect(f"file:{DATASET_DIR / 'delivery_report.sqlite'}?mode=ro", uri=True)
    vid_conn = sqlite3.connect(f"file:{DATASET_DIR / 'video_segment_metrics.sqlite'}?mode=ro", uri=True)
    ad_media = {r[0]: r[1] for r in ads_conn.execute("SELECT ad_id, media_path FROM ads").fetchall()}
    del_ad = {r[0]: r[1] for r in del_conn.execute("SELECT delivery_id, ad_id FROM delivery_report").fetchall()}

    windows_by_media: dict[str, set[tuple[int, int]]] = {}
    for did, s_ms, e_ms in vid_conn.execute(
        "SELECT delivery_id, segment_start_ms, segment_end_ms FROM video_segment_metrics"
    ).fetchall():
        aid = del_ad.get(did)
        mp = ad_media.get(aid or "")
        if mp:
            windows_by_media.setdefault(mp, set()).add((int(s_ms), int(e_ms)))
    ads_conn.close()
    del_conn.close()
    vid_conn.close()

    index: dict[str, Any] = {"assets": {}}
    frames_dir = CACHE_DIR / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)

    ocr_queue: list[tuple[str, str, Path]] = []  # (media_rel, slot_key, file_path)

    for file_path in sorted((DATASET_DIR / "media").rglob("*")):
        if not file_path.is_file():
            continue
        rel = file_path.relative_to(DATASET_DIR).as_posix()
        fhash = sha256_file(file_path)
        ext = file_path.suffix.lower()

        if ext in (".jpg", ".jpeg", ".png", ".webp"):
            with Image.open(file_path) as img:
                stats = analyze_image_stats(img)
                # Also analyze top 76% crop for crop-clearance checks
                w, h = img.size
                top_crop = img.crop((0, 0, w, int(h * 0.76)))
                top_crop_path = frames_dir / f"{fhash[:12]}_top76.png"
                top_crop.save(top_crop_path)
                bot_crop = img.crop((0, int(h * 0.76), w, h))
                bot_crop_path = frames_dir / f"{fhash[:12]}_bot24.png"
                bot_crop.save(bot_crop_path)
            index["assets"][rel] = {
                "media_path": rel,
                "kind": "image",
                "sha256": fhash,
                "stats": stats,
                "ocr_text": "",
                "top76_ocr_text": "",
                "bottom24_ocr_text": "",
            }
            ocr_queue.append((rel, "full", file_path))
            ocr_queue.append((rel, "top76", top_crop_path))
            ocr_queue.append((rel, "bot24", bot_crop_path))

        elif ext == ".mp4":
            meta = probe_video(file_path)
            dur = meta.get("duration_s", 0.0)
            # Sample timestamps: 0.2s, 0.8s, 1.5s, ..., plus midpoints of all segment windows
            sample_ms: set[int] = set()
            t_ms = 200
            while t_ms < int(dur * 1000):
                sample_ms.add(t_ms)
                t_ms += 1000
            for s_ms, e_ms in windows_by_media.get(rel, set()):
                sample_ms.add(max(100, s_ms + 150))
                sample_ms.add((s_ms + e_ms) // 2)
                sample_ms.add(max(100, e_ms - 150))

            frames_meta = []
            for ms in sorted(sample_ms):
                out_jpg = frames_dir / f"{fhash[:12]}_{ms:06d}.jpg"
                if out_jpg.exists() or extract_video_frame(file_path, ms / 1000.0, out_jpg):
                    with Image.open(out_jpg) as fimg:
                        fstats = analyze_image_stats(fimg)
                    frames_meta.append(
                        {
                            "timestamp_ms": ms,
                            "frame_file": out_jpg.name,
                            "stats": fstats,
                            "ocr_text": "",
                        }
                    )
                    ocr_queue.append((rel, f"ms:{ms}", out_jpg))

            index["assets"][rel] = {
                "media_path": rel,
                "kind": "video",
                "sha256": fhash,
                "video_meta": meta,
                "frames": frames_meta,
            }

    # Run batch WinRT OCR across all images & extracted video frames
    unique_paths = list({item[2].resolve(): item[2] for item in ocr_queue}.values())
    ocr_map = run_win_ocr_batch(unique_paths)
    for rel, slot, fp in ocr_queue:
        txt = ocr_map.get(str(fp.resolve()), "")
        asset = index["assets"][rel]
        if slot == "full":
            asset["ocr_text"] = txt
        elif slot == "top76":
            asset["top76_ocr_text"] = txt
        elif slot == "bot24":
            asset["bottom24_ocr_text"] = txt
        elif slot.startswith("ms:"):
            ms_val = int(slot.split(":")[1])
            for fr in asset["frames"]:
                if fr["timestamp_ms"] == ms_val:
                    fr["ocr_text"] = txt

    MEDIA_INDEX_PATH.write_text(json.dumps(index, indent=2), encoding="utf-8")
    return index
