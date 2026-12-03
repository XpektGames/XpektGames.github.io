#!/usr/bin/env python3
"""Collect XpektGames traction numbers into a JSON snapshot + history.

Runs in GitHub Actions (see .github/workflows/traction.yml). Every source is
optional: a source that fails is recorded with an "error" and the rest still
run. Secrets come from environment variables and are never written out.

Usage: collect_traction.py <output_dir>
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
DISCORD_INVITE = "FAnfd3PwNW"
SUBREDDIT = "XpektGames"
YOUTUBE_ID = "YjM-m5WYJIE"
ITCH_GAME_ID = 5491129
ITCH_GAME_URL = "https://xpektgames.itch.io/xianxia-survivor"
GOATCOUNTER_SITE = os.environ.get("GOATCOUNTER_SITE", "xpektgames")
HISTORY_LIMIT = 6000
FULL_DETAIL_DAYS = 7  # every snapshot kept for a week, then one per hour, then one per 6 hours after 60 days


def get(url, headers=None, raw=False):
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9"}
    h.update(headers or {})
    req = urllib.request.Request(url, headers=h)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                body = r.read().decode("utf-8", "replace")
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 3:
                raise
            time.sleep(int(e.headers.get("Retry-After") or 0) or 10 * (attempt + 1))
    return body if raw else json.loads(body)


def parse_count(text):
    t = text.replace(",", "").strip().upper()
    mult = 1000 if t.endswith("K") else 1000000 if t.endswith("M") else 1
    return int(float(t.rstrip("KM")) * mult)


def discord():
    d = get(f"https://discord.com/api/v10/invites/{DISCORD_INVITE}?with_counts=true")
    g = d.get("guild") or {}
    return {
        "members": d.get("approximate_member_count"),
        "online": d.get("approximate_presence_count"),
        "server": g.get("name"),
    }


def reddit_token():
    cid = os.environ.get("REDDIT_CLIENT_ID", "").strip()
    sec = os.environ.get("REDDIT_CLIENT_SECRET", "").strip()
    if not (cid and sec):
        return None
    import base64
    req = urllib.request.Request(
        "https://www.reddit.com/api/v1/access_token",
        data=b"grant_type=client_credentials",
        headers={
            "User-Agent": "xpektgames-traction/1.0",
            "Authorization": "Basic " + base64.b64encode(f"{cid}:{sec}".encode()).decode(),
        },
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())["access_token"]


def reddit():
    last = None
    tok = None
    try:
        tok = reddit_token()
    except Exception as e:
        last = e
    if tok:
        auth = {"Authorization": f"bearer {tok}", "User-Agent": "xpektgames-traction/1.0"}
        about = get(f"https://oauth.reddit.com/r/{SUBREDDIT}/about", auth)["data"]
        out = {"subscribers": about.get("subscribers"), "active": about.get("active_user_count")}
        try:
            posts = get(f"https://oauth.reddit.com/r/{SUBREDDIT}/new?limit=10", auth)["data"]["children"]
            out["posts"] = [
                {
                    "title": p["data"].get("title"),
                    "score": p["data"].get("score"),
                    "comments": p["data"].get("num_comments"),
                    "created": p["data"].get("created_utc"),
                    "url": "https://www.reddit.com" + p["data"].get("permalink", ""),
                }
                for p in posts
            ]
        except Exception:
            pass
        return out
    for host in ("https://www.reddit.com", "https://old.reddit.com", "https://api.reddit.com"):
        try:
            about = get(f"{host}/r/{SUBREDDIT}/about.json")["data"]
            out = {
                "subscribers": about.get("subscribers"),
                "active": about.get("active_user_count") or about.get("accounts_active"),
            }
            try:
                posts = get(f"{host}/r/{SUBREDDIT}/new.json?limit=10")["data"]["children"]
                out["posts"] = [
                    {
                        "title": p["data"].get("title"),
                        "score": p["data"].get("score"),
                        "comments": p["data"].get("num_comments"),
                        "created": p["data"].get("created_utc"),
                        "url": "https://www.reddit.com" + p["data"].get("permalink", ""),
                    }
                    for p in posts
                ]
            except Exception:
                pass
            return out
        except Exception as e:  # Reddit blocks most cloud IPs
            last = e
    raise last


def youtube():
    out = {}
    try:
        page = get(f"https://www.youtube.com/watch?v={YOUTUBE_ID}&hl=en", raw=True)
        m = re.search(r'"viewCount":"(\d+)"', page)
        if m:
            out["views"] = int(m.group(1))
        m = re.search(r'"likeCountIfIndifferent":\{"content":"([\d,.KkMm]+)"', page) or re.search(
            r'"likeCount":"?(\d+)', page
        )
        if m:
            out["likes"] = parse_count(m.group(1))
        m = re.search(r'"subscriberCountText":\{[^}]*?"simpleText":"([^"]+)"', page)
        if m:
            out["subscribers_text"] = m.group(1)
    except Exception as e:
        out["page_error"] = str(e)[:200]
    try:  # public mirror of YouTube's own counts; its like count is the reliable one
        r = get(f"https://returnyoutubedislikeapi.com/votes?videoId={YOUTUBE_ID}")
        out.setdefault("views", r.get("viewCount"))
        if isinstance(r.get("likes"), int):
            out["likes"] = r["likes"]
    except Exception as e:
        pass
    if out.get("views") is None:
        raise RuntimeError(out.get("page_error") or "view count not found")
    out.pop("page_error", None)
    return out


def itch():
    out = {}
    try:
        pub = get(ITCH_GAME_URL + "/data.json")
        rating = pub.get("rating") or {}
        out["rating"] = rating.get("rating")
        out["rating_count"] = rating.get("count")
    except Exception:
        pass
    key = os.environ.get("ITCH_API_KEY", "").strip()
    if not key:
        out["needs_key"] = True
        return out
    games = get(f"https://itch.io/api/1/{key}/my-games").get("games", [])
    game = next((g for g in games if g.get("id") == ITCH_GAME_ID), games[0] if games else {})
    for k in ("views_count", "downloads_count", "purchases_count"):
        out[k.replace("_count", "")] = game.get(k)
    out["all_games"] = [
        {"title": g.get("title"), "views": g.get("views_count"), "downloads": g.get("downloads_count")}
        for g in games
    ]
    return out


def goatcounter():
    token = os.environ.get("GOATCOUNTER_TOKEN", "").strip()
    base = f"https://{GOATCOUNTER_SITE}.goatcounter.com/api/v0"
    if not token:
        return {"needs_token": True}
    h = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    today = dt.date.today()
    start = (today - dt.timedelta(days=29)).isoformat()
    end = (today + dt.timedelta(days=1)).isoformat()
    q = urllib.parse.urlencode({"start": start, "end": end})
    tot = get(f"{base}/stats/total?{q}", h)
    out = {"visitors_30d": tot.get("total"), "events_30d": tot.get("total_events")}
    daily = {}
    for s in tot.get("stats") or []:
        daily[s.get("day")] = s.get("daily")
    out["daily_30d"] = daily
    try:
        hits = get(f"{base}/stats/hits?{q}&limit=10", h).get("hits") or []
        out["top_pages"] = [{"path": x.get("path"), "visitors": x.get("count")} for x in hits]
    except Exception:
        pass
    try:
        refs = get(f"{base}/stats/toprefs?{q}&limit=10", h).get("stats") or []
        out["top_referrers"] = [{"name": x.get("name") or "(direct)", "visitors": x.get("count")} for x in refs]
    except Exception:
        pass
    for page, key in (("locations", "top_countries"), ("browsers", "top_browsers"), ("systems", "top_systems")):
        try:
            rows = get(f"{base}/stats/{page}?{q}&limit=6", h).get("stats") or []
            out[key] = [{"name": x.get("name") or "?", "visitors": x.get("count")} for x in rows]
        except Exception:
            pass
    return out


SOURCES = {
    "discord": discord,
    "reddit": reddit,
    "youtube": youtube,
    "itch": itch,
    "website": goatcounter,
}

# Numbers kept in the history file (for trend charts)
TRACKED = {
    "discord": ["members", "online"],
    "reddit": ["subscribers", "active"],
    "youtube": ["views", "likes"],
    "itch": ["views", "downloads", "rating_count"],
    "website": ["visitors_30d"],
}


def thin(history, now_iso):
    now = dt.datetime.fromisoformat(now_iso.replace("Z", "+00:00"))
    kept, seen = [], set()
    for r in reversed(history):
        try:
            t = dt.datetime.fromisoformat(r["t"].replace("Z", "+00:00"))
        except Exception:
            continue
        age = (now - t).days
        if age < FULL_DETAIL_DAYS:
            kept.append(r)
            continue
        hours = 1 if age < 60 else 6
        bucket = (t.date(), t.hour // hours)
        if bucket not in seen:
            seen.add(bucket)
            kept.append(r)
    return list(reversed(kept))


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(outdir, exist_ok=True)
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    snap = {"updated": now}
    for name, fn in SOURCES.items():
        try:
            snap[name] = fn()
        except Exception as e:
            snap[name] = {"error": f"{type(e).__name__}: {str(e)[:160]}"}
        print(name, "error" if "error" in snap[name] else "ok")

    hist_path = os.path.join(outdir, "history.json")
    try:
        with open(hist_path) as f:
            history = json.load(f)
    except Exception:
        history = []
    row = {"t": now}
    for src, keys in TRACKED.items():
        for k in keys:
            v = (snap.get(src) or {}).get(k)
            if isinstance(v, (int, float)):
                row[f"{src}.{k}"] = v
    history.append(row)
    history = thin(history, now)[-HISTORY_LIMIT:]

    with open(os.path.join(outdir, "latest.json"), "w") as f:
        json.dump(snap, f, indent=1)
    with open(hist_path, "w") as f:
        json.dump(history, f, separators=(",", ":"))


if __name__ == "__main__":
    main()
