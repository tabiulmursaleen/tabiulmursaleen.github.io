#!/usr/bin/env python3
"""Refresh the three public RSS feeds used by the homepage headline panel."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "news-headlines.json"
USER_AGENT = "TMN-School-Homepage-News/1.0 (+https://tabiulmursaleen.github.io/)"
SOURCES = [
    {
        "id": "daily-campus",
        "name": "দ্য ডেইলি ক্যাম্পাস",
        "url": "https://thedailycampus.com/",
        "domains": {"thedailycampus.com", "www.thedailycampus.com", "english.thedailycampus.com"},
        "fallback_feeds": ["/feed", "/feed/", "/rss", "/rss.xml", "/rss/"],
    },
    {
        "id": "dainik-shiksha",
        "name": "দৈনিক শিক্ষা",
        "url": "https://www.dainikshiksha.com/",
        "domains": {"dainikshiksha.com", "www.dainikshiksha.com"},
        "homepage_article_path": ("bn", "news"),
        "fallback_feeds": ["/feed/", "/feed", "/?feed=rss2", "/rss/", "/rss.xml", "/atom.xml"],
    },
    {
        "id": "shiksha-barta",
        "name": "শিক্ষাবার্তা",
        "url": "https://shikshabarta.com/",
        "domains": {"shikshabarta.com", "www.shikshabarta.com"},
        "fallback_feeds": ["/feed/", "/feed", "/?feed=rss2", "/rss/"],
    },
]


class FeedLinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "link":
            return
        values = {key.lower(): value or "" for key, value in attrs}
        rel = values.get("rel", "").lower().split()
        mime = values.get("type", "").lower()
        href = values.get("href", "")
        if "alternate" in rel and href and ("rss" in mime or "atom" in mime or "xml" in mime):
            self.links.append(href)


class ArticleLinkParser(HTMLParser):
    """Collect readable article links as a fallback when a publisher has no RSS feed."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, str]] = []
        self._href: str | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() == "a":
            values = {key.lower(): value or "" for key, value in attrs}
            self._href = values.get("href") or None
            self._text = []

    def handle_data(self, data: str) -> None:
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "a" and self._href:
            title = re.sub(r"\s+", " ", " ".join(self._text)).strip()
            self.links.append((self._href, title))
            self._href = None
            self._text = []


def request(url: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/atom+xml, application/rss+xml, application/xml, text/xml, text/html;q=0.9"},
    )
    with urllib.request.urlopen(req, timeout=25) as response:
        return response.read(5_000_000)


def discover_feed_urls(source: dict) -> list[str]:
    urls: list[str] = []
    try:
        page = request(source["url"]).decode("utf-8", errors="replace")
        parser = FeedLinkParser()
        parser.feed(page)
        urls.extend(urllib.parse.urljoin(source["url"], item) for item in parser.links)
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        print(f"Could not inspect {source['name']} homepage: {exc}")
    urls.extend(urllib.parse.urljoin(source["url"], path) for path in source["fallback_feeds"])
    return list(dict.fromkeys(urls))


def child_text(element: ET.Element, names: tuple[str, ...]) -> str:
    for child in list(element):
        tag = child.tag.rsplit("}", 1)[-1].lower()
        if tag in names:
            return "".join(child.itertext()).strip()
    return ""


def article_link(element: ET.Element) -> str:
    for child in list(element):
        if child.tag.rsplit("}", 1)[-1].lower() != "link":
            continue
        href = child.attrib.get("href")
        if href:
            return href.strip()
        if child.text:
            return child.text.strip()
    return child_text(element, ("guid", "id"))


def parse_feed(payload: bytes, source: dict) -> list[dict]:
    root = ET.fromstring(payload)
    records = [element for element in root.iter() if element.tag.rsplit("}", 1)[-1].lower() in {"item", "entry"}]
    output: list[dict] = []
    seen: set[str] = set()
    for record in records:
        title = re.sub(r"\s+", " ", child_text(record, ("title",)))
        raw_link = article_link(record)
        if not title or not raw_link:
            continue
        href = urllib.parse.urljoin(source["url"], raw_link)
        parsed = urllib.parse.urlparse(href)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in source["domains"]:
            continue
        href = parsed._replace(scheme="https").geturl()
        if href in seen:
            continue
        seen.add(href)
        output.append({"title": title, "url": href})
        if len(output) == 5:
            break
    return output


def parse_homepage(payload: bytes, source: dict) -> list[dict]:
    parser = ArticleLinkParser()
    parser.feed(payload.decode("utf-8", errors="replace"))
    ignored_path_parts = {
        "about", "author", "category", "contact", "login", "page", "privacy", "section",
        "search", "tag", "terms", "video", "photo", "gallery", "archive",
    }
    output: list[dict] = []
    seen: set[str] = set()
    for raw_link, title in parser.links:
        if len(title) < 12:
            continue
        href = urllib.parse.urljoin(source["url"], raw_link)
        parsed = urllib.parse.urlparse(href)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in source["domains"]:
            continue
        href = parsed._replace(scheme="https").geturl()
        parts = [part.lower() for part in parsed.path.split("/") if part]
        if len(parts) < 2 or any(part in ignored_path_parts for part in parts):
            continue
        # Daily Campus articles use /<category>/<numeric-article-id>; a section
        # landing page such as /section/technical/114 must never become a headline.
        if source["id"] == "daily-campus" and not parts[-1].isdigit():
            continue
        expected_path = source.get("homepage_article_path")
        if expected_path and tuple(parts[:len(expected_path)]) != expected_path:
            continue
        if source["id"] == "dainik-shiksha" and not re.search(r"-\d+$", parts[-1]):
            continue
        if href in seen:
            continue
        seen.add(href)
        output.append({"title": title, "url": href})
        if len(output) == 5:
            break
    return output


def parse_embedded_json_parse(page: str, marker: str) -> dict:
    """Decode a JSON string embedded in a JavaScript JSON.parse('...') call."""
    marker_at = page.find(marker)
    if marker_at < 0:
        raise ValueError("embedded JSON.parse payload was not found")

    index = marker_at + len(marker)
    decoded: list[str] = []
    escapes = {"b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t", "v": "\v", "0": "\0"}
    while index < len(page):
        char = page[index]
        index += 1
        if char == "'":
            return json.loads("".join(decoded))
        if char != "\\":
            decoded.append(char)
            continue
        if index >= len(page):
            break
        escaped = page[index]
        index += 1
        if escaped == "u" and index + 4 <= len(page):
            decoded.append(chr(int(page[index:index + 4], 16)))
            index += 4
        elif escaped == "x" and index + 2 <= len(page):
            decoded.append(chr(int(page[index:index + 2], 16)))
            index += 2
        elif escaped in "\r\n":
            if escaped == "\r" and index < len(page) and page[index] == "\n":
                index += 1
        else:
            decoded.append(escapes.get(escaped, escaped))
    raise ValueError("embedded JSON.parse payload was not terminated")


def parse_dainik_shiksha_homepage(payload: bytes, source: dict) -> list[dict]:
    """Read the homepage's window.page data; its stories are not server-rendered as anchors."""
    page = payload.decode("utf-8", errors="replace")
    data = parse_embedded_json_parse(page, "window.page = JSON.parse('")
    output: list[dict] = []
    seen: set[str] = set()
    lead_keys = sorted(
        (key for key in data if re.fullmatch(r"lead\d+", key)),
        key=lambda key: int(key[4:]),
    )
    for key in lead_keys:
        records = data.get(key)
        if not isinstance(records, list):
            continue
        for record in records:
            if not isinstance(record, dict):
                continue
            title = re.sub(r"\s+", " ", str(record.get("title") or "")).strip()
            raw_link = str(record.get("url") or "").strip()
            if len(title) < 12 or not raw_link:
                continue
            href = urllib.parse.urljoin(source["url"], raw_link)
            parsed = urllib.parse.urlparse(href)
            if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in source["domains"]:
                continue
            parts = [part.lower() for part in parsed.path.split("/") if part]
            if len(parts) < 3 or tuple(parts[:2]) != ("bn", "news") or not re.search(r"-\d+$", parts[-1]):
                continue
            href = parsed._replace(scheme="https").geturl()
            if href in seen:
                continue
            seen.add(href)
            output.append({"title": title, "url": href})
            if len(output) == 5:
                return output
    return output


def fetch_source(source: dict) -> list[dict]:
    failures: list[str] = []
    # The Daily Campus homepage is the requested source; its generic RSS may
    # point to a section/category feed, so prefer the homepage's lead stories.
    if source["id"] == "daily-campus":
        try:
            headlines = parse_homepage(request(source["url"]), source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage")
                return headlines
            failures.append("homepage: no article links found")
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            failures.append(f"homepage: {exc}")
    if source["id"] == "dainik-shiksha":
        try:
            headlines = parse_dainik_shiksha_homepage(request(source["url"]), source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage")
                return headlines
            failures.append("homepage: no embedded article records found")
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            failures.append(f"homepage: {exc}")
    for feed_url in discover_feed_urls(source):
        try:
            parsed = parse_feed(request(feed_url), source)
            if parsed:
                print(f"Loaded {len(parsed)} headlines for {source['name']} from {feed_url}")
                return parsed
            failures.append(f"{feed_url}: no entries")
        except (urllib.error.URLError, TimeoutError, ET.ParseError, ValueError) as exc:
            failures.append(f"{feed_url}: {exc}")
    try:
        headlines = parse_homepage(request(source["url"]), source)
        if headlines:
            print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage links")
            return headlines
        failures.append("homepage: no article links found")
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        failures.append(f"homepage: {exc}")
    raise RuntimeError(f"No usable feed for {source['name']}: {'; '.join(failures[-4:])}")


def main() -> None:
    previous = {}
    previous_document = {}
    if OUTPUT.exists():
        try:
            previous_document = json.loads(OUTPUT.read_text(encoding="utf-8"))
            previous = {source.get("id"): source for source in previous_document.get("sources", [])}
        except (OSError, json.JSONDecodeError, AttributeError):
            previous = {}
            previous_document = {}

    result_sources = []
    failures = []
    for source in SOURCES:
        prior = previous.get(source["id"], {})
        try:
            items = fetch_source(source)
        except Exception as exc:  # Keep last good headlines if one publisher is temporarily unavailable.
            print(f"Feed refresh failed for {source['name']}: {exc}")
            failures.append(source["id"])
            items = prior.get("items", [])[:5]
        result_sources.append({
            "id": source["id"],
            "name": source["name"],
            "url": source["url"],
            "items": items,
        })

    if failures and not any(source["items"] for source in result_sources):
        raise RuntimeError("All headline feeds failed and no cached headlines are available")

    unchanged = result_sources == previous_document.get("sources")
    previous_updated_at = previous_document.get("updatedAt")
    document = {
        "updatedAt": previous_updated_at if unchanged and previous_updated_at else datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sources": result_sources,
    }
    OUTPUT.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
