#!/usr/bin/env python3
"""Extract and chunk the Arabic reference PDFs into data/reference-chunks.json.

Usage:
    python3 -I scripts/ingest_pdf.py a1150n.pdf moarith.pdf > data/reference-chunks.json

NOT YET RUN on the real documents (they were not available in this session).
Run it, then do the quality checks below before trusting any output:

1. Text layer present?  Pages with < MIN_CHARS characters are reported as
   needing OCR. Scanned books (common for older editions of Qadri Pasha)
   have no text layer; use OCR with an Arabic model (e.g. Tesseract `ara`,
   or a vision LLM page by page) and have every OCR'd article proof-read.
2. Logical vs visual order: some PDF producers store Arabic in visual
   (reversed) order. The script flags pages where reversed text scores much
   better against a small Arabic word list; inspect those pages.
3. Presentation forms (U+FB50-U+FEFF) are folded to base letters with NFKC.
4. Chunking: Qadri Pasha's code is written as numbered articles ("مادة N");
   one article = one chunk, which keeps each rule intact and gives a natural
   citation unit (article + page). Pages without article markers (e.g. the
   moarith relationship map) are chunked per page.
"""
import json
import re
import sys
import unicodedata

MIN_CHARS = 40
ARTICLE_RE = re.compile(r"(?:^|\n)\s*(?:ال)?ماد[ةه]\s*[:(]?\s*([0-9٠-٩]+)")
COMMON = {"الميراث", "الوارث", "الورثة", "الاب", "الام", "الابن", "البنت", "الزوج", "الزوجة", "النصف", "الثلث", "السدس", "الربع", "الثمن", "العصبة", "التركة"}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"[ً-ٰٟـ]", "", text)  # harakat, tatweel
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def plain(word: str) -> str:
    return re.sub("[أإآ]", "ا", word).replace("ة", "ه")


def looks_reversed(text: str) -> bool:
    words = text.split()
    if len(words) < 20:
        return False
    common = {plain(w) for w in COMMON}
    fwd = sum(plain(w) in common for w in words)
    rev = sum(plain(w[::-1]) in common for w in words)
    return rev > 2 * max(fwd, 1)


def extract(path):
    import pdfplumber  # available in this environment; pypdf is a fallback

    pages = []
    with pdfplumber.open(path) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            pages.append((i, normalize(page.extract_text() or "")))
    return pages


def chunk(doc, pages):
    chunks, report = [], {"doc": doc, "pages": len(pages), "needs_ocr": [], "maybe_reversed": []}
    current = None
    for page_no, text in pages:
        if len(text) < MIN_CHARS:
            report["needs_ocr"].append(page_no)
            continue
        if looks_reversed(text):
            report["maybe_reversed"].append(page_no)
        marks = list(ARTICLE_RE.finditer(text))
        if not marks:
            if current:  # article continues onto this page
                current["text"] += "\n" + text
            else:
                chunks.append({"chunkId": f"{doc}#p{page_no}", "doc": doc, "page": page_no, "article": None, "heading": None, "text": text})
            continue
        if current and marks[0].start() > 0:
            current["text"] += "\n" + text[: marks[0].start()]
        for j, m in enumerate(marks):
            end = marks[j + 1].start() if j + 1 < len(marks) else len(text)
            num = m.group(1).translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))
            current = {"chunkId": f"{doc}#art{num}", "doc": doc, "page": page_no, "article": int(num), "heading": f"مادة {num}", "text": text[m.start():end].strip()}
            chunks.append(current)
    return chunks, report


def main(paths):
    all_chunks, reports = [], []
    for p in paths:
        doc = p.split("/")[-1]
        chunks, report = chunk(doc, extract(p))
        all_chunks += chunks
        reports.append(report)
    json.dump(all_chunks, sys.stdout, ensure_ascii=False, indent=1)
    print(json.dumps(reports, ensure_ascii=False), file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1:])
