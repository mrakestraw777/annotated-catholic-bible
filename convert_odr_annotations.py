import json
import re
from pathlib import Path
from convert_odr import BOOK_MAP

SOURCE_ANN_DIR = Path.home() / "development" / "original-douay-rheims" / "annotations"
OUTPUT_FILE = Path("data/odr_annotations.json")

TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    return TAG_RE.sub("", text).replace("◦", "").strip()


def main():
    # Dictionary keyed by str(canonical_id) -> list of annotation objects
    out = {}
    total_notes = 0

    for slug, (book_num, _display_name) in sorted(BOOK_MAP.items(), key=lambda x: x[1][0]):
        book_dir = SOURCE_ANN_DIR / slug
        if not book_dir.exists():
            continue

        for ch_file in sorted(book_dir.glob("*.json")):
            data = json.loads(ch_file.read_text(encoding="utf-8"))
            ch_num = int(data.get("chapter", ch_file.stem))

            for ann in data.get("annotations", []):
                v_num = int(ann.get("verse", 0))
                if v_num <= 0:
                    continue

                cid = str((book_num * 1_000_000) + (ch_num * 1_000) + v_num)
                title = (ann.get("title") or "").strip()
                text = strip_html(ann.get("text") or "")

                entry = {"title": title, "text": text}
                notes = ann.get("notes") or []
                if notes:
                    entry["margin_notes"] = [
                        strip_html(n.get("text", "")) for n in notes if n.get("text")
                    ]

                out.setdefault(cid, []).append(entry)
                total_notes += 1

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_mb = OUTPUT_FILE.stat().st_size / (1024 * 1024)
    print(f"Done! Wrote {total_notes} ODR annotations across {len(out)} verses ({size_mb:.2f} MB) to {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
