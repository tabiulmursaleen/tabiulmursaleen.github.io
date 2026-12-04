#!/usr/bin/env python3
"""Refresh today's notices from the Directorate and BTEB public notice pages."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "notices-today.json"
USER_AGENT = "TMN-School-Notice-Reader/1.0 (+https://tabiulmursaleen.github.io/)"
TODAY = datetime.now(ZoneInfo("Asia/Dhaka")).date()
BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
EN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
SOURCES = [
    {
        "id": "techedu",
        "name": "কারিগরি শিক্ষা অধিদপ্তর",
        "url": "https://techedu.gov.bd/pages/go-ultimates",
        "attachment_cells": {3},
    },
    {
        "id": "bteb",
        "name": "কারিগরি শিক্ষা বোর্ড",
        "url": "https://bteb.gov.bd/pages/notices",
        "attachment_cells": {2, 3},
    },
]


class TableParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.rows: list[list[dict]] = []
        self.row: list[dict] | None = None
        self.cell: dict | None = None
        self.anchor: dict | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attrs_map = {key.lower(): value or "" for key, value in attrs}
        if tag.lower() == "tr" and self.row is None:
            self.row = []
        elif tag.lower() in {"td", "th"} and self.row is not None:
            self.cell = {"text": [], "links": []}
            self.row.append(self.cell)
        elif tag.lower() == "a" and self.cell is not None:
            self.anchor = {"href": attrs_map.get("href", ""), "text": []}
            self.cell["links"].append(self.anchor)

    def handle_data(self, data: str) -> None:
        if self.cell is not None:
            self.cell["text"].append(data)
        if self.anchor is not None:
            self.anchor["text"].append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "a":
            self.anchor = None
        elif tag.lower() in {"td", "th"}:
            self.cell = None
        elif tag.lower() == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[dict[str, str]] = []
        self.anchor: dict[str, str] | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "a":
            values = {key.lower(): value or "" for key, value in attrs}
            self.anchor = {"url": values.get("href", ""), "text": values.get("title", ""), "rel": values.get("rel", "")}
            self.links.append(self.anchor)

    def handle_data(self, data: str) -> None:
        if self.anchor is not None:
            self.anchor["text"] = (self.anchor["text"] + " " + data).strip()

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "a":
            self.anchor = None


def clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def fetch(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*;q=0.8"})
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read()
        charset = response.headers.get_content_charset() or "utf-8"
        return body.decode(charset, errors="replace")


def parse_date(value: str) -> date | None:
    normalized = clean(value).translate(BN_DIGITS)
    match = re.search(r"(?<!\d)(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)", normalized)
    if not match:
        return None
    day, month, year = map(int, match.groups())
    try:
        return date(year, month, day)
    except ValueError:
        return None


def absolute(base: str, url: str) -> str:
    resolved = urllib.parse.urljoin(base, url.strip())
    parsed = urllib.parse.urlparse(resolved)
    if parsed.scheme not in {"http", "https"}:
        return ""
    return resolved


def title_from_row(cells: list[dict]) -> tuple[str, str]:
    if len(cells) < 3:
        return "", ""
    title_cell = cells[1]
    title = clean(" ".join(title_cell["text"]))
    url = ""
    for link in title_cell["links"]:
        if link.get("href"):
            url = link["href"]
            break
    return title, url


def attachment_from_detail(detail_url: str) -> list[dict[str, str]]:
    if not detail_url:
        return []
    try:
        parser = LinkParser()
        parser.feed(fetch(detail_url))
    except (urllib.error.URLError, TimeoutError, ValueError):
        return []

    files: list[dict[str, str]] = []
    for link in parser.links:
        url = absolute(detail_url, link.get("url", ""))
        text = clean(link.get("text", ""))
        path = urllib.parse.urlparse(url).path.lower()
        is_file = bool(re.search(r"\.(pdf|docx?|xlsx?|pptx?|zip|jpg|jpeg|png)(?:$|\?)", path))
        is_download = any(word in text.lower() for word in ("ডাউনলোড", "download", "ফাইল", "file"))
        if url and (is_file or is_download):
            files.append({"url": url, "name": text or Path(urllib.parse.unquote(path)).name or "ফাইল খুলুন"})
    return files


def parse_rows(source: dict, html: str) -> list[dict]:
    parser = TableParser()
    parser.feed(html)
    result: list[dict] = []

    for cells in parser.rows:
        if len(cells) < 5:
            continue
        row_text = [clean(" ".join(cell["text"])) for cell in cells]
        notice_date = next((parsed for text in row_text if (parsed := parse_date(text))), None)
        if notice_date is None:
            continue
        title, detail_path = title_from_row(cells)
        if not title or not detail_path:
            continue
        detail_url = absolute(source["url"], detail_path)
        file_map: dict[str, dict[str, str]] = {}

        for index in source["attachment_cells"]:
            if index >= len(cells):
                continue
            for link in cells[index]["links"]:
                file_url = absolute(source["url"], link.get("href", ""))
                if file_url:
                    label = clean(" ".join(link.get("text", []))) or "ফাইল খুলুন"
                    file_map[file_url] = {"url": file_url, "name": label}

        day_first = notice_date.strftime("%d-%m-%Y")
        result.append({
            "sourceId": source["id"],
            "source": source["name"],
            "title": title,
            "date": notice_date.isoformat(),
            "displayDate": day_first.translate(EN_DIGITS),
            "noticeUrl": detail_url,
            "files": list(file_map.values()),
        })

    return result


def next_page_url(html: str, base_url: str, seen: set[str]) -> str:
    parser = LinkParser()
    parser.feed(html)
    for link in parser.links:
        text = clean(link.get("text", "")).lower()
        rel = link.get("rel", "").lower().split()
        url = absolute(base_url, link.get("url", ""))
        if url and url not in seen and ("next" in rel or "পরবর্তী" in text or text.startswith("next")):
            return url
    return ""


def scrape_source(source: dict) -> list[dict]:
    page_url = source["url"]
    seen = {page_url}
    collected: list[dict] = []
    target_date: date | None = None

    for _ in range(20):
        html = fetch(page_url)
        rows = parse_rows(source, html)
        dates = [date.fromisoformat(item["date"]) for item in rows]
        if not dates:
            break
        if target_date is None:
            target_date = TODAY if TODAY in dates else max(dates)
        collected.extend(item for item in rows if item["date"] == target_date.isoformat())
        if min(dates) < target_date:
            break
        following = next_page_url(html, page_url, seen)
        if not following:
            break
        page_url = following
        seen.add(page_url)

    for item in collected:
        for file in attachment_from_detail(item["noticeUrl"]):
            if all(existing["url"] != file["url"] for existing in item["files"]):
                item["files"].append(file)
    return collected


def main() -> None:
    notices: list[dict] = []
    failures: list[str] = []
    for source in SOURCES:
        try:
            source_notices = scrape_source(source)
            if source_notices:
                notices.extend(source_notices)
            else:
                print(f"Warning: no dated notice rows parsed for {source['id']}.")
        except Exception as error:
            failures.append(f"{source['id']}: {error}")

    previous: dict = {}
    if OUTPUT.exists():
        try:
            previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            previous = {}
    if len(failures) == len(SOURCES):
        print("Both notice sources failed; keeping the last successful cache.")
        for failure in failures:
            print(f"Warning: {failure}")
        return
    # Each source chooses its own newest available date (today when present,
    # otherwise that source's latest published date). Keep both sources in the
    # combined list even when their newest dates differ.
    selected_date = max((item["date"] for item in notices), default=TODAY.isoformat())

    if previous.get("date") == selected_date and previous.get("notices") == notices:
        print(f"No notice changes for {selected_date}.")
        return

    payload = {
        "date": selected_date,
        "updatedAt": datetime.now(ZoneInfo("Asia/Dhaka")).isoformat(timespec="seconds"),
        "notices": notices,
    }
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(notices)} notices for {selected_date}.")
    for failure in failures:
        print(f"Warning: {failure}")


if __name__ == "__main__":
    main()
