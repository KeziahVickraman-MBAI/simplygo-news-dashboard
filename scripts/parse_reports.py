#!/usr/bin/env python3
"""Turn the daily report emails in reports/ into data/reports.json.

Each report is a plain-text file named YYYY-MM-DD.txt containing the email
body (a raw copy-paste from Gmail also works; the Gmail chrome is skipped).
Run:  python scripts/parse_reports.py
"""
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REPORTS_DIR = ROOT / "reports"
APPS_FILE = ROOT / "data" / "apps.json"
OUT_FILE = ROOT / "data" / "reports.json"

MONTHS = {}
for i, name in enumerate(["January", "February", "March", "April", "May", "June", "July",
                          "August", "September", "October", "November", "December"], 1):
    MONTHS[name.lower()] = i
    MONTHS[name[:3].lower()] = i
MONTHS["sept"] = 9

DATE_RE = re.compile(r"(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})")
APPROX_RE = re.compile(r"c\.\s*(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})")
ITEM_RE = re.compile(r"^(\d{1,2})\.\s+(.+)$")
FIELD_RE = re.compile(r"^(Date|Link|Summary|SimplyGo|Source)\s*:\s*(.*)$", re.I)
PRE_FIELD_RE = re.compile(r"^(Checked|Coverage)\s*:\s*(.*)$", re.I)
HIGHLIGHT_RE = re.compile(r"^SIMPLYGO HIGHLIGHTS?$", re.I)
TOP_RE = re.compile(r"^TOP\s*\d*$", re.I)
STOP_LINES = {"reply", "reply all", "forward"}


def unwrap(lines):
    return re.sub(r"\s+", " ", " ".join(l.strip() for l in lines)).strip()


def to_iso(m):
    month = MONTHS.get(m.group(2).lower())
    if not month:
        return None
    try:
        return dt.date(int(m.group(3)), month, int(m.group(1))).isoformat()
    except ValueError:
        return None


def parse_date(text):
    """Best sort date for an article: an explicit 'c. DD Mon YYYY' estimate,
    otherwise the last date mentioned (usually the report/statement date)."""
    m = APPROX_RE.search(text or "")
    if m and to_iso(m):
        return to_iso(m), True
    found = [d for d in (to_iso(m) for m in DATE_RE.finditer(text or "")) if d]
    return (found[-1], False) if found else (None, False)


def load_apps():
    apps = json.loads(APPS_FILE.read_text(encoding="utf-8"))
    for app in apps:
        flags = 0 if app.get("case_sensitive") else re.I
        app["_patterns"] = [re.compile(r"(?<!\w)" + re.escape(k) + r"(?!\w)", flags)
                            for k in app.get("keywords", [app["name"]])]
    return apps


def parse_report(text):
    lines = text.replace("\r\n", "\n").split("\n")

    # Start at the line just above "Checked:" (the report title). This skips Gmail chrome.
    start = 0
    for i, line in enumerate(lines):
        if PRE_FIELD_RE.match(line.strip()) and line.strip().lower().startswith("checked"):
            j = i - 1
            while j >= 0 and not lines[j].strip():
                j -= 1
            start = max(j, 0)
            break
    lines = lines[start:]
    title = lines[0].strip() if lines else ""
    if PRE_FIELD_RE.match(title):
        title, lines = "", [""] + lines

    section, pre, pre_field = "preamble", {}, None
    raw = {"highlight": [], "top": []}
    cur, cur_field, notes = None, None, []

    for line in lines[1:]:
        s = line.strip()
        if HIGHLIGHT_RE.match(s):
            section, cur = "highlight", None
            continue
        if TOP_RE.match(s):
            section, cur = "top", None
            continue
        if s.lower().startswith("notes:"):
            section = "notes"
            notes.append(s[6:])
            continue
        if section == "notes":
            if s.lower() in STOP_LINES:
                break
            notes.append(s)
            continue
        if section == "preamble":
            m = PRE_FIELD_RE.match(s)
            if m:
                pre_field = m.group(1).lower()
                pre[pre_field] = [m.group(2)]
            elif ITEM_RE.match(s) and ITEM_RE.match(s).group(1) == "1":
                section = "top"  # report without section headings
            elif pre_field and s:
                pre[pre_field].append(s)
                continue
            else:
                continue
            if section == "preamble":
                continue
        if not s:
            continue
        items = raw[section]
        m = ITEM_RE.match(s)
        # A new item only when the number is the next one in sequence and the
        # current item already has fields (guards against wrapped lines like "2. ").
        if m and int(m.group(1)) == len(items) + 1 and (cur is None or cur["fields"]):
            cur = {"num": int(m.group(1)), "title": [m.group(2)], "fields": {}}
            items.append(cur)
            cur_field = None
            continue
        if cur is None:
            continue
        fm = FIELD_RE.match(s)
        if fm:
            cur_field = fm.group(1).lower()
            cur["fields"].setdefault(cur_field, []).append(fm.group(2))
        elif cur_field:
            cur["fields"][cur_field].append(s)
        else:
            cur["title"].append(s)

    def build(r):
        f = r["fields"]
        date_text = unwrap(f.get("date", []))
        iso, approx = parse_date(date_text)
        sg = unwrap(f.get("simplygo", []))
        return {
            "rank": r["num"],
            "title": unwrap(r["title"]),
            "date_text": date_text,
            "date": iso,
            "date_approx": approx,
            "link": "".join(l.strip() for l in f.get("link", [])),
            "summary": unwrap(f.get("summary", [])),
            "simplygo_text": sg,
            "simplygo": sg.lower().startswith("yes"),
        }

    checked = unwrap(pre.get("checked", []))
    t = re.search(r"(\d{1,2}:\d{2})\s*(SGT)?", checked)
    return {
        "title": title,
        "header_date": parse_date(title)[0],
        "checked": checked,
        "checked_time": (t.group(1) + " SGT") if t else None,
        "coverage": unwrap(pre.get("coverage", [])),
        "notes": unwrap(notes),
        "highlight": [build(r) for r in raw["highlight"]],
        "items": [build(r) for r in raw["top"]],
    }


def detail_text(text):
    return re.sub(r"^yes\s*[—–-]?\s*", "", text or "", flags=re.I).strip()


def enrich(report, apps):
    by_link = {h["link"]: h for h in report["highlight"] if h["link"]}
    for item in report["highlight"] + report["items"]:
        hl = by_link.get(item["link"])
        if item["simplygo"] and hl and "highlight" in item["simplygo_text"].lower():
            item["simplygo_detail"] = detail_text(hl["simplygo_text"])
            item["summary"] = item["summary"] or hl["summary"]
        elif item["simplygo"]:
            item["simplygo_detail"] = detail_text(item["simplygo_text"])
        else:
            item["simplygo_detail"] = ""
        haystack = " ".join([item["title"], item["summary"], item["simplygo_detail"]])
        found = []
        for app in apps:
            hit = any(p.search(haystack) for p in app["_patterns"])
            if app["id"] == "simplygo":
                hit = hit or item["simplygo"]
                item["simplygo"] = hit
            if hit:
                found.append(app["id"])
        item["apps"] = found
    return report


def main():
    apps = load_apps()
    reports = {}
    files = sorted(list(REPORTS_DIR.glob("*.txt")) + list(REPORTS_DIR.glob("*.md")))
    for path in files:
        report = parse_report(path.read_text(encoding="utf-8", errors="replace"))
        m = re.search(r"(\d{4}-\d{2}-\d{2})", path.stem)
        date = m.group(1) if m else report["header_date"]
        if not date:
            print(f"! Skipped {path.name}: no YYYY-MM-DD in file name or date in title", file=sys.stderr)
            continue
        if not report["items"] and not report["highlight"]:
            print(f"! {path.name}: no stories found; check the format", file=sys.stderr)
        report["date"] = date
        report["source_file"] = f"reports/{path.name}"
        reports[date] = enrich(report, apps)
        go = sum(1 for i in report["items"] if i["simplygo"])
        print(f"  {path.name}: {len(report['items'])} stories, {go} SimplyGo")

    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "apps": [{k: v for k, v in a.items() if not k.startswith("_") and k != "keywords"} for a in apps],
        "reports": [reports[d] for d in sorted(reports, reverse=True)],
    }
    OUT_FILE.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_FILE.relative_to(ROOT)} with {len(reports)} report(s)")


if __name__ == "__main__":
    main()
