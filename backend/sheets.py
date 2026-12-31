"""Small in-memory spreadsheets. No user filenames, macros or formulas are opened."""

import base64
import csv
from io import BytesIO, StringIO
import re
from zipfile import ZipFile

from defusedxml.ElementTree import fromstring
from fastapi import HTTPException
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

MAX_ROWS = 2000


def parse(encoded, kind):
    try:
        raw = base64.b64decode(encoded, validate=True)
        if len(raw) > 2_000_000:
            raise HTTPException(413, "Use a file under 2 MB.")
        if kind == "csv":
            source = csv.reader(StringIO(raw.decode("utf-8-sig")), strict=True)
        else:
            with ZipFile(BytesIO(raw)) as archive:
                files = archive.infolist()
                if len(files) > 120 or sum(f.file_size for f in files) > 10_000_000:
                    raise HTTPException(413, "Workbook too large after expansion.")
                if len({f.filename for f in files}) != len(files):
                    raise ValueError()
                for f in files:
                    key = f.filename.lower()
                    if key.endswith(".bin") or "externallinks" in key:
                        raise ValueError()
                    if key.endswith((".xml", ".rels")):
                        root = fromstring(archive.read(f), forbid_dtd=True)
                        for element in root.iter():
                            if (
                                element.tag.split("}")[-1] in ("f", "formula")
                                or element.get("TargetMode") == "External"
                            ):
                                raise HTTPException(422, "Remove formulas and external links.")
            book = load_workbook(BytesIO(raw), read_only=True, keep_links=False)
            if len(book.sheetnames) != 1:
                raise HTTPException(422, "Supply one worksheet per import.")
            sheet = book.active
            sheet.reset_dimensions()
            source = sheet.iter_rows(values_only=True)
        rows = []
        for row in source:
            if len(rows) > MAX_ROWS or len(row) > 48:
                raise HTTPException(413, "Limit the file to 2,000 rows and 48 columns.")
            cells = [str(cell).strip() if cell is not None else "" for cell in row]
            if any(len(v) > 180 or re.search(r"[\x00-\x1f]", v) for v in cells):
                raise ValueError()
            rows.append(cells)
        if len(rows) < 2 or not all(rows[0]) or len(set(rows[0])) != len(rows[0]):
            raise HTTPException(422, "Use unique named columns and at least one employee.")
        return rows
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            422, "Invalid file. Use a plain UTF-8 CSV or a single values-only XLSX sheet."
        ) from None


def safe(value):
    if isinstance(value, str):
        value = re.sub(r"[\x00-\x1f]", " ", value)
        if value.lstrip().startswith(("=", "+", "-", "@", "＝", "＋", "－", "＠")):
            return "'" + value
    return value


def spreadsheet(rows, kind):
    if kind == "csv":
        out = StringIO()
        csv.writer(out, quoting=csv.QUOTE_ALL).writerows([safe(v) for v in row] for row in rows)
        return out.getvalue().encode("utf-8-sig")
    book = Workbook()
    sheet = book.active
    sheet.title = "RetainAI"
    sheet.freeze_panes = "A2"
    for row in rows:
        sheet.append([safe(v) for v in row])
    for i, cell in enumerate(sheet[1], 1):
        cell.fill = PatternFill("solid", fgColor="383B96")
        cell.font = Font(bold=True, color="FFFFFF")
        sheet.column_dimensions[get_column_letter(i)].width = min(
            52, max(17, max(len(str(r[i - 1])) for r in rows) + 3)
        )
    sheet.auto_filter.ref = sheet.dimensions
    out = BytesIO()
    book.save(out)
    return out.getvalue()


def pdf(rows, title, workspace, filters, summary):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import landscape, A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, LongTable, TableStyle, Paragraph, Spacer
    from xml.sax.saxutils import escape
    from datetime import datetime, timezone

    stream = BytesIO()
    doc = SimpleDocTemplate(
        stream,
        pagesize=landscape(A4),
        leftMargin=32,
        rightMargin=32,
        topMargin=56,
        bottomMargin=52,
        title=title,
    )
    styles = getSampleStyleSheet()
    body = styles["BodyText"]
    body.fontSize = 9
    body.leading = 12
    header = body.clone("Heading", textColor=colors.white)

    def banner(canvas, doc):
        canvas.setFillColorRGB(0.24, 0.23, 0.64)
        canvas.setFont("Helvetica-Bold", 14)
        canvas.drawString(38, 554, "RetainAI   /   Workforce intelligence")
        canvas.setFont("Helvetica", 9)
        generated = datetime.now(timezone.utc)
        canvas.drawRightString(802, 554, generated.strftime("%d %b %Y, ") + generated.strftime("%I:%M %p UTC").lstrip("0"))
        canvas.drawString(
            38,
            28,
            "Advisory only. Benchmark estimates cannot establish causation or predict individual outcomes with certainty.",
        )
        canvas.drawRightString(802, 28, f"Page {doc.page}")

    story = [
        Paragraph(escape(title), styles["Heading1"]),
        Paragraph(escape(f"{workspace}   |   {filters}   |   {len(rows) - 1} records"), body),
        Paragraph(escape(summary), body),
        Spacer(1, 14),
    ]
    # Wide reports continue in panels that repeat their identifier.
    for start in range(1, max(2, len(rows[0])), 6):
        panel = [
            [
                Paragraph(escape(str(v)), header if i == 0 else body)
                for v in [r[0], *r[start : start + 6]]
            ]
            for i, r in enumerate(rows)
        ]
        table = LongTable(
            panel, colWidths=[760 / len(panel[0])] * len(panel[0]), repeatRows=1, splitInRow=1
        )
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#383B96")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#EEF2FA")]),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.extend([table, Spacer(1, 12)])
    doc.build(story, onFirstPage=banner, onLaterPages=banner)
    return stream.getvalue()
