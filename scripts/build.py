#!/usr/bin/env python3
"""Build the data files the website reads.

Events (content/events/*.json) and the home page slideshow
(content/slideshow.json) are edited with Pages CMS. This script turns them into:

  data/events.json      every event, sorted by date, for the site's JavaScript
  data/slideshow.json   photos for the home page slideshow
  data/ics/<id>.ics     an "add to calendar" file for each event
  calendar.ics          a calendar feed families can subscribe to
  images/thumbs/...     small copies of event photos for the galleries

With --shrink (the GitHub workflow uses it), photos in images/uploads wider or
taller than 1920px are resized in place, and photo metadata, including GPS
location, is removed.

Photo steps need Pillow (pip install pillow). Without it, the data files are
still built and the galleries use the full-size photos.

Preview locally:  python3 scripts/build.py   (then open the site with Live Server)
"""

import argparse
import datetime as dt
import json
import os
import re
import shutil
import sys
from pathlib import Path
from urllib.parse import urlencode

try:
    from PIL import Image, ImageOps
except ImportError:
    Image = None

ROOT = Path(__file__).resolve().parent.parent
EVENTS_DIR = ROOT / "content" / "events"
SLIDESHOW_FILE = ROOT / "content" / "slideshow.json"
UPLOADS = ROOT / "images" / "uploads"
THUMBS = ROOT / "images" / "thumbs"
DATA = ROOT / "data"
ICS_DIR = DATA / "ics"
FEED = ROOT / "calendar.ics"

TROOP = "Troop 40"
CAL_NAME = "Troop 40 Rockville Centre"
TZID = "America/New_York"
MAX_PHOTO = 1920   # longest side of photos on the site, in pixels
THUMB = 640        # longest side of gallery thumbnails
PHOTO_EXTS = {".jpg", ".jpeg", ".png", ".webp"}

IN_CI = os.environ.get("GITHUB_ACTIONS") == "true"


def warn(msg):
    print(f"::warning::{msg}" if IN_CI else f"WARNING: {msg}", file=sys.stderr)


# ---------- reading content ----------

def parse_date(value):
    if not value:
        return None
    try:
        return dt.date.fromisoformat(str(value).strip()[:10])
    except ValueError:
        return None


def parse_time(value):
    """Accept "19:00" (what the CMS saves) or "7:00 PM"."""
    if not value:
        return None
    m = re.fullmatch(r"\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*", str(value))
    if not m:
        return None
    hour, minute, ampm = int(m.group(1)), int(m.group(2)), m.group(3)
    if ampm:
        hour = hour % 12 + (12 if ampm.lower() == "pm" else 0)
    if hour > 23 or minute > 59:
        return None
    return dt.time(hour, minute)


def slugify(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "event"


def site_path(path):
    """CMS paths look like /images/uploads/x.jpg. The site lives in a
    subfolder on GitHub Pages (/troop40/), so make them relative."""
    path = str(path or "").strip()
    if re.match(r"^https?://", path):
        return path
    return path.lstrip("/")


def photo_list(value):
    items = value if isinstance(value, list) else ([value] if value else [])
    photos = []
    for item in items:
        if isinstance(item, dict):  # tolerate {image: ...} style entries
            item = item.get("image") or item.get("src") or ""
        path = site_path(item)
        if not path:
            continue
        if not path.startswith("http") and not (ROOT / path).is_file():
            warn(f"Photo not found, skipping: {path}")
            continue
        photos.append(path)
    return photos


def load_events():
    events, seen = [], set()
    for file in sorted(EVENTS_DIR.glob("*.json")):
        try:
            raw = json.loads(file.read_text(encoding="utf-8"))
        except (ValueError, OSError) as err:
            warn(f"Could not read {file.name}: {err}")
            continue
        title = str(raw.get("title") or "").strip()
        start = parse_date(raw.get("date"))
        if not title or not start:
            warn(f"Skipping {file.name}: it needs an event name and a date.")
            continue
        end = parse_date(raw.get("end_date"))
        if end and end < start:
            warn(f"{file.name}: last day is before the first day; ignoring it.")
            end = None
        if end == start:
            end = None

        event_id = slugify(file.stem)
        while event_id in seen:
            event_id += "-x"
        seen.add(event_id)

        events.append({
            "id": event_id,
            "title": title,
            "category": str(raw.get("category") or "").strip(),
            "start": start,
            "end": end,
            "start_time": parse_time(raw.get("start_time")),
            "end_time": parse_time(raw.get("end_time")),
            "location": str(raw.get("location") or "").strip(),
            "details": str(raw.get("details") or "").strip(),
            "recap": str(raw.get("recap") or "").strip(),
            "photos": photo_list(raw.get("photos")),
        })
    events.sort(key=lambda e: (e["start"], e["start_time"] or dt.time(0), e["title"]))
    return events


def load_slideshow():
    if not SLIDESHOW_FILE.is_file():
        return []
    try:
        raw = json.loads(SLIDESHOW_FILE.read_text(encoding="utf-8"))
    except ValueError as err:
        warn(f"Could not read slideshow.json: {err}")
        return []
    return photo_list(raw.get("photos") if isinstance(raw, dict) else raw)


# ---------- times and calendar files ----------

def span(ev):
    """("allday", first_date, day_after_last) or ("timed", start_dt, end_dt)."""
    last = ev["end"] or ev["start"]
    if not ev["start_time"]:
        return "allday", ev["start"], last + dt.timedelta(days=1)
    begin = dt.datetime.combine(ev["start"], ev["start_time"])
    if ev["end_time"]:
        finish = dt.datetime.combine(last, ev["end_time"])
        if finish <= begin:
            finish = begin + dt.timedelta(hours=1)
    elif ev["end"]:
        finish = dt.datetime.combine(last + dt.timedelta(days=1), dt.time(0))
    else:
        finish = begin + dt.timedelta(hours=1)
    return "timed", begin, finish


def fmt_time(t):
    return f"{(t.hour - 1) % 12 + 1}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def time_label(ev):
    if not ev["start_time"]:
        return ""
    if ev["end_time"]:
        return f"{fmt_time(ev['start_time'])} – {fmt_time(ev['end_time'])}"
    return fmt_time(ev["start_time"])


def google_link(ev):
    kind, a, b = span(ev)
    if kind == "allday":
        dates = f"{a:%Y%m%d}/{b:%Y%m%d}"
    else:
        dates = f"{a:%Y%m%dT%H%M%S}/{b:%Y%m%dT%H%M%S}"
    params = {"action": "TEMPLATE", "text": f"{TROOP}: {ev['title']}", "dates": dates}
    if kind == "timed":
        params["ctz"] = TZID
    if ev["details"]:
        params["details"] = ev["details"][:1500]
    if ev["location"]:
        params["location"] = ev["location"]
    return "https://calendar.google.com/calendar/render?" + urlencode(params)


def ics_text(value):
    return (value.replace("\\", "\\\\").replace(";", "\\;")
            .replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n"))


def ics_fold(line):
    """Calendar lines may be at most 75 bytes; longer ones continue on the next line."""
    parts, current, size = [], "", 0
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > 75:
            parts.append(current)
            current, size = " " + ch, 1 + n
        else:
            current, size = current + ch, size + n
    parts.append(current)
    return "\r\n".join(parts)


VTIMEZONE = [
    "BEGIN:VTIMEZONE", f"TZID:{TZID}",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "TZNAME:EDT",
    "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "TZNAME:EST",
    "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
    "END:VTIMEZONE",
]


def vevent(ev, stamp):
    kind, a, b = span(ev)
    lines = ["BEGIN:VEVENT", f"UID:{ev['id']}@troop40-rvc", f"DTSTAMP:{stamp}"]
    if kind == "allday":
        lines += [f"DTSTART;VALUE=DATE:{a:%Y%m%d}", f"DTEND;VALUE=DATE:{b:%Y%m%d}"]
    else:
        lines += [f"DTSTART;TZID={TZID}:{a:%Y%m%dT%H%M%S}",
                  f"DTEND;TZID={TZID}:{b:%Y%m%dT%H%M%S}"]
    lines.append(f"SUMMARY:{ics_text(TROOP + ': ' + ev['title'])}")
    if ev["location"]:
        lines.append(f"LOCATION:{ics_text(ev['location'])}")
    if ev["details"]:
        lines.append(f"DESCRIPTION:{ics_text(ev['details'])}")
    if ev["category"]:
        lines.append(f"CATEGORIES:{ics_text(ev['category'])}")
    lines.append("END:VEVENT")
    return lines


def calendar(events, stamp, feed=True):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Troop 40 Rockville Centre//Website//EN",
             "CALSCALE:GREGORIAN", "METHOD:PUBLISH"]
    if feed:  # only the subscribable feed names itself and asks to be refreshed
        lines += [f"X-WR-CALNAME:{CAL_NAME}", f"X-WR-TIMEZONE:{TZID}",
                  "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"]
    lines += VTIMEZONE
    for ev in events:
        lines += vevent(ev, stamp)
    lines.append("END:VCALENDAR")
    return "\r\n".join(ics_fold(line) for line in lines) + "\r\n"


# ---------- photos ----------

def open_photo(path):
    im = Image.open(path)
    if getattr(im, "is_animated", False):
        im.close()
        return None
    return im


def save_photo(im, path, fmt, icc):
    extra = {"icc_profile": icc} if icc else {}
    if fmt == "JPEG":
        if im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        im.save(path, "JPEG", quality=82, optimize=True, progressive=True, **extra)
    elif fmt == "WEBP":
        im.save(path, "WEBP", quality=82, **extra)
    else:
        im.save(path, "PNG", optimize=True, **extra)


def shrink_uploads():
    """Resize big photos and strip metadata (GPS location, camera info) in place."""
    changed = 0
    for path in sorted(UPLOADS.rglob("*")):
        if path.suffix.lower() not in PHOTO_EXTS or not path.is_file():
            continue
        try:
            src = open_photo(path)
            if src is None:
                continue
            with src:
                fmt, icc = src.format, src.info.get("icc_profile")
                has_meta = len(src.getexif()) > 0 or "xmp" in src.info or "XML:com.adobe.xmp" in src.info
                if max(src.size) <= MAX_PHOTO and not has_meta:
                    continue
                im = ImageOps.exif_transpose(src)
                im.load()
            im.thumbnail((MAX_PHOTO, MAX_PHOTO), Image.LANCZOS)
            save_photo(im, path, fmt, icc)
            changed += 1
            print(f"Shrank {path.relative_to(ROOT)} -> {im.size[0]}x{im.size[1]}")
        except Exception as err:  # a broken upload should not stop the site
            warn(f"Could not process {path.relative_to(ROOT)}: {err}")
    return changed


def make_thumb(rel_path):
    """Return the site path of a small copy of a photo, or the photo itself."""
    if Image is None or rel_path.startswith("http"):
        return rel_path
    src_path = ROOT / rel_path
    try:
        inner = src_path.relative_to(UPLOADS)
    except ValueError:
        return rel_path
    out = THUMBS / inner
    if out.is_file() and out.stat().st_mtime >= src_path.stat().st_mtime:
        return out.relative_to(ROOT).as_posix()
    try:
        src = open_photo(src_path)
        if src is None:
            return rel_path
        with src:
            fmt, icc = src.format, src.info.get("icc_profile")
            src.draft("RGB", (THUMB * 2, THUMB * 2))
            im = ImageOps.exif_transpose(src)
            im.load()
        im.thumbnail((THUMB, THUMB), Image.LANCZOS)
        out.parent.mkdir(parents=True, exist_ok=True)
        save_photo(im, out, fmt, icc)
        return out.relative_to(ROOT).as_posix()
    except Exception as err:
        warn(f"Could not make a thumbnail for {rel_path}: {err}")
        return rel_path


# ---------- main ----------

def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--shrink", action="store_true",
                        help="resize big uploaded photos in place and strip their metadata")
    args = parser.parse_args()

    if Image is None:
        msg = "Pillow is not installed, so photos are not resized and galleries use full-size photos."
        if args.shrink:
            sys.exit("--shrink needs Pillow: pip install pillow")
        warn(msg)
    elif args.shrink:
        print(f"{shrink_uploads()} photo(s) resized or cleaned.")

    events = load_events()
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    shutil.rmtree(ICS_DIR, ignore_errors=True)
    ICS_DIR.mkdir(parents=True)
    out = []
    for ev in events:
        ics_path = ICS_DIR / f"{ev['id']}.ics"
        ics_path.write_text(calendar([ev], stamp, feed=False), encoding="utf-8", newline="")
        out.append({
            "id": ev["id"],
            "title": ev["title"],
            "category": ev["category"],
            "date": ev["start"].isoformat(),
            "end_date": ev["end"].isoformat() if ev["end"] else None,
            "time": time_label(ev),
            "location": ev["location"],
            "details": ev["details"],
            "recap": ev["recap"],
            "photos": [{"src": p, "thumb": make_thumb(p)} for p in ev["photos"]],
            "ics": ics_path.relative_to(ROOT).as_posix(),
            "google": google_link(ev),
        })

    (DATA / "events.json").write_text(
        json.dumps({"events": out}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (DATA / "slideshow.json").write_text(
        json.dumps({"photos": load_slideshow()}, indent=2) + "\n", encoding="utf-8")
    FEED.write_text(calendar(events, stamp), encoding="utf-8", newline="")
    print(f"Built {len(out)} event(s), calendar.ics and the slideshow list.")


if __name__ == "__main__":
    main()
