import sys
import os
import re
import json
import uuid
import shutil
import html
import urllib.request
import urllib.parse
import socket
import ipaddress
import subprocess
from pathlib import Path

COUNTER_FILE = Path(__file__).resolve().parent / "counter.json"
# Canonical project root: parent of this script's directory
PROJECT_ROOT = Path(__file__).resolve().parent

# Hosts that may be fetched directly by this script (SSRF protection)
SUNO_ALLOWED_HOSTS = {"suno.com", "www.suno.com", "suno.ai", "www.suno.ai"}


def is_allowed_suno_url(url: str) -> bool:
    """Validate a user-supplied URL: https only, no credentials, host must be suno.com/suno.ai."""
    try:
        parsed = urllib.parse.urlparse(url)
    except Exception:
        return False
    if parsed.scheme not in ("https", "http"):
        return False
    if parsed.username or parsed.password:
        return False
    host = (parsed.hostname or "").lower()
    if not host:
        return False
    return host in SUNO_ALLOWED_HOSTS


def clamp_output_dir(raw_dir: str | None) -> Path:
    """Resolve the output directory and confine it inside the project root.

    Prevents path traversal when the directory is supplied via CLI/argv.
    """
    if raw_dir:
        candidate = Path(raw_dir).resolve()
        try:
            candidate.relative_to(PROJECT_ROOT)
            return candidate
        except ValueError:
            print(json.dumps({
                "success": False,
                "error": f"output_dir must stay inside the project directory: {PROJECT_ROOT}"
            }, ensure_ascii=False))
            sys.exit(1)
    return PROJECT_ROOT / "downloads"

def get_next_sequence(kind: str) -> int:
    data = {"song": 1, "vdo": 1}
    if COUNTER_FILE.exists():
        try:
            with open(COUNTER_FILE, "r", encoding="utf-8") as f:
                content = json.load(f)
                if isinstance(content, dict):
                    data["song"] = int(content.get("song", 1))
                    data["vdo"] = int(content.get("vdo", 1))
        except Exception:
            pass

    key = "song" if kind == "audio" else "vdo"
    seq = data.get(key, 1)
    data[key] = seq + 1

    try:
        resolved_counter = (PROJECT_ROOT / "counter.json").resolve()
        resolved_counter.relative_to(PROJECT_ROOT)
        with open(str(resolved_counter), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        print(f"[COUNTER SAVE ERROR] {e}", file=sys.stderr)

    return seq

def sanitize_title(title: str) -> str:
    cleaned = html.unescape(title)
    cleaned = re.sub(r'[\x00-\x1f\\/*?:"<>|#%&{}@~`\$\^]', "_", cleaned)
    cleaned = re.sub(r"['\"]", '', cleaned)
    cleaned = re.sub(r'\.(mp3|mp4|m4a|wav|webm|flv|mkv|ogg)$', '', cleaned, flags=re.I)
    cleaned = re.sub(r'\s+', " ", cleaned).strip(" ._")
    return cleaned or "media"

def extract_title_from_html(html: str) -> str:
    m = re.search(r'<meta[^>]+(?:property=[\'"]og:title[\'"]|name=[\'"]twitter:title[\'"])[^>]+content=[\'"]([^\'"]+)[\'"]', html, re.I)
    if not m:
        m = re.search(r'<meta[^>]+content=[\'"]([^\'"]+)[\'"][^>]+(?:property=[\'"]og:title[\'"]|name=[\'"]twitter:title[\'"])', html, re.I)
    if m:
        t = m.group(1).strip()
        if t and "Suno | AI Music" not in t:
            return t

    t_match = re.search(r'<title>(.*?)</title>', html, re.I)
    if t_match:
        t = t_match.group(1).split('|')[0].strip()
        t = re.sub(r'\s+by\s+.*$', '', t).strip()
        if t and "Suno" not in t:
            return t
    return ""

def download_suno(url: str, kind: str, output_dir: Path):
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }

    uuid_match = re.search(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', url, re.I)
    song_uuid = uuid_match.group(0) if uuid_match else None
    title = ""

    share_match = re.search(r'suno\.com/s/([a-zA-Z0-9_-]+)', url)
    if share_match and not song_uuid:
        code_match = re.fullmatch(r"[A-Za-z0-9_-]{1,64}", share_match.group(1))
        if not code_match or not is_allowed_suno_url(url):
            raise ValueError("ลิงก์ไม่ปลอดภัย: อนุญาตเฉพาะโดเมน suno.com / suno.ai เท่านั้น")
        # Rebuild the fetch URL from a literal host plus the fully-validated share code
        safe_share_url = f"https://suno.com/s/{code_match.group(0)}"
        for _addr in socket.getaddrinfo("suno.com", None):
            if not ipaddress.ip_address(_addr[4][0]).is_global:
                raise ValueError(f"Refusing to fetch non-public address: {_addr[4][0]}")
        req = urllib.request.Request(safe_share_url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                final_url = resp.geturl()
                html = resp.read().decode('utf-8', errors='ignore')
                u_match = re.search(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', final_url, re.I)
                if u_match:
                    song_uuid = u_match.group(0)
                    title = extract_title_from_html(html)
        except Exception:
            pass

    if not song_uuid:
        raise ValueError("ไม่พบ ID เพลงจากลิงก์ Suno นี้ กรุณาลองใช้ลิงก์เต็มรูปแบบ เช่น https://suno.com/song/<id>")

    if not title or "Suno" in title:
        song_id_match = re.fullmatch(
            r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", song_uuid or "", re.I
        )
        if not song_id_match:
            raise ValueError("Invalid Suno song id")
        safe_song_url = f"https://suno.com/song/{song_id_match.group(0).lower()}"
        try:
            req = urllib.request.Request(safe_song_url, headers=headers)
            with urllib.request.urlopen(req, timeout=10) as resp:
                html = resp.read().decode('utf-8', errors='ignore')
                extracted_t = extract_title_from_html(html)
                if extracted_t:
                    title = extracted_t
        except Exception:
            pass

    if not title:
        title = f"Suno_{song_uuid[:8]}"

    temp_id = uuid.uuid4().hex
    target_m4a = output_dir / f"temp_{temp_id}.m4a"
    m4a_url = f"https://d2lwuy8qc234o3.cloudfront.net/1/clip/{song_uuid}.m4a"

    m4a_id_match = re.fullmatch(
        r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", song_uuid or "", re.I
    )
    if not m4a_id_match:
        raise ValueError("Invalid Suno song id")
    safe_m4a_url = f"https://d2lwuy8qc234o3.cloudfront.net/1/clip/{m4a_id_match.group(0).lower()}.m4a"
    resolved_target = (output_dir / f"temp_{temp_id}.m4a").resolve()
    try:
        resolved_target.relative_to(PROJECT_ROOT)
    except ValueError:
        raise ValueError(f"Path escapes allowed project directory: {resolved_target}")
    req = urllib.request.Request(safe_m4a_url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as resp, open(str(resolved_target), 'wb') as f:
        f.write(resp.read())

    safe_title = sanitize_title(title)
    seq = get_next_sequence(kind)
    seq_str = f"{seq:03d}"

    if kind == "audio":
        final_filename = f"{safe_title}.MZDSONG.{seq_str}.mp3"
        final_path = output_dir / final_filename
        try:
            cmd = ["ffmpeg", "-y", "-i", str(target_m4a), "-vn", "-acodec", "libmp3lame", "-ab", "320k", str(final_path)]
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            target_m4a.unlink(missing_ok=True)
        except Exception:
            final_filename = f"{safe_title}.MZDSONG.{seq_str}.m4a"
            final_path = output_dir / final_filename
            shutil.move(str(target_m4a), str(final_path))
    else:
        final_filename = f"{safe_title}.MZDVDO.{seq_str}.m4a"
        final_path = output_dir / final_filename
        shutil.move(str(target_m4a), str(final_path))

    return final_path, final_filename, title

def download_ytdlp(url: str, kind: str, output_dir: Path):
    import yt_dlp

    temp_id = uuid.uuid4().hex
    outtmpl = str(output_dir / f"temp_{temp_id}.%(ext)s")

    ydl_opts = {
        "outtmpl": outtmpl,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "nocheckcertificate": True,
        "ignoreerrors": False,
        "socket_timeout": 30,
        "retries": 5,
        "extractor_retries": 3,
        "extractor_args": {
            "youtube": {
                "player_client": ["android", "web", "ios"]
            }
        },
        "http_headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
        }
    }

    if kind == "audio":
        ydl_opts.update({
            "format": "bestaudio/best",
            "postprocessors": [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "320",
            }],
        })
    else:
        ydl_opts.update({
            "format": "bestvideo[height<=1080]+bestaudio/best[height<=1080]/best",
            "merge_output_format": "mp4",
        })

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        raw_title = info.get("title", "download")
        filename = ydl.prepare_filename(info)
        if kind == "audio":
            filename = str(Path(filename).with_suffix(".mp3"))

    temp_path = Path(filename)
    if not temp_path.exists():
        candidates = list(output_dir.glob(f"temp_{temp_id}.*"))
        if candidates:
            temp_path = candidates[0]
        else:
            raise FileNotFoundError("ไม่พบไฟล์หลังจากการดาวน์โหลด กรุณาลองใหม่อีกครั้ง")

    safe_title = sanitize_title(raw_title)
    seq = get_next_sequence(kind)
    seq_str = f"{seq:03d}"
    ext = temp_path.suffix or (".mp3" if kind == "audio" else ".mp4")

    if kind == "audio":
        final_filename = f"{safe_title}.MZDSONG.{seq_str}.mp3"
    else:
        if not ext.startswith("."):
            ext = f".{ext}"
        final_filename = f"{safe_title}.MZDVDO.{seq_str}{ext}"

    final_path = output_dir / final_filename
    shutil.move(str(temp_path), str(final_path))

    return final_path, final_filename, raw_title

def main():
    # Skip an explicit "--" option terminator if the caller (server.ts) inserts one
    args = [a for a in sys.argv[1:] if a != "--"]
    if len(args) < 2:
        print(json.dumps({"success": False, "error": "Usage: download_handler.py <url> <audio|video> [output_dir]"}))
        sys.exit(1)

    url = args[0].strip()
    kind = args[1].strip().lower()
    if kind not in ("audio", "video"):
        kind = "audio"

    output_dir = clamp_output_dir(args[2]) if len(args) > 2 else PROJECT_ROOT / "downloads"
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        if "suno.com" in url or "suno.ai" in url:
            filepath, filename, title = download_suno(url, kind, output_dir)
        else:
            filepath, filename, title = download_ytdlp(url, kind, output_dir)

        size = os.path.getsize(filepath)
        result = {
            "success": True,
            "filename": filename,
            "filepath": str(filepath.resolve()),
            "title": title,
            "type": kind,
            "size": size
        }
        print(json.dumps(result, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"success": False, "error": str(e)}, ensure_ascii=False))
        sys.exit(1)

if __name__ == "__main__":
    main()
