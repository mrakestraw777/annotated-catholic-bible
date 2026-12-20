import json
from pathlib import Path

SOURCE_DIR = Path.home() / "development" / "original-douay-rheims" / "bible" / "raw"
OUTPUT_FILE = Path("data/translations/dra.json")

# Maps ODR filenames (without .json) -> (canonical_book_number, display_name)
BOOK_MAP = {
    "genesis": (1, "Genesis"),
    "exodus": (2, "Exodus"),
    "leviticus": (3, "Leviticus"),
    "numbers": (4, "Numbers"),
    "deuteronomy": (5, "Deuteronomy"),
    "josue": (6, "Joshua (Josue)"),
    "judges": (7, "Judges"),
    "ruth": (8, "Ruth"),
    "1-kings": (9, "1 Samuel (1 Kings)"),
    "2-kings": (10, "2 Samuel (2 Kings)"),
    "3-kings": (11, "1 Kings (3 Kings)"),
    "4-kings": (12, "2 Kings (4 Kings)"),
    "1-paralipomenon": (13, "1 Chronicles"),
    "2-paralipomenon": (14, "2 Chronicles"),
    "1-esdras": (15, "Ezra (1 Esdras)"),
    "2-esdras": (16, "Nehemiah (2 Esdras)"),
    "tobias": (17, "Tobit (Tobias)"),
    "judith": (18, "Judith"),
    "esther": (19, "Esther"),
    "1-machabees": (20, "1 Maccabees"),
    "2-machabees": (21, "2 Maccabees"),
    "job": (22, "Job"),
    "psalms": (23, "Psalms"),
    "proverbs": (24, "Proverbs"),
    "ecclesiastes": (25, "Ecclesiastes"),
    "canticle-of-canticles": (26, "Song of Songs"),
    "wisdom": (27, "Wisdom"),
    "ecclesiasticus": (28, "Sirach (Ecclesiasticus)"),
    "isaie": (29, "Isaiah"),
    "jeremie": (30, "Jeremiah"),
    "lamentations": (31, "Lamentations"),
    "baruch": (32, "Baruch"),
    "ezechiel": (33, "Ezekiel"),
    "daniel": (34, "Daniel"),
    "osee": (35, "Hosea"),
    "joel": (36, "Joel"),
    "amos": (37, "Amos"),
    "abdias": (38, "Obadiah"),
    "jonas": (39, "Jonah"),
    "micheas": (40, "Micah"),
    "nahum": (41, "Nahum"),
    "habacuc": (42, "Habakkuk"),
    "sophonias": (43, "Zephaniah"),
    "aggeus": (44, "Haggai"),
    "zacharias": (45, "Zechariah"),
    "malachie": (46, "Malachi"),
    "matthew": (47, "Matthew"),
    "mark": (48, "Mark"),
    "luke": (49, "Luke"),
    "john": (50, "John"),
    "acts": (51, "Acts"),
    "romans": (52, "Romans"),
    "1-corinthians": (53, "1 Corinthians"),
    "2-corinthians": (54, "2 Corinthians"),
    "galatians": (55, "Galatians"),
    "ephesians": (56, "Ephesians"),
    "philippians": (57, "Philippians"),
    "colossians": (58, "Colossians"),
    "1-thessalonians": (59, "1 Thessalonians"),
    "2-thessalonians": (60, "2 Thessalonians"),
    "1-timothy": (61, "1 Timothy"),
    "2-timothy": (62, "2 Timothy"),
    "titus": (63, "Titus"),
    "philemon": (64, "Philemon"),
    "hebrews": (65, "Hebrews"),
    "james": (66, "James"),
    "1-peter": (67, "1 Peter"),
    "2-peter": (68, "2 Peter"),
    "1-john": (69, "1 John"),
    "2-john": (70, "2 John"),
    "3-john": (71, "3 John"),
    "jude": (72, "Jude"),
    "apocalypse": (73, "Revelation (Apocalypse)"),
}

def main():
    books = []
    total_verses = 0

    for slug, (book_num, display_name) in sorted(BOOK_MAP.items(), key=lambda x: x[1][0]):
        path = SOURCE_DIR / f"{slug}.json"
        if not path.exists():
            print(f"Missing: {path}")
            continue

        data = json.loads(path.read_text(encoding="utf-8"))
        chapters_out = {}

        for ch_obj in data.get("chapters", []):
            ch_num = int(ch_obj["chapter"])
            verses_out = []
            for v_obj in ch_obj.get("verses", []):
                v_num = int(v_obj["verse"])
                cid = (book_num * 1_000_000) + (ch_num * 1_000) + v_num
                verses_out.append({
                    "v": v_num,
                    "id": cid,
                    "text": v_obj.get("text", "").strip(),
                })
                total_verses += 1
            chapters_out[str(ch_num)] = verses_out

        books.append({
            "book_number": book_num,
            "book_name": display_name,
            "chapters": chapters_out,
        })

    payload = {
        "code": "ODR",
        "name": "Original Douay-Rheims (1609/1582)",
        "books": books,
    }

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    # Compact separators keep the JSON smaller and faster to load on GitHub Pages
    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_mb = OUTPUT_FILE.stat().st_size / (1024 * 1024)
    print(f"Done! Wrote {len(books)} books, {total_verses} verses ({size_mb:.2f} MB) to {OUTPUT_FILE}")

if __name__ == "__main__":
    main()
