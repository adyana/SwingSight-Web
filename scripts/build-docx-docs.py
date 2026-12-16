#!/usr/bin/env python3
"""Build DOCX twin documents from the Markdown twins.

Generates, with embedded screenshots:
  - docs/SwingSight-Web_Validation_Report_2026-12-15.docx
      from docs/VALIDATION-2026-12-15.md
  - docs/SwingSight-Web_User_Manual.docx
      from USER_MANUAL.md

Requires: python3-docx (`pip install python3-docx` / `python3 -c "import docx"`).
Usage:  python3 scripts/build-docx-docs.py
A small Markdown subset is supported: headings, paragraphs, bold/italic/code,
bullets, numbered lists, pipe tables, blockquotes, fenced code, images, rules.
"""
import re
import sys
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt

REPO = Path(__file__).resolve().parent.parent

BOLD_RE = re.compile(r"\*\*(.+?)\*\*")
ITALIC_RE = re.compile(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)")
CODE_RE = re.compile(r"`([^`]+)`")
LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")
IMAGE_RE = re.compile(r"^!\[([^\]]*)\]\(([^)]+)\)\s*$")
TOKEN_RE = re.compile(r"(\*\*.+?\*\*|`[^`]+`|\*[^*]+?\]\(.+?\)|\*[^*]+?\*|\[[^\]]+\]\([^)]+\))")


def add_inline(paragraph, text: str) -> None:
    """Add runs with basic **bold**, *italic*, `code`, [link](url) support."""
    pos = 0
    for m in TOKEN_RE.finditer(text):
        if m.start() > pos:
            paragraph.add_run(text[pos:m.start()])
        tok = m.group(0)
        if tok.startswith("**"):
            paragraph.add_run(tok[2:-2]).bold = True
        elif tok.startswith("`"):
            run = paragraph.add_run(tok[1:-1])
            run.font.name = "Consolas"
            run.font.size = Pt(9.5)
        elif tok.startswith("["):
            lm = LINK_RE.match(tok)
            label, url = lm.group(1), lm.group(2)
            run = paragraph.add_run(f"{label} ({url})" if not url.startswith("#") else label)
            run.font.color.rgb = None
        elif tok.startswith("*"):
            paragraph.add_run(tok[1:-1]).italic = True
        pos = m.end()
    if pos < len(text):
        paragraph.add_run(text[pos:])


def is_table_separator(line: str) -> bool:
    return bool(re.match(r"^\s*\|?[\s:|-]+\|?\s*$", line)) and "-" in line


def split_row(line: str) -> list[str]:
    row = line.strip()
    if row.startswith("|"):
        row = row[1:]
    if row.endswith("|"):
        row = row[:-1]
    return [c.strip() for c in row.split("|")]


def convert(md_path: Path, out_path: Path) -> None:
    base = md_path.parent
    lines = md_path.read_text(encoding="utf-8").split("\n")
    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.7)
        section.right_margin = Inches(0.7)
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)

    i = 0
    first_heading = True
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue
        if stripped == "---":
            i += 1
            continue

        # Fenced code block
        if stripped.startswith("```"):
            i += 1
            code_lines = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            i += 1
            for cl in code_lines:
                p = doc.add_paragraph()
                run = p.add_run(cl if cl else " ")
                run.font.name = "Consolas"
                run.font.size = Pt(9)
            continue

        # Image line
        img = IMAGE_RE.match(stripped)
        if img:
            alt, rel = img.group(1), img.group(2)
            img_path = (base / rel).resolve()
            if img_path.exists():
                p = doc.add_paragraph()
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p.add_run().add_picture(str(img_path), width=Inches(6.3))
                if alt:
                    cap = doc.add_paragraph()
                    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    r = cap.add_run(alt)
                    r.italic = True
                    r.font.size = Pt(9)
                    r.font.color.rgb = None
            i += 1
            continue

        # Headings
        hm = re.match(r"^(#{1,4})\s+(.*)$", stripped)
        if hm:
            level = len(hm.group(1))
            text = hm.group(2)
            if level == 1 and first_heading:
                doc.add_heading(text, level=0)
                first_heading = False
            else:
                doc.add_heading(text, level=min(level, 3))
            i += 1
            continue

        # Pipe table
        if stripped.startswith("|") and i + 1 < len(lines) and is_table_separator(lines[i + 1]):
            header = split_row(stripped)
            rows = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(split_row(lines[i]))
                i += 1
            table = doc.add_table(rows=1, cols=len(header))
            table.style = "Light Grid Accent 1"
            for j, cell_text in enumerate(header):
                cell = table.cell(0, j)
                cell.text = ""
                run = cell.paragraphs[0].add_run(cell_text.replace("**", ""))
                run.bold = True
            for row in rows:
                cells = table.add_row().cells
                for j in range(len(header)):
                    cell_text = row[j] if j < len(row) else ""
                    cell = cells[j]
                    cell.text = ""
                    add_inline(cell.paragraphs[0], cell_text)
            doc.add_paragraph()
            continue

        # Blockquote
        if stripped.startswith(">"):
            p = doc.add_paragraph()
            p.style = doc.styles["Quote"] if "Quote" in [s.name for s in doc.styles] else p.style
            add_inline(p, stripped.lstrip(">").strip())
            i += 1
            continue

        # Bullets
        bm = re.match(r"^[-*]\s+(.*)$", stripped)
        if bm:
            p = doc.add_paragraph(style="List Bullet")
            add_inline(p, bm.group(1))
            i += 1
            continue

        # Numbered list
        nm = re.match(r"^\d+\.\s+(.*)$", stripped)
        if nm:
            p = doc.add_paragraph(style="List Number")
            add_inline(p, nm.group(1))
            i += 1
            continue

        # Paragraph: merge following non-empty continuation lines
        para_lines = [stripped]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if not nxt or nxt.startswith(("#", "-", "*", ">", "|", "```")) or re.match(r"^\d+\.\s", nxt) or IMAGE_RE.match(nxt):
                break
            para_lines.append(nxt)
            i += 1
        p = doc.add_paragraph()
        add_inline(p, " ".join(para_lines))

    doc.save(out_path)
    print(f"wrote {out_path} ({out_path.stat().st_size/1024:.0f} KiB)")


def main() -> int:
    jobs = [
        (REPO / "docs" / "VALIDATION-2026-12-15.md", REPO / "docs" / "SwingSight-Web_Validation_Report_2026-12-15.docx"),
        (REPO / "docs" / "VALIDATION-L1-2026-12-16.md", REPO / "docs" / "SwingSight-Web_Validation_Report_L1_2026-12-16.docx"),
        (REPO / "USER_MANUAL.md", REPO / "docs" / "SwingSight-Web_User_Manual.docx"),
    ]
    for src, dst in jobs:
        if not src.exists():
            print(f"missing: {src}", file=sys.stderr)
            return 1
        convert(src, dst)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
