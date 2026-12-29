"""Extract factual menu items (name, ingredients, price) from Holzgarten's public Wochenkarte.

Uses only the Python standard library. Respects robots.txt and fetches the single
allowed page once per run with an identifying User-Agent. No images, layout, logo,
or creative prose are copied -- only the factual dish data.
"""

import datetime
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request

SOURCE = "https://www.holzgarten.restaurant/wochenkarte"
ROBOTS = "https://www.holzgarten.restaurant/robots.txt"
USER_AGENT = "HomeMenus/1.0 (+https://www.rank-goller.de/tools/menus.html)"
OUTPUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                      "tools", "data", "holzgarten-menu.json")
MAX_BYTES = 1024 * 1024
PRICE_RE = re.compile(r"^(\d+(?:[.,]\d+)?)\s*€$")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = resp.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise RuntimeError("Response too large")
        return data.decode("utf-8", errors="replace")


def robots_allows(url):
    try:
        robots = fetch(ROBOTS)
    except Exception as exc:
        # If robots.txt cannot be read, do not fetch.
        raise RuntimeError("Could not read robots.txt: %s" % exc)
    applies = False
    for raw in robots.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        key, value = [part.strip() for part in line.split(":", 1)]
        key, value = key.lower(), value.lower()
        if key == "user-agent":
            applies = value in ("*", "homemenus/1.0")
        elif key == "disallow" and applies and value:
            path = urllib.request.url2pathname(value)
            if "/wochenkarte".startswith(path):
                return False
    return True


def clean_text(fragment):
    fragment = re.sub(r"<br\s*/?>", "\n", fragment, flags=re.I)
    text = html.unescape(re.sub(r"<[^>]+>", " ", fragment))
    lines = [" ".join(line.replace("\u00ad", "").split()) for line in text.splitlines()]
    return [line for line in lines if line]


def html_blocks(html_text):
    marker = re.compile(r'<div\b[^>]*\bdata-sqsp-text-block-content\b[^>]*>', re.I)
    for match in marker.finditer(html_text):
        pos = match.end()
        depth = 1
        for tag in re.finditer(r"</?div\b[^>]*>", html_text[pos:], re.I):
            depth += -1 if tag.group(0).startswith("</") else 1
            if depth == 0:
                yield html_text[pos:pos + tag.start()]
                break


def parse_block(block):
    title = ""
    items = []
    pending_name = None

    for tag, content in re.findall(r"<(h[12]|p)\b[^>]*>(.*?)</\1>", block, re.S | re.I):
        lines = clean_text(content)
        if not lines:
            continue
        low = tag.lower()
        if low == "h1" and not title:
            title = lines[0]
        elif low == "h2":
            pending_name = " ".join(lines)
        elif low == "p" and pending_name:
            price_match = PRICE_RE.match(lines[-1])
            if price_match:
                items.append({
                    "name": pending_name,
                    "ingredients": " – ".join(lines[:-1]),
                    "price": price_match.group(1) + " €",
                })
                pending_name = None
    return title, items


def parse_menu(page):
    best_title, best_items = "", []
    for block in html_blocks(page):
        title, items = parse_block(block)
        if title and not best_title:
            best_title = title
        if len(items) > len(best_items):
            best_items = items
    return best_title, best_items


def main():
    if not robots_allows(SOURCE):
        print("robots.txt disallows /wochenkarte -- aborting", file=sys.stderr)
        return 1
    page = fetch(SOURCE)
    title, items = parse_menu(page)
    if not items:
        print("No menu items found -- keeping existing data", file=sys.stderr)
        return 1
    payload = {
        "source": SOURCE,
        "updated": datetime.date.today().isoformat(),
        "title": title,
        "items": items,
    }
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("Wrote %d menu items to %s" % (len(items), OUTPUT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
