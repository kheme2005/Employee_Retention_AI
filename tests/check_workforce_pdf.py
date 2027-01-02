"""Check the Workforce PDF against its benchmark request. Requires pypdf."""
import json
from pathlib import Path
import sys

from pypdf import PdfReader


def verify(filename):
    rows = json.loads(filename.with_suffix(".json").read_text(encoding="utf-8"))
    assert len(rows) == 1471 and len({row[0] for row in rows[1:]}) == 1470
    assert all(len(row) == 6 for row in rows)
    pdf = PdfReader(filename, strict=True)
    header = " ".join(rows[0])
    next_row = 1
    for number, page in enumerate(pdf.pages, 1):
        assert page.mediabox.width > page.mediabox.height
        text = " ".join(page.extract_text().split())
        assert f"Page {number} " in text, number
        if number == 1:
            assert "Benchmark profiles 1470" in text
        assert text.count(header) == 1, number
        body = text.partition(header)[2].strip()
        assert body, number
        while body:
            expected = " ".join(map(str, rows[next_row]))
            assert body == expected or body.startswith(expected + " "), (number, next_row)
            body = body[len(expected):].lstrip()
            next_row += 1
    assert next_row == len(rows)
    print(f"{len(pdf.pages)} numbered landscape pages, repeated headers, 1470 intact rows, all 8820 fields match")


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
