import json
import sqlite3
from pathlib import Path

idx = json.load(open("code/.cache/media_index.json", encoding="utf-8"))["assets"]
ads = sqlite3.connect("file:dataset/ads.sqlite?mode=ro", uri=True)
ads.row_factory = sqlite3.Row
dels = sqlite3.connect("file:dataset/delivery_report.sqlite?mode=ro", uri=True)
vids = sqlite3.connect("file:dataset/video_segment_metrics.sqlite?mode=ro", uri=True)

ad_ids = [
    "ad_21", "ad_23", "ad_33", "ad_34", "ad_71", "ad_167",
    "ad_194", "ad_195", "ad_196", "ad_197", "ad_198", "ad_199",
    "ad_204", "ad_205", "ad_206", "ad_207", "ad_214", "ad_215", "ad_218", "ad_219",
]
for aid in ad_ids:
    r = dict(ads.execute("SELECT * FROM ads WHERE ad_id=?", (aid,)).fetchone())
    mp = r["media_path"]
    a = idx.get(mp, {})
    drows = dels.execute("SELECT delivery_id FROM delivery_report WHERE ad_id=?", (aid,)).fetchall()
    wins = set()
    for (did,) in drows:
        segs = vids.execute(
            "SELECT segment_start_ms, segment_end_ms FROM video_segment_metrics WHERE delivery_id=?",
            (did,),
        ).fetchall()
        if segs:
            wins.add((min(x[0] for x in segs), max(x[1] for x in segs)))
    print(f"{aid}: mp={mp} | cta={r['cta']} | wins={sorted(wins)}")
    if a.get("kind") == "image":
        print(
            f"   ocr={repr(a.get('ocr_text', '')[:100])} top76={repr(a.get('top76_ocr_text', '')[:60])} "
            f"bot24={repr(a.get('bottom24_ocr_text', '')[:60])} stats={a.get('stats', {}).get('color_fractions')} "
            f"L={a.get('stats', {}).get('light_fraction')} D={a.get('stats', {}).get('dark_fraction')}"
        )
    elif a.get("kind") == "video":
        for w in sorted(wins):
            f_ocr = [f["ocr_text"] for f in a.get("frames", []) if w[0] <= f["timestamp_ms"] <= w[1] and f.get("ocr_text")]
            f_purp = max([f["stats"]["color_fractions"]["purple"] for f in a.get("frames", []) if w[0] <= f["timestamp_ms"] <= w[1]], default=0)
            print(f"   win {w}: ocr={f_ocr[:4]} max_purple={f_purp}")
