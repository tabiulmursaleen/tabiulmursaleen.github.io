#!/usr/bin/env python3
"""Refresh the homepage's three education-news headline sources."""

from __future__ import annotations

import json
import os
import re
from email.utils import parsedate_to_datetime
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "news-headlines.json"
USER_AGENT = "TMN-School-Homepage-News/1.0 (+https://tabiulmursaleen.github.io/)"
DAILY_CAMPUS_HEADLINE_LIMIT = 19
DAILY_CAMPUS_CANDIDATE_LIMIT = 50
DAINIK_SHIKSHA_HEADLINE_LIMIT = 12
OTHER_SOURCE_CANDIDATE_LIMIT = 15
MINIMUM_SOURCE_ITEMS = {
    "daily-campus": DAILY_CAMPUS_HEADLINE_LIMIT,
    "dainik-shiksha": DAINIK_SHIKSHA_HEADLINE_LIMIT,
    "shiksha-barta": 5,
}


def source_headline_limit(source_id: str) -> int:
    if source_id == "daily-campus":
        return DAILY_CAMPUS_HEADLINE_LIMIT
    if source_id == "dainik-shiksha":
        return DAINIK_SHIKSHA_HEADLINE_LIMIT
    return OTHER_SOURCE_CANDIDATE_LIMIT
SOURCES = [
    {
        "id": "daily-campus",
        "name": "দ্য ডেইলি ক্যাম্পাস",
        "url": "https://thedailycampus.com/",
        "latest_url": "https://thedailycampus.com/latest",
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


class DailyCampusLeadParser(HTMLParser):
    """Read the first article link inside section.mt-3's first .col-12."""

    VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: list[str] = []
        self.section_depth: int | None = None
        self.column_depth: int | None = None
        self.first_column_found = False
        self.links: list[tuple[str, str]] = []
        self._href: str | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag = tag.lower()
        depth = len(self.stack) + 1
        values = {key.lower(): value or "" for key, value in attrs}
        classes = set(values.get("class", "").lower().split())
        if self.section_depth is None and tag == "section" and "mt-3" in classes:
            self.section_depth = depth
        elif self.section_depth is not None and not self.first_column_found and tag == "div" and "col-12" in classes:
            self.column_depth = depth
            self.first_column_found = True

        if self.column_depth is not None and tag == "a":
            self._href = values.get("href") or None
            self._text = []
        if tag not in self.VOID_TAGS:
            self.stack.append(tag)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_data(self, data: str) -> None:
        if self._href is not None and self.column_depth is not None:
            self._text.append(data)

    def handle_endtag(self, tag: str) -> None:
        tag = tag.lower()
        if tag == "a" and self._href:
            title = re.sub(r"\s+", " ", " ".join(self._text)).strip()
            if title:
                self.links.append((self._href, title))
            self._href = None
            self._text = []

        match_index = next((index for index in range(len(self.stack) - 1, -1, -1) if self.stack[index] == tag), None)
        if match_index is None:
            return
        depth = match_index + 1
        del self.stack[match_index:]
        if depth == self.column_depth:
            self.column_depth = None
        if depth == self.section_depth:
            self.section_depth = None


class PublishedTimeParser(HTMLParser):
    """Find the article's own publication time from metadata or visible date text."""

    MONTHS = (
        "জানুয়ারি|জানুয়ারি|ফেব্রুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর|"
        "January|February|March|April|May|June|July|August|September|October|November|December"
    )
    DATE_TEXT = re.compile(
        rf"(?<!\d)(?:(?:[0-9০-৯]{{1,2}})\s+(?:{MONTHS})\s+[0-9০-৯]{{4}}|"
        rf"(?:{MONTHS})\s+[0-9০-৯]{{1,2}},?\s+[0-9০-৯]{{4}})[,]?\s+"
        rf"(?:[0-9০-৯]{{1,2}}):[0-9০-৯]{{2}}\s*(?:AM|PM|am|pm|পূর্বাহ্ণ|অপরাহ্ণ)?",
        re.IGNORECASE,
    )
    META_KEYS = {
        "article:published_time", "datepublished", "parsely-pub-date", "pubdate",
        "publication_date", "publish-date", "dc.date.issued",
    }

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.values: list[str] = []
        self.visible_text: list[str] = []
        self.in_time = False
        self.time_text: list[str] = []
        self.in_script = False
        self.script_text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key.lower(): value or "" for key, value in attrs}
        if tag.lower() == "meta":
            key = (values.get("property") or values.get("name") or values.get("itemprop") or "").lower()
            content = values.get("content", "").strip()
            if key in self.META_KEYS and content:
                self.values.append(content)
        elif tag.lower() == "time":
            self.in_time = True
            self.time_text = []
            if values.get("datetime"):
                self.values.append(values["datetime"].strip())
        elif tag.lower() == "script" and values.get("type", "").split(";")[0].strip().lower() == "application/ld+json":
            self.in_script = True
            self.script_text = []

    def handle_data(self, data: str) -> None:
        if self.in_time:
            self.time_text.append(data)
        if self.in_script:
            self.script_text.append(data)
        elif data.strip():
            self.visible_text.append(data.strip())

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "time" and self.in_time:
            value = re.sub(r"\s+", " ", " ".join(self.time_text)).strip()
            if value:
                self.values.append(value)
            self.in_time = False
        if tag.lower() == "script" and self.in_script:
            try:
                structured = json.loads("".join(self.script_text))
                self.values.extend(self._json_dates(structured))
            except (json.JSONDecodeError, TypeError):
                pass
            self.in_script = False

    @classmethod
    def _json_dates(cls, value) -> list[str]:
        found: list[str] = []
        if isinstance(value, dict):
            for key, item in value.items():
                if key.lower() in {"datepublished", "datecreated"} and isinstance(item, str):
                    found.append(item.strip())
                else:
                    found.extend(cls._json_dates(item))
        elif isinstance(value, list):
            for item in value:
                found.extend(cls._json_dates(item))
        return found

    def publication_time(self) -> str | None:
        for value in self.values:
            if re.search(r"[0-9০-৯]{1,2}:[0-9০-৯]{2}", value):
                return value
        visible = re.sub(r"\s+", " ", " ".join(self.visible_text))
        match = self.DATE_TEXT.search(visible)
        if match:
            return match.group(0).strip()
        return next((value for value in self.values if value), None)


def request(url: str, attempts: int = 3, cache_bust: bool = False) -> bytes:
    last_error: Exception | None = None
    for attempt in range(attempts):
        request_url = url
        if cache_bust:
            parsed_url = urllib.parse.urlparse(url)
            query = urllib.parse.parse_qsl(parsed_url.query, keep_blank_values=True)
            query = [(key, value) for key, value in query if key != "_tmn_refresh"]
            query.append(("_tmn_refresh", str(int(time.time() * 1000))))
            request_url = urllib.parse.urlunparse(parsed_url._replace(query=urllib.parse.urlencode(query)))
        req = urllib.request.Request(
            request_url,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/atom+xml, application/rss+xml, application/xml, text/xml, text/html;q=0.9",
                "Cache-Control": "no-cache, no-store, max-age=0",
                "Pragma": "no-cache",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.read(5_000_000)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_error = exc
            if attempt + 1 < attempts:
                delay = 2 ** attempt
                print(f"Request attempt {attempt + 1}/{attempts} failed for {url}: {exc}; retrying in {delay}s")
                time.sleep(delay)
    assert last_error is not None
    raise last_error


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


def is_daily_campus_story(url: str) -> bool:
    """Exclude Daily Campus section/category URLs from headline candidates."""
    parsed = urllib.parse.urlparse(url)
    parts = [part.lower() for part in parsed.path.split("/") if part]
    return (
        (parsed.hostname or "").lower() in SOURCES[0]["domains"]
        and len(parts) >= 2
        and parts[0] != "section"
        and parts[-1].isdigit()
    )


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
        if source["id"] == "daily-campus" and not is_daily_campus_story(href):
            continue
        if href in seen:
            continue
        seen.add(href)
        item = {"title": title, "url": href}
        published_at = child_text(record, ("pubdate", "published", "updated", "issued"))
        if published_at:
            item["publishedAt"] = published_at
        output.append(item)
        if len(output) == source_headline_limit(source["id"]):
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
        if len(output) == source_headline_limit(source["id"]):
            break
    return output


def parse_daily_campus_lead(payload: bytes, source: dict) -> list[dict]:
    parser = DailyCampusLeadParser()
    parser.feed(payload.decode("utf-8", errors="replace"))
    for raw_link, title in parser.links:
        href = urllib.parse.urljoin(source["url"], raw_link)
        parsed = urllib.parse.urlparse(href)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in source["domains"]:
            continue
        href = parsed._replace(scheme="https").geturl()
        if not is_daily_campus_story(href):
            continue
        return [{"title": title, "url": href}]
    return []


def parse_daily_campus_latest(payload: bytes, source: dict) -> list[dict]:
    """Collect homepage article candidates before selecting the 19 newest stories."""
    parser = ArticleLinkParser()
    parser.feed(payload.decode("utf-8", errors="replace"))
    output: list[dict] = []
    seen: set[str] = set()
    for raw_link, title in parser.links:
        title = re.sub(r"\s+", " ", title).strip()
        if len(title) < 12:
            continue
        href = urllib.parse.urljoin(source["url"], raw_link)
        parsed = urllib.parse.urlparse(href)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() not in source["domains"]:
            continue
        href = parsed._replace(scheme="https", query="", fragment="").geturl()
        # Section URLs also end in numeric IDs (for example /section/nonformal/116).
        if not is_daily_campus_story(href):
            continue
        if href in seen:
            continue
        seen.add(href)
        output.append({"title": title, "url": href})
        if len(output) == DAILY_CAMPUS_CANDIDATE_LIMIT:
            break
    return output


def article_publication_time(payload: bytes) -> str | None:
    parser = PublishedTimeParser()
    parser.feed(payload.decode("utf-8", errors="replace"))
    return parser.publication_time()


def add_publication_times(
    items: list[dict],
    previous_items: list[dict],
    limit: int = OTHER_SOURCE_CANDIDATE_LIMIT,
    preserve_order: bool = False,
) -> list[dict]:
    previous_times = {
        item.get("url"): item.get("publishedAt")
        for item in previous_items
        if item.get("url") and item.get("publishedAt")
    }
    output = []
    for item in items:
        enriched = dict(item)
        if not enriched.get("publishedAt"):
            enriched["publishedAt"] = previous_times.get(enriched.get("url"))
        if not enriched.get("publishedAt") and enriched.get("url"):
            try:
                enriched["publishedAt"] = article_publication_time(request(enriched["url"]))
            except (urllib.error.URLError, TimeoutError, ValueError) as exc:
                print(f"Could not read publication time for {enriched['url']}: {exc}")
        if not enriched.get("publishedAt"):
            enriched.pop("publishedAt", None)
        output.append(enriched)

    def timestamp(item: dict) -> float:
        value = str(item.get("publishedAt") or "").strip()
        if not value:
            return float("-inf")
        value = value.translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789"))
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            try:
                parsed = parsedate_to_datetime(value)
            except (TypeError, ValueError, OverflowError):
                return float("-inf")
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.timestamp()

    if not preserve_order:
        output.sort(key=timestamp, reverse=True)
    return output[:limit]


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
            if len(output) == DAINIK_SHIKSHA_HEADLINE_LIMIT:
                return output
    return output


def fetch_source(source: dict) -> list[dict]:
    failures: list[str] = []
    # Daily Campus' first page block contains the 19 links above its Admission Test
    # section. Keep its published order and use /latest only if the homepage fails.
    if source["id"] == "daily-campus":
        try:
            headlines = parse_daily_campus_latest(request(source["url"], cache_bust=True), source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage top stories")
                return headlines
            failures.append("homepage top stories: no article links found")
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            failures.append(f"homepage: {exc}")
        try:
            headlines = parse_daily_campus_latest(request(source["latest_url"], cache_bust=True), source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from latest page fallback")
                return headlines
            failures.append("latest page: no article links found")
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            failures.append(f"latest page: {exc}")
    if source["id"] == "dainik-shiksha":
        try:
            homepage = request(source["url"], cache_bust=True)
            # The homepage's lead blocks mirror the 12 stories between the
            # moving headline strip and the Opinion Poll; Amader Barta is a
            # portal link, not a story, and is excluded by the article filter.
            headlines = parse_dainik_shiksha_homepage(homepage, source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage lead stories")
                return headlines
            # Fall back to article links if the embedded homepage data changes.
            headlines = parse_homepage(homepage, source)
            if headlines:
                print(f"Loaded {len(headlines)} headlines for {source['name']} from homepage links")
                return headlines
            failures.append("homepage: no article links found")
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
    source_statuses: list[tuple[str, str, int, str, str]] = []
    for source in SOURCES:
        prior = previous.get(source["id"], {})
        previous_candidates = prior.get("candidates") or prior.get("items", [])
        if source["id"] == "daily-campus":
            previous_candidates = [
                item for item in previous_candidates
                if is_daily_campus_story(str(item.get("url", "")))
            ][:DAILY_CAMPUS_HEADLINE_LIMIT]
        try:
            limit = source_headline_limit(source["id"])
            candidates = add_publication_times(
                fetch_source(source),
                previous_candidates,
                limit=limit,
                preserve_order=False,
            )
            minimum = MINIMUM_SOURCE_ITEMS[source["id"]]
            if len(candidates) < minimum:
                raise ValueError(
                    f"only {len(candidates)} usable headlines were found; expected at least {minimum}"
                )
            newest = candidates[0] if candidates else {}
            source_statuses.append((
                source["name"], "হালনাগাদ", len(candidates),
                str(newest.get("publishedAt") or "প্রকাশকাল পাওয়া যায়নি"),
                str(newest.get("title") or "শিরোনাম পাওয়া যায়নি"),
            ))
        except Exception as exc:  # Keep last good headlines if one publisher is temporarily unavailable.
            error = f"{type(exc).__name__}: {exc}"
            print(f"Feed refresh failed for {source['name']}: {error}")
            failures.append(source["id"])
            limit = source_headline_limit(source["id"])
            candidates = add_publication_times(
                previous_candidates[:limit],
                previous_candidates,
                limit=limit,
                preserve_order=source["id"] in {"daily-campus", "dainik-shiksha"},
            )
            source_statuses.append((
                source["name"], f"ব্যর্থ · পুরোনো কপি রাখা হয়েছে ({error})", len(candidates),
                str((candidates[0] if candidates else {}).get("publishedAt") or "—"),
                str((candidates[0] if candidates else {}).get("title") or "কোনো পুরোনো শিরোনাম নেই"),
            ))
        result_sources.append({
            "id": source["id"],
            "name": source["name"],
            "url": source["url"],
            "items": candidates[:limit if source["id"] in {"daily-campus", "dainik-shiksha"} else 5],
            "candidates": candidates,
        })

    unchanged = result_sources == previous_document.get("sources")
    previous_updated_at = previous_document.get("updatedAt")
    document = {
        "updatedAt": previous_updated_at if unchanged and previous_updated_at else datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sources": result_sources,
    }
    OUTPUT.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    checked_at = datetime.now().astimezone().isoformat(timespec="seconds")
    summary_lines = [
        "## নিউজ সংগ্রহের যাচাই",
        "",
        f"পরীক্ষার সময়: `{checked_at}`",
        "",
        "| উৎস | অবস্থা | পাওয়া শিরোনাম | সর্বশেষ প্রকাশকাল | সর্বশেষ শিরোনাম |",
        "| --- | --- | ---: | --- | --- |",
    ]
    for name, status, count, published_at, title in source_statuses:
        safe_status = status.replace("|", "\\|")
        safe_title = title.replace("|", "\\|")
        summary_lines.append(f"| {name} | {safe_status} | {count} | {published_at} | {safe_title} |")
    summary_lines.extend(["", f"কনটেন্ট বদলেছে: {'না' if unchanged else 'হ্যাঁ'}"])
    summary = "\n".join(summary_lines) + "\n"
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as summary_file:
            summary_file.write(summary)
    print(summary)

    if failures:
        raise SystemExit(
            "Headline refresh incomplete for: " + ", ".join(failures)
            + ". The last known good cache was retained for failed sources."
        )


if __name__ == "__main__":
    main()
