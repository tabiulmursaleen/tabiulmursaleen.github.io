#!/usr/bin/env python3
"""Refresh today's notices from the Directorate and BTEB public notice pages."""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "notices-today.json"
USER_AGENT = "TMN-School-Notice-Reader/1.0 (+https://tabiulmursaleen.github.io/)"
DHAKA = timezone(timedelta(hours=6))
TODAY = datetime.now(DHAKA).date()
BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
EN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
SOURCES = [
    {
        "id": "techedu",
        "name": "কারিগরি শিক্ষা অধিদপ্তর",
        "url": "https://techedu.gov.bd/pages/notices/",
        "attachment_cells": {2},
    },
    {
        "id": "bteb",
        "name": "কারিগরি শিক্ষা বোর্ড",
        "url": "https://bteb.gov.bd/pages/notices",
        "attachment_cells": {2},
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
            self.anchor = {
                "url": values.get("href", ""),
                "text": values.get("title", ""),
                "rel": values.get("rel", ""),
                "label": values.get("aria-label", ""),
                "class": values.get("class", ""),
            }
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
    """Fetch a fresh page, retrying transient source/network failures."""
    parsed = urllib.parse.urlsplit(url)
    query = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    query.append(("_tmn_refresh", str(int(time.time()))))
    fresh_url = urllib.parse.urlunsplit(parsed._replace(query=urllib.parse.urlencode(query)))
    last_error: Exception | None = None
    for attempt in range(3):
        request = urllib.request.Request(
            fresh_url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/html,*/*;q=0.8",
                "Cache-Control": "no-cache",
                "Pragma": "no-cache",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                body = response.read()
                charset = response.headers.get_content_charset() or "utf-8"
                return body.decode(charset, errors="replace")
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            last_error = error
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"failed to fetch {url} after 3 attempts: {last_error}")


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
    # On the government notice tables, the title is plain text and the actual
    # detail link is in the final "কার্যকলাপ / দেখুন" column. Older markup put
    # the link on the title itself, so support both layouts.
    action_links = [link for link in cells[-1]["links"] if "দেখুন" in clean(" ".join(link.get("text", [])))]
    links = list(title_cell["links"]) + action_links
    if not links:
        links = [link for cell in cells[2:] for link in cell["links"]]
    for link in links:
        if link.get("href"):
            url = link["href"]
            break
    return title, url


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
    candidates: list[tuple[int, str]] = []
    for link in parser.links:
        text = clean(" ".join((link.get("text", ""), link.get("label", ""), link.get("class", "")))).lower()
        rel = link.get("rel", "").lower().split()
        url = absolute(base_url, link.get("url", ""))
        if url and url not in seen and ("next" in rel or "পরবর্তী" in text or "next" in text):
            return url

        if not url or url in seen:
            continue
        query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
        page_value = next((values[0] for key, values in query.items()
                           if key.lower() in {"page", "p", "pageno", "page_no", "page_number", "pageindex"}
                           and values and values[0].isdigit()), None)
        if page_value is None:
            continue
        current_query = urllib.parse.parse_qs(urllib.parse.urlparse(base_url).query)
        current_value = next((values[0] for key, values in current_query.items()
                              if key.lower() in {"page", "p", "pageno", "page_no", "page_number", "pageindex"}
                              and values and values[0].isdigit()), "1")
        page_number = int(page_value)
        if page_number > int(current_value):
            candidates.append((page_number, url))
    if candidates:
        return min(candidates)[1]
    return ""


def scrape_source(source: dict) -> list[dict]:
    page_url = source["url"]
    seen = {page_url}
    candidates: list[dict] = []
    discovered_dates: set[str] = set()
    selected_dates: list[str] = []

    for _ in range(20):
        html = fetch(page_url)
        rows = parse_rows(source, html)
        dates = [date.fromisoformat(item["date"]) for item in rows]
        if not dates:
            break
        candidates.extend(rows)
        discovered_dates.update(item["date"] for item in rows)
        selected_dates = sorted(discovered_dates, reverse=True)[:2]
        if len(selected_dates) == 2 and min(dates).isoformat() < selected_dates[-1]:
            break
        following = next_page_url(html, page_url, seen)
        if not following:
            break
        page_url = following
        seen.add(page_url)

    selected = set(selected_dates)
    parsed = [item for item in candidates if item["date"] in selected]
    if not parsed:
        raise RuntimeError("no dated notice rows with titles and links were parsed; source markup may have changed")
    if len(selected_dates) < 2:
        print(f"Warning: found only {len(selected_dates)} publication date(s) for {source['id']}; pagination may not have been followed.")
    return parsed


def main() -> None:
    notices_by_source: dict[str, list[dict]] = {}
    failures: list[str] = []
    previous: dict = {}
    if OUTPUT.exists():
        try:
            previous = json.loads(OUTPUT.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            previous = {}
    if not isinstance(previous, dict):
        previous = {}
    previous_notices = previous.get("notices", [])
    if not isinstance(previous_notices, list):
        previous_notices = []

    for source in SOURCES:
        try:
            source_notices = scrape_source(source)
            notices_by_source[source["id"]] = source_notices
            latest = max(item["date"] for item in source_notices)
            latest_title = next(item["title"] for item in source_notices if item["date"] == latest)
            print(f"OK {source['name']}: {len(source_notices)} notices; latest {latest}: {latest_title}")
        except Exception as error:
            failures.append(f"{source['id']}: {error}")
            notices_by_source[source["id"]] = [
                item for item in previous_notices
                if isinstance(item, dict) and item.get("sourceId") == source["id"]
            ]
            print(f"FAILED {source['name']}: {error}; retaining {len(notices_by_source[source['id']])} cached notices")

    notices = [item for source in SOURCES for item in notices_by_source.get(source["id"], [])]
    notices.sort(key=lambda item: (item.get("date", ""), item.get("title", "")), reverse=True)
    selected_date = max((item["date"] for item in notices), default=TODAY.isoformat())

    payload = {
        "date": selected_date,
        "updatedAt": datetime.now(DHAKA).isoformat(timespec="seconds"),
        "notices": notices,
    }
    changed = previous.get("date") != selected_date or previous.get("notices") != notices
    if changed:
        OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Published cache prepared: {len(notices)} notices across {len(SOURCES)} sources; latest date {selected_date}.")
    else:
        print(f"No notice content changes; cache remains at {previous.get('updatedAt', 'unknown')}.")

    summary = "\n".join([
        "## সরকারি নোটিশ আপডেট",
        f"পরীক্ষার সময়: {datetime.now(DHAK).isoformat(timespec='seconds')}",
        *[
            f"- {source['name']}: {len(notices_by_source.get(source['id'], []))}টি; "
            + ("ব্যর্থ — পুরোনো তথ্য রাখা হয়েছে" if any(item.startswith(source['id'] + ':') for item in failures) else "সফল")
            for source in SOURCES
        ],
        f"প্রকাশযোগ্য ক্যাশ: {'পরিবর্তিত' if changed else 'অপরিবর্তিত'}",
    ]) + "\n"
    print(summary)
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as summary_file:
            summary_file.write(summary)

    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
