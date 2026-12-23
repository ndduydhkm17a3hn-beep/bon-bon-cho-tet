#!/usr/bin/env python3
"""
Bon Bon Chở Tết — Owner Locket Moment Sync Script

Downloads ALL moments from Locket Camera by default (no 20-photo cap), or only
moments within Lunar Year Bính Ngọ 2026 (2026-02-17T00:00:00+07:00 to
2027-02-05T23:59:59+07:00) when `--only-2026` is passed.

Converts and resizes photos to WebP (<= 1080px max edge, quality=80) in
`public/owner-photos/`, distributes them across all 4 lunar seasons
(`xuan`, `ha`, `thu`, `dong` — unlimited moments per chapter), and writes
`src/data/owner-recap.json` matching `RecapDataSchema` while preserving your
existing owner customization fields.

Requirements:
    Python 3.10+
    pip install httpx pillow

Usage:
    # Mode A — Token mode (recommended; works for Phone-number AND Email Locket
    # accounts, no LOCKET_FIREBASE_API_KEY needed):
    python scripts/sync_locket.py --token
    # Or via environment variable (PowerShell):
    #   $env:LOCKET_ID_TOKEN="eyJhbGciOi..."
    #   python scripts/sync_locket.py

    # Mode B — Email & Password login (requires Email linked in Locket +
    # LOCKET_FIREBASE_API_KEY in environment):
    python scripts/sync_locket.py
    python scripts/sync_locket.py --all

    # Fetch ONLY photos inside Lunar Year Bính Ngọ 2026:
    python scripts/sync_locket.py --only-2026
    python scripts/sync_locket.py --token --only-2026

    # Optional environment variables (PowerShell):
    #   $env:LOCKET_ID_TOKEN="eyJhbGciOi..."       # skips Firebase login
    #   $env:LOCKET_EMAIL="you@example.com"        # Email/Password mode
    #   $env:LOCKET_PASSWORD="your-password"       # Email/Password mode
    #   $env:LOCKET_FIREBASE_API_KEY="AIza..."     # required for Email/Password mode

Security:
    Credentials and Firebase/Locket ID tokens are held strictly in memory for the
    duration of this run and are NEVER written to disk or printed to stdout/stderr.
"""

from __future__ import annotations

import argparse
import getpass
import io
import json
import os
import re
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
from PIL import Image, ImageOps

VN_TZ = timezone(timedelta(hours=7))

BINH_NGO_START = datetime(2026, 2, 17, 0, 0, 0, tzinfo=VN_TZ)
BINH_NGO_END = datetime(2027, 2, 5, 23, 59, 59, tzinfo=VN_TZ)

MAX_IMAGE_EDGE = 1080
WEBP_QUALITY = 80
MAX_PAGES = 500
REQUEST_TIMEOUT_SECONDS = 20.0

LOCKET_MOMENTS_ENDPOINT = "https://api.locketcamera.com/getLatestMomentV2"
FIREBASE_SIGN_IN_BASE = (
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword"
)

ALLOWED_IMAGE_HOST_SUFFIXES = (
    "firebasestorage.googleapis.com",
    "storage.googleapis.com",
    "firebasestorage.app",
    "locketcamera.com",
    "googleusercontent.com",
)

PRESERVED_OWNER_FIELDS = (
    "ownerName",
    "vehicle",
    "outfit",
    "cardFrame",
    "calligraphyWord",
    "introMessage",
    "newYearWish",
    "lockWishUntilNYE",
    "enableTrend2026",
)

DEFAULT_OWNER_DATA: dict[str, Any] = {
    "ownerName": "Chủ xe Chở Tết",
    "vehicle": "xe-may",
    "outfit": "ao-dai",
    "cardFrame": "nang-som",
    "calligraphyWord": "An",
    "introMessage": (
        "Cùng lên xe bon bon nhìn lại những khoảnh khắc rực rỡ nhất năm Bính Ngọ 2026 "
        "trước khi đón Giao thừa Đinh Mùi 2027 nhé!"
    ),
    "newYearWish": (
        "Chúc năm mới Đinh Mùi 2027 bình an, khỏe mạnh, công việc hanh thông "
        "và mỗi ngày đều rực rỡ như nắng sớm chợ hoa ngày Tết!"
    ),
    "lockWishUntilNYE": False,
    "enableTrend2026": True,
}


@dataclass(frozen=True)
class SeasonDefinition:
    id: str
    title: str
    subtitle: str
    start: datetime
    end: datetime


SEASON_DEFINITIONS: tuple[SeasonDefinition, ...] = (
    SeasonDefinition(
        id="xuan",
        title="Chặng I: Mở bát rực rỡ",
        subtitle="Nắng sớm đầu xuân, khai xe mở hội khắp phố phường",
        start=datetime(2026, 2, 17, 0, 0, 0, tzinfo=VN_TZ),
        end=datetime(2026, 5, 16, 23, 59, 59, tzinfo=VN_TZ),
    ),
    SeasonDefinition(
        id="ha",
        title="Chặng II: Hết ga cháy phố",
        subtitle="Mùa hè rực nắng, cà phê ghế nhựa và những chuyến đi nhớ đời",
        start=datetime(2026, 5, 17, 0, 0, 0, tzinfo=VN_TZ),
        end=datetime(2026, 8, 12, 23, 59, 59, tzinfo=VN_TZ),
    ),
    SeasonDefinition(
        id="thu",
        title="Chặng III: Lượn phố chill hết nấc",
        subtitle="Gió thu dịu nhẹ, đèn lồng rực sáng và những tối lượn phố",
        start=datetime(2026, 8, 13, 0, 0, 0, tzinfo=VN_TZ),
        end=datetime(2026, 11, 8, 23, 59, 59, tzinfo=VN_TZ),
    ),
    SeasonDefinition(
        id="dong",
        title="Chặng IV: Chở Tết về nhà",
        subtitle="Chợ hoa 29 Tết rộn ràng, gom trọn yêu thương đón Giao thừa",
        start=datetime(2026, 11, 9, 0, 0, 0, tzinfo=VN_TZ),
        end=datetime(2027, 2, 5, 23, 59, 59, tzinfo=VN_TZ),
    ),
)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Sync Locket photos to WebP and update src/data/owner-recap.json "
            "(fetches ALL Locket photos by default)."
        )
    )
    scope_group = parser.add_mutually_exclusive_group()
    scope_group.add_argument(
        "--all",
        dest="only_2026",
        action="store_false",
        help="Fetch ALL moments from Locket across all years (default).",
    )
    scope_group.add_argument(
        "--only-2026",
        dest="only_2026",
        action="store_true",
        help="Restrict to Lunar Year Bính Ngọ 2026 (2026-02-17 to 2027-02-05 UTC+7).",
    )
    parser.add_argument(
        "--token",
        nargs="?",
        const="__PROMPT__",
        default=None,
        metavar="ID_TOKEN",
        help=(
            "Use a Locket Firebase ID token directly (supports Phone-number accounts "
            "and does not require LOCKET_FIREBASE_API_KEY). Omit the value to enter "
            "it hidden via prompt, or set LOCKET_ID_TOKEN in your environment."
        ),
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download and overwrite existing .webp files in public/owner-photos/.",
    )
    parser.set_defaults(only_2026=False)
    return parser.parse_args(argv)


def normalize_id_token(raw_token: str) -> str:
    token = raw_token.strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    return token


def resolve_direct_token(cli_token: str | None) -> str | None:
    if cli_token is not None:
        if cli_token == "__PROMPT__":
            env_token = os.environ.get("LOCKET_ID_TOKEN", "")
            raw = env_token if env_token.strip() else getpass.getpass(
                "Locket ID token (hidden): "
            )
        else:
            raw = cli_token
        token = normalize_id_token(raw)
        if not token:
            raise SystemExit("Error: Locket ID token cannot be empty.")
        return token

    env_token = normalize_id_token(os.environ.get("LOCKET_ID_TOKEN", ""))
    return env_token or None


def get_project_root() -> Path:
    return Path(__file__).resolve().parent.parent


def get_credentials() -> tuple[str, str]:
    email = os.environ.get("LOCKET_EMAIL", "").strip()
    password = os.environ.get("LOCKET_PASSWORD", "")

    if not email:
        email = input("Locket email: ").strip()
    if not password:
        password = getpass.getpass("Locket password (hidden): ")

    if not email or not password:
        raise SystemExit("Error: Locket email and password are required.")

    return email, password


def get_firebase_api_key() -> str:
    env_key = os.environ.get("LOCKET_FIREBASE_API_KEY", "").strip()
    if not env_key:
        raise RuntimeError(
            "Missing LOCKET_FIREBASE_API_KEY for Email/Password sign-in. "
            "Set LOCKET_FIREBASE_API_KEY in your environment, or run with "
            "`--token` / `LOCKET_ID_TOKEN` (works without an API key and supports "
            "Phone-number Locket accounts)."
        )
    return env_key


def sign_in_firebase(client: httpx.Client, email: str, password: str) -> str:
    api_key = get_firebase_api_key()
    url = f"{FIREBASE_SIGN_IN_BASE}?key={api_key}"

    try:
        response = client.post(
            url,
            json={
                "email": email,
                "password": password,
                "returnSecureToken": True,
            },
            headers={"Content-Type": "application/json"},
        )
    except httpx.HTTPError as exc:
        raise RuntimeError(
            f"Network error contacting Firebase Auth ({exc.__class__.__name__})."
        ) from None

    try:
        payload = response.json()
    except ValueError:
        raise RuntimeError(
            f"Firebase Auth returned non-JSON response (HTTP {response.status_code})."
        ) from None

    if response.status_code != 200:
        err_code = "AUTH_FAILED"
        if isinstance(payload, dict) and isinstance(payload.get("error"), dict):
            msg = payload["error"].get("message")
            if isinstance(msg, str) and msg:
                err_code = msg
        raise RuntimeError(
            f"Firebase Auth sign-in failed (HTTP {response.status_code}, code={err_code})."
        )

    id_token = payload.get("idToken") if isinstance(payload, dict) else None
    if not isinstance(id_token, str) or not id_token:
        raise RuntimeError("Firebase Auth succeeded but did not return an ID token.")

    return id_token


def is_allowed_image_url(raw_url: str) -> bool:
    try:
        parsed = urlparse(raw_url)
    except ValueError:
        return False

    if parsed.scheme != "https" or not parsed.hostname:
        return False
    if parsed.username or parsed.password:
        return False

    host = parsed.hostname.lower()
    return any(
        host == suffix or host.endswith(f".{suffix}")
        for suffix in ALLOWED_IMAGE_HOST_SUFFIXES
    )


def parse_timestamp(raw_date: Any) -> datetime | None:
    if isinstance(raw_date, (int, float)):
        ts = raw_date / 1000.0 if raw_date > 1e12 else float(raw_date)
        return datetime.fromtimestamp(ts, tz=VN_TZ)

    if isinstance(raw_date, str) and raw_date.strip():
        text = raw_date.strip()
        try:
            numeric = float(text)
            ts = numeric / 1000.0 if numeric > 1e12 else numeric
            return datetime.fromtimestamp(ts, tz=VN_TZ)
        except ValueError:
            pass

        try:
            normalized = text.replace("Z", "+00:00")
            dt = datetime.fromisoformat(normalized)
            if dt.tzinfo is None:
                return dt.replace(tzinfo=VN_TZ)
            return dt.astimezone(VN_TZ)
        except ValueError:
            return None

    if isinstance(raw_date, dict):
        seconds = raw_date.get("_seconds")
        if seconds is None:
            seconds = raw_date.get("seconds")
        if isinstance(seconds, (int, float)):
            return datetime.fromtimestamp(float(seconds), tz=VN_TZ)

    return None


def extract_caption(raw: dict[str, Any]) -> str:
    caption = raw.get("caption")
    if isinstance(caption, str) and caption.strip():
        return caption.strip()[:240]

    overlays = raw.get("overlays")
    if isinstance(overlays, list):
        for overlay in overlays:
            if not isinstance(overlay, dict):
                continue
            alt_text = overlay.get("alt_text")
            if isinstance(alt_text, str) and alt_text.strip():
                return alt_text.strip()[:240]
            data = overlay.get("data")
            if isinstance(data, dict):
                text = data.get("text")
                if isinstance(text, str) and text.strip():
                    return text.strip()[:240]

    return ""


def extract_image_url(raw: dict[str, Any]) -> str | None:
    for key in ("thumbnail_url", "image_url", "media_url", "photo_url"):
        val = raw.get(key)
        if isinstance(val, str) and is_allowed_image_url(val):
            return val
    return None


def extract_moments_page(
    payload: Any,
) -> tuple[list[dict[str, Any]], str | None]:
    if not isinstance(payload, dict):
        raise RuntimeError("Unexpected Locket API response payload.")

    result = payload.get("result") if isinstance(payload.get("result"), dict) else payload
    raw_items: Any = None
    next_page_token: str | None = None

    if isinstance(result.get("data"), list):
        raw_items = result["data"]
        if isinstance(result.get("next_page_token"), str):
            next_page_token = result["next_page_token"]
    elif isinstance(result.get("data"), dict):
        inner = result["data"]
        if isinstance(inner.get("moments"), list):
            raw_items = inner["moments"]
        elif isinstance(inner.get("data"), list):
            raw_items = inner["data"]
        if isinstance(inner.get("next_page_token"), str):
            next_page_token = inner["next_page_token"]
    elif isinstance(result.get("moments"), list):
        raw_items = result["moments"]
        if isinstance(result.get("next_page_token"), str):
            next_page_token = result["next_page_token"]

    if not isinstance(raw_items, list):
        raise RuntimeError("Locket API response did not contain a moments list.")

    items = [entry for entry in raw_items if isinstance(entry, dict)]
    return items, next_page_token


def sanitize_moment_id(raw_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "-", raw_id.strip())
    cleaned = re.sub(r"-{2,}", "-", cleaned).strip("-")
    return cleaned[:64] or "moment"


def fetch_moments(
    client: httpx.Client,
    id_token: str,
    *,
    only_2026: bool = False,
) -> list[dict[str, Any]]:
    matched: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_tokens: set[str] = set()
    page_token: str | None = None

    for page_idx in range(MAX_PAGES):
        request_data: dict[str, Any] = {
            "excluded_users": [],
            "fetch_streak": False,
            "last_fetch": 1,
            "should_count_missed_moments": False,
        }
        if page_token:
            request_data["page_token"] = page_token

        try:
            response = client.post(
                LOCKET_MOMENTS_ENDPOINT,
                headers={
                    "Authorization": f"Bearer {id_token}",
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                json={"data": request_data},
            )
        except httpx.HTTPError as exc:
            if matched:
                print(
                    f"Warning: stopped pagination on page {page_idx + 1} due to {exc.__class__.__name__}."
                )
                break
            raise RuntimeError(
                f"Network error calling getLatestMomentV2 ({exc.__class__.__name__})."
            ) from None

        if response.status_code in (401, 403):
            raise RuntimeError(
                f"getLatestMomentV2 rejected authentication (HTTP {response.status_code}). "
                "Your Locket ID token may be invalid or expired."
            )

        if response.status_code != 200:
            if matched:
                print(
                    f"Warning: stopped pagination on page {page_idx + 1} (HTTP {response.status_code})."
                )
                break
            raise RuntimeError(
                f"getLatestMomentV2 failed with HTTP {response.status_code}."
            )

        try:
            payload = response.json()
        except ValueError:
            raise RuntimeError("getLatestMomentV2 returned invalid JSON.") from None

        items, next_token = extract_moments_page(payload)
        reached_before_start = False

        for raw in items:
            image_url = extract_image_url(raw)
            if not image_url:
                continue

            taken_dt = parse_timestamp(
                raw.get("date") or raw.get("created_at") or raw.get("taken_at")
            )
            if taken_dt is None:
                continue

            if only_2026:
                if taken_dt < BINH_NGO_START:
                    reached_before_start = True
                    continue
                if taken_dt > BINH_NGO_END:
                    continue

            raw_id = (
                raw.get("canonical_uid")
                or raw.get("uid")
                or raw.get("id")
                or f"locket-{int(taken_dt.timestamp())}-{len(matched)}"
            )
            moment_id = sanitize_moment_id(str(raw_id))
            if moment_id in seen_ids:
                continue
            seen_ids.add(moment_id)

            sender_val = raw.get("sender") or raw.get("user_name")
            sender = (
                sender_val.strip()[:60]
                if isinstance(sender_val, str) and sender_val.strip()
                else None
            )

            matched.append(
                {
                    "id": moment_id,
                    "source_url": image_url,
                    "caption": extract_caption(raw),
                    "taken_dt": taken_dt,
                    "takenAt": taken_dt.isoformat(timespec="seconds"),
                    "sender": sender,
                }
            )

        if (
            (only_2026 and reached_before_start)
            or not next_token
            or next_token in seen_tokens
            or not items
        ):
            break

        seen_tokens.add(next_token)
        page_token = next_token

    matched.sort(key=lambda item: item["taken_dt"])
    return matched


def download_and_convert_to_webp(
    client: httpx.Client,
    image_url: str,
    dest_path: Path,
    *,
    force: bool = False,
) -> bool:
    if not force and dest_path.exists() and dest_path.stat().st_size > 0:
        return True

    try:
        response = client.get(image_url)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        print(f"  Skipped image download ({exc.__class__.__name__}) for {dest_path.name}")
        return False

    try:
        with Image.open(io.BytesIO(response.content)) as img:
            transposed = ImageOps.exif_transpose(img)
            if transposed.mode in ("RGBA", "LA") or (
                transposed.mode == "P" and "transparency" in transposed.info
            ):
                rgba = transposed.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 251, 240))
                background.paste(rgba, mask=rgba.split()[3])
                rgb_img = background
            else:
                rgb_img = transposed.convert("RGB")

            width, height = rgb_img.size
            max_edge = max(width, height)
            if max_edge > MAX_IMAGE_EDGE:
                scale = MAX_IMAGE_EDGE / float(max_edge)
                new_size = (
                    max(1, int(round(width * scale))),
                    max(1, int(round(height * scale))),
                )
                rgb_img = rgb_img.resize(new_size, Image.Resampling.LANCZOS)

            dest_path.parent.mkdir(parents=True, exist_ok=True)
            rgb_img.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=6)
            return True
    except Exception as exc:
        print(f"  Skipped image conversion ({exc.__class__.__name__}) for {dest_path.name}")
        return False


def get_season_id(dt: datetime) -> str:
    """Assign exact Bính Ngọ 2026 lunar season when in range, or map naturally by month."""
    for season in SEASON_DEFINITIONS:
        if season.start <= dt <= season.end:
            return season.id

    month = dt.month
    if month in (2, 3, 4):
        return "xuan"
    if month in (5, 6, 7):
        return "ha"
    if month in (8, 9, 10):
        return "thu"
    return "dong"


def load_existing_recap(json_path: Path) -> dict[str, Any]:
    if not json_path.exists():
        return {}
    try:
        content = json.loads(json_path.read_text(encoding="utf-8"))
        return content if isinstance(content, dict) else {}
    except (OSError, ValueError):
        return {}


def build_recap_payload(
    existing: dict[str, Any],
    synced_moments: list[dict[str, Any]],
) -> dict[str, Any]:
    output: dict[str, Any] = {}
    for field in PRESERVED_OWNER_FIELDS:
        if field in existing:
            output[field] = existing[field]
        else:
            output[field] = DEFAULT_OWNER_DATA[field]

    existing_chapters_by_id: dict[str, dict[str, Any]] = {}
    if isinstance(existing.get("chapters"), list):
        for ch in existing["chapters"]:
            if isinstance(ch, dict) and isinstance(ch.get("id"), str):
                existing_chapters_by_id[ch["id"]] = ch

    buckets: dict[str, list[dict[str, Any]]] = {
        season.id: [] for season in SEASON_DEFINITIONS
    }

    for item in synced_moments:
        season_id = get_season_id(item["taken_dt"])
        moment_entry: dict[str, Any] = {
            "id": item["id"],
            "imageUrl": f"/owner-photos/{item['id']}.webp",
            "caption": item["caption"],
            "takenAt": item["takenAt"],
        }
        if item.get("sender"):
            moment_entry["sender"] = item["sender"]
        buckets[season_id].append(moment_entry)

    chapters: list[dict[str, Any]] = []
    for season in SEASON_DEFINITIONS:
        prev = existing_chapters_by_id.get(season.id, {})
        prev_title = prev.get("title")
        prev_subtitle = prev.get("subtitle")
        chapters.append(
            {
                "id": season.id,
                "title": (
                    prev_title[:80]
                    if isinstance(prev_title, str) and prev_title.strip()
                    else season.title
                ),
                "subtitle": (
                    prev_subtitle[:220]
                    if isinstance(prev_subtitle, str) and prev_subtitle.strip()
                    else season.subtitle
                ),
                "moments": buckets[season.id],
            }
        )

    output["chapters"] = chapters
    return output


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    root = get_project_root()
    photos_dir = root / "public" / "owner-photos"
    recap_json_path = root / "src" / "data" / "owner-recap.json"

    direct_token = resolve_direct_token(args.token)
    args.token = None

    with httpx.Client(timeout=REQUEST_TIMEOUT_SECONDS, follow_redirects=True) as client:
        if direct_token:
            print("Using Locket ID token directly (skipping Firebase Auth sign-in)...")
            id_token = direct_token
            direct_token = None
        else:
            email, password = get_credentials()
            print("Signing in via Firebase Auth...")
            id_token = sign_in_firebase(client, email, password)
            # Clear credentials from local variables as soon as token is acquired
            email = ""
            password = ""

        scope_label = (
            "Bính Ngọ 2026 (2026-02-17..2027-02-05 UTC+7)"
            if args.only_2026
            else "ALL Locket photos"
        )
        print(f"Fetching {scope_label} via getLatestMomentV2 (up to {MAX_PAGES} pages)...")
        try:
            moments = fetch_moments(client, id_token, only_2026=args.only_2026)
        finally:
            id_token = ""

        if not moments:
            print(
                f"No moments found for scope '{scope_label}'. "
                "Existing owner-recap.json was not modified."
            )
            return 0

        total = len(moments)
        print(f"Found {total} moment(s). Converting photos to WebP...")
        saved_moments: list[dict[str, Any]] = []
        for idx, item in enumerate(moments, start=1):
            dest_file = photos_dir / f"{item['id']}.webp"
            if download_and_convert_to_webp(
                client,
                item["source_url"],
                dest_file,
                force=args.force,
            ):
                saved_moments.append(item)
            if idx % 25 == 0 or idx == total:
                print(f"  Progress: {idx}/{total} processed ({len(saved_moments)} ready)")

    if not saved_moments:
        print("No photos could be downloaded/converted. Existing owner-recap.json untouched.")
        return 1

    existing = load_existing_recap(recap_json_path)
    recap_payload = build_recap_payload(existing, saved_moments)

    recap_json_path.parent.mkdir(parents=True, exist_ok=True)
    recap_json_path.write_text(
        json.dumps(recap_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    counts = ", ".join(
        f"{ch['id']}={len(ch['moments'])}" for ch in recap_payload["chapters"]
    )
    print(f"Synced {len(saved_moments)} photo(s) into {recap_json_path} ({counts}).")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        sys.exit(1)
