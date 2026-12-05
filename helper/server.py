#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ViralFrame 5.0 本地安全全能小助手（零重依赖 · 无需 ffmpeg）
- 仅依赖 Python 标准库 + 本机 yt-dlp
- 安全与能力：
  1. 彻底移除 Access-Control-Allow-Origin: * 与 --no-check-certificates
  2. 仅允许 localhost / 127.0.0.1 / null Origin，并颁发启动期随机 X-VF-Token 保护所有写操作与代理路由
  3. POST /api/llm-proxy：本地无跨域转发 + 原生 SSE 实时 flush；遇 Google Gemini 原生路径自动切换 x-goog-api-key 请求头（不发 Bearer）；严守域名白名单 + 禁跟 3xx + 公网 IP 校验 + SNIHTTPSConnection
  4. POST /api/transcribe：请求体放宽至 8MB，兼容 URL 抓音、JSON base64 WAV 与 multipart/form-data 本地 WAV 上传，透传 Whisper verbose_json segments
  5. yt-dlp 强制优先 H.264（avc1）防黑屏，保留字幕时间轴输出 [MM:SS] 台词与结构化 subtitleSegments
"""

from __future__ import annotations

import argparse
import base64
import http.client
import ipaddress
import json
import mimetypes
import os
import re
import secrets
import shutil
import socket
import ssl
import subprocess
import tempfile
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

DEFAULT_PORT = 8788
CACHE_DIR = Path(tempfile.gettempdir()) / "viralframe_media_cache"
CACHE_TTL_SECONDS = 30 * 60
MAX_DOWNLOAD_MB = 120
MAX_TRANSCRIBE_BYTES = 8 * 1024 * 1024
TOTAL_EXTRACT_BUDGET_SEC = 88
ALLOWED_COOKIE_BROWSERS = {"edge", "chrome", "firefox"}

# 仅允许已验证的主流 AI API 主机后缀（同时支持本机 11434 Ollama）
ALLOWED_LLM_HOST_SUFFIXES = (
    "dashscope.aliyuncs.com",
    "volces.com",
    "generativelanguage.googleapis.com",
    "api.openai.com",
    "openrouter.ai",
    "api.siliconflow.cn",
    "api.deepseek.com",
    "api.moonshot.cn",
    "open.bigmodel.cn",
    "api.anthropic.com",
    "api.groq.com",
    "api.together.xyz",
    "api.fireworks.ai",
    "api.mistral.ai",
    "api.x.ai",
)

URL_PATTERN = re.compile(r"https?://[^\s<>\"'，。！？；：、（）【】《》]+", re.IGNORECASE)
_YTDLP_CACHE: tuple[bool, str] | None = None
HELPER_TOKEN = secrets.token_urlsafe(24)


def ensure_cache_dir() -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return CACHE_DIR


def cleanup_old_cache() -> None:
    if not CACHE_DIR.exists():
        return
    now = time.time()
    for item in CACHE_DIR.iterdir():
        try:
            if item.is_file() and (now - item.stat().st_mtime > CACHE_TTL_SECONDS):
                item.unlink(missing_ok=True)
        except OSError:
            pass


def get_ytdlp_info(force_refresh: bool = False) -> tuple[bool, str]:
    global _YTDLP_CACHE
    if _YTDLP_CACHE is not None and not force_refresh:
        return _YTDLP_CACHE
    exe = shutil.which("yt-dlp")
    if not exe:
        _YTDLP_CACHE = (False, "")
        return _YTDLP_CACHE
    try:
        proc = subprocess.run(
            [exe, "--version"],
            capture_output=True,
            text=True,
            timeout=10,
            encoding="utf-8",
            errors="replace",
        )
        res = (proc.returncode == 0, (proc.stdout or "").strip())
        if res[0]:
            _YTDLP_CACHE = res
        return res
    except Exception:
        return (True, "已安装")


def is_allowed_origin(origin: str) -> bool:
    if not origin or origin == "null":
        return True
    try:
        parsed = urlparse(origin)
        if parsed.scheme not in ("http", "https"):
            return False
        host = (parsed.hostname or "").lower()
        return host in ("127.0.0.1", "localhost")
    except Exception:
        return False


def is_allowed_llm_host(hostname: str, port: int | None) -> tuple[bool, bool]:
    """返回 (是否放行, 是否为允许的本机 Ollama 11434 端口)"""
    host = (hostname or "").lower().strip(".")
    if host in ("127.0.0.1", "localhost") and port == 11434:
        return (True, True)
    for suffix in ALLOWED_LLM_HOST_SUFFIXES:
        if host == suffix or host.endswith("." + suffix):
            return (True, False)
    return (False, False)


def is_gemini_native_url(parsed) -> bool:
    """判断是否为 Google Gemini 原生 API 路径（需走 x-goog-api-key，禁发 Bearer）"""
    host = (parsed.hostname or "").lower().strip(".")
    path = (parsed.path or "").lower()
    is_google = host == "generativelanguage.googleapis.com" or host.endswith(".generativelanguage.googleapis.com")
    return is_google and "/openai/" not in path and not path.endswith("/openai")


def parse_multipart_form_data(content_type: str, raw_body: bytes) -> tuple[dict[str, str], dict[str, tuple[str, str, bytes]]]:
    """
    零外部依赖解析 multipart/form-data（兼容 Python 3.9~3.14，不依赖已废弃的 cgi 模块）。
    返回 (fields: {name: text}, files: {name: (filename, mime_type, raw_bytes)})
    """
    fields: dict[str, str] = {}
    files: dict[str, tuple[str, str, bytes]] = {}
    m = re.search(r'boundary=(?:"([^"]+)"|([^;\s]+))', content_type or "", re.IGNORECASE)
    if not m:
        return fields, files
    boundary_str = (m.group(1) or m.group(2) or "").strip()
    if not boundary_str:
        return fields, files
    delim = ("--" + boundary_str).encode("latin-1", errors="ignore")
    chunks = raw_body.split(delim)
    for chunk in chunks[1:]:
        if chunk.startswith(b"--"):
            break
        if chunk.startswith(b"\r\n"):
            chunk = chunk[2:]
        elif chunk.startswith(b"\n"):
            chunk = chunk[1:]
        if chunk.endswith(b"\r\n"):
            chunk = chunk[:-2]
        elif chunk.endswith(b"\n"):
            chunk = chunk[:-1]
        sep_idx = chunk.find(b"\r\n\r\n")
        sep_len = 4
        if sep_idx == -1:
            sep_idx = chunk.find(b"\n\n")
            sep_len = 2
        if sep_idx == -1:
            continue
        header_raw = chunk[:sep_idx].decode("utf-8", errors="replace")
        part_data = chunk[sep_idx + sep_len :]
        disp = ""
        part_ctype = "application/octet-stream"
        for hline in header_raw.splitlines():
            if ":" not in hline:
                continue
            hk, hv = hline.split(":", 1)
            hkl = hk.strip().lower()
            if hkl == "content-disposition":
                disp = hv.strip()
            elif hkl == "content-type":
                part_ctype = hv.strip()
        name_m = re.search(r'name="([^"]+)"', disp)
        if not name_m:
            continue
        field_name = name_m.group(1)
        fn_m = re.search(r'filename="([^"]*)"', disp)
        if fn_m:
            fname = os.path.basename(fn_m.group(1)) or "audio.wav"
            files[field_name] = (fname, part_ctype, part_data)
        else:
            fields[field_name] = part_data.decode("utf-8", errors="replace").strip()
    return fields, files


def resolve_safe_public_ip(hostname: str, port: int) -> str:
    """
    先解析 DNS 并逐条校验公网 IP，彻底拦截私网/环回/保留段，防 DNS Rebinding 与 SSRF。
    """
    infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    for info in infos:
        ip_str = info[4][0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                continue
            return ip_str
        except ValueError:
            continue
    raise ValueError(f"目标域名 {hostname} 解析不到合法公网地址，已按安全策略拦截")


class SNIHTTPSConnection(http.client.HTTPSConnection):
    """直连已校验公网 IP，但保持真实 hostname 作为 TLS SNI 与证书校验目标，防 DNS Rebinding"""

    def __init__(self, resolved_ip: str, sni_host: str, port: int = 443, timeout: float = 90.0):
        ctx = ssl.create_default_context()
        super().__init__(resolved_ip, port=port, timeout=timeout, context=ctx)
        self._sni_host = sni_host
        self._resolved_ip = resolved_ip

    def connect(self) -> None:
        raw_sock = socket.create_connection((self._resolved_ip, self.port), self.timeout)
        self.sock = self._context.wrap_socket(raw_sock, server_hostname=self._sni_host)


def extract_first_url(raw_text: str) -> str:
    match = URL_PATTERN.search((raw_text or "").strip())
    if not match:
        return ""
    return match.group(0).rstrip(".,;:!?，。！？、）】」'\"")


def detect_platform_label(url: str) -> str:
    lower = url.lower()
    if "douyin.com" in lower or "iesdouyin.com" in lower:
        return "抖音"
    if "bilibili.com" in lower or "b23.tv" in lower:
        return "B站"
    if "xiaohongshu.com" in lower or "xhslink.com" in lower:
        return "小红书"
    if "youtube.com" in lower or "youtu.be" in lower:
        return "YouTube"
    if "kuaishou.com" in lower:
        return "快手"
    if "tiktok.com" in lower:
        return "TikTok"
    return "网页视频"


_SUB_TS_RE = re.compile(
    r"(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?"
)


def _parse_sub_timestamp(raw_ts: str) -> float | None:
    m = _SUB_TS_RE.search((raw_ts or "").strip())
    if not m:
        return None
    hh = int(m.group(1) or 0)
    mm = int(m.group(2) or 0)
    ss = int(m.group(3) or 0)
    ms_str = (m.group(4) or "0").ljust(3, "0")[:3]
    ms = int(ms_str)
    return round(hh * 3600 + mm * 60 + ss + ms / 1000.0, 2)


def _format_mmss(sec: float) -> str:
    total = max(0, int(round(sec)))
    return f"{total // 60:02d}:{total % 60:02d}"


def _clean_sub_line(text: str) -> str:
    s = re.sub(r"<[^>]+>", "", text or "")
    s = re.sub(r"\{\\[^}]*\}", "", s)
    s = s.replace("\\N", " ").replace("\\n", " ")
    return re.sub(r"\s+", " ", s).strip()


def parse_subtitle_segments(raw: str, max_chars: int = 3600, max_segments: int = 240) -> tuple[str, list[dict]]:
    """
    解析 SRT / VTT / ASS 字幕并保留真实时间轴：
    - 返回 (带 [MM:SS] 秒数标记的简洁文本, 结构化列表 [{s, e, text}])
    - 自动去重相邻相同滚动台词
    """
    segments: list[dict] = []
    plain_lines: list[str] = []
    raw_lines = (raw or "").replace("\r\n", "\n").replace("\r", "\n").splitlines()

    cur_start: float | None = None
    cur_end: float | None = None
    cur_buf: list[str] = []

    def flush_cue() -> None:
        nonlocal cur_start, cur_end, cur_buf
        if cur_start is None or not cur_buf:
            cur_start = None
            cur_end = None
            cur_buf = []
            return
        text = _clean_sub_line(" ".join(cur_buf))
        if text:
            s_val = round(cur_start, 2)
            e_val = round(cur_end if (cur_end is not None and cur_end >= cur_start) else cur_start + 1.5, 2)
            if segments and segments[-1]["text"] == text:
                segments[-1]["e"] = max(segments[-1]["e"], e_val)
            elif segments and text.startswith(segments[-1]["text"]) and len(text) - len(segments[-1]["text"]) > 1 and (s_val - segments[-1]["s"]) < 4.0:
                # 处理 YouTube/VTT 逐字滚动重复前缀
                segments[-1]["text"] = text
                segments[-1]["e"] = max(segments[-1]["e"], e_val)
            elif len(segments) < max_segments:
                segments.append({"s": s_val, "e": e_val, "text": text})
        cur_start = None
        cur_end = None
        cur_buf = []

    in_note_or_style = False
    for line in raw_lines:
        s = line.strip()
        if not s:
            flush_cue()
            in_note_or_style = False
            continue
        upper = s.upper()
        if upper.startswith(("WEBVTT", "KIND:", "LANGUAGE:", "[SCRIPT INFO]", "[V4+ STYLES]", "[EVENTS]", "FORMAT:")):
            continue
        if upper.startswith(("NOTE", "STYLE", "REGION")):
            flush_cue()
            in_note_or_style = True
            continue
        if in_note_or_style:
            continue

        # ASS Dialogue 行
        if s.startswith("Dialogue:"):
            flush_cue()
            parts = s.split(",", 9)
            if len(parts) >= 10:
                st = _parse_sub_timestamp(parts[1])
                ed = _parse_sub_timestamp(parts[2])
                txt = _clean_sub_line(parts[9])
                if st is not None and txt:
                    e_val = ed if (ed is not None and ed >= st) else round(st + 1.5, 2)
                    if segments and segments[-1]["text"] == txt:
                        segments[-1]["e"] = max(segments[-1]["e"], e_val)
                    elif len(segments) < max_segments:
                        segments.append({"s": round(st, 2), "e": round(e_val, 2), "text": txt})
            continue

        # SRT / VTT 时间轴行（保留时间轴不再粗暴丢弃）
        if "-->" in s:
            flush_cue()
            left, right = s.split("-->", 1)
            st = _parse_sub_timestamp(left)
            ed = _parse_sub_timestamp(right)
            if st is not None:
                cur_start = st
                cur_end = ed
            continue

        # 纯数字序号行（如 SRT 的 cue id）
        if re.match(r"^\d+$", s) and cur_start is None:
            continue

        cleaned = _clean_sub_line(s)
        if not cleaned:
            continue
        if cur_start is not None:
            if not cur_buf or cur_buf[-1] != cleaned:
                cur_buf.append(cleaned)
        else:
            if not plain_lines or plain_lines[-1] != cleaned:
                plain_lines.append(cleaned)

    flush_cue()

    if segments:
        formatted_lines = []
        total_len = 0
        for seg in segments:
            entry = f"[{_format_mmss(seg['s'])}] {seg['text']}"
            if total_len + len(entry) + 1 > max_chars:
                break
            formatted_lines.append(entry)
            total_len += len(entry) + 1
        return ("\n".join(formatted_lines).strip(), segments)

    joined_plain = re.sub(r"\s{2,}", " ", " ".join(plain_lines)).strip()
    return (joined_plain[:max_chars], [])


def clean_subtitle_text(raw: str, max_chars: int = 2400) -> str:
    formatted, _ = parse_subtitle_segments(raw, max_chars=max_chars)
    return formatted


def read_extracted_subtitles_with_segments(file_id: str) -> tuple[str, list[dict]]:
    sub_exts = (".srt", ".vtt", ".ass")
    candidates = sorted(
        [p for p in CACHE_DIR.glob(f"{file_id}.*") if p.suffix.lower() in sub_exts],
        key=lambda p: (0 if "zh" in p.name.lower() else 1, -p.stat().st_size),
    )
    for sub_path in candidates:
        try:
            text = sub_path.read_text(encoding="utf-8", errors="replace")
            formatted, segments = parse_subtitle_segments(text)
            if formatted:
                return formatted, segments
        except OSError:
            continue
    return "", []


def read_extracted_subtitles(file_id: str) -> str:
    formatted, _ = read_extracted_subtitles_with_segments(file_id)
    return formatted


def translate_ytdlp_error(stderr: str, platform: str) -> tuple[str, str]:
    msg = (stderr or "").strip()
    lower = msg.lower()
    if "could not copy chrome cookie" in lower or "dpapi" in lower or "cookie database" in lower:
        return (
            "读取浏览器 Cookie 失败（浏览器正在运行锁定了本地 Cookie 文件）。",
            "可先关闭浏览器重试，或切回「不读取 Cookie」后直接下载视频拖入网页。",
        )
    if any(k in lower for k in ("cookies", "login", "fresh cookies", "sign in")):
        return (
            f"{platform}当前链接需要登录态验证。",
            "建议 1：在「设置 → 本地助手」开启 Edge/Chrome 登录态；\n建议 2：保存原视频后直接拖进工作台，1 秒完成智能切镜与色卡体检。",
        )
    if "unsupported url" in lower:
        return ("暂不支持直接解析此网页链接。", "把视频另存为 MP4 拖进页面，或粘贴截图照样能精准反推。")
    if any(k in lower for k in ("http error 403", "403 forbidden", "412")):
        return (f"{platform}触发临时防爬拦截（403/412）。", "尝试开启本机浏览器 Cookie，或保存视频文件拖入网页。")
    if "file is larger than" in lower or "max-filesize" in lower:
        return (f"视频体积超过了 {MAX_DOWNLOAD_MB}MB 限制。", "请下载到本地后直接拖入网页（支持自动截取 60s 黄金片段）。")
    if "timed out" in lower:
        return ("网络下载超时。", "请检查网络后重试，或直接拖入本地视频文件。")
    short_err = msg.splitlines()[-1][:150] if msg else "未知解析错误"
    return (f"解析失败：{short_err}", "提示：可开启本机 Cookie，或直接拖入视频文件 100% 搞定。")


class ViralFrameHelperHandler(BaseHTTPRequestHandler):
    server_version = "ViralFrameHelper/5.0"

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        print(f"[Helper] {self.address_string()} - {format % args}")

    def _get_cors_origin(self) -> str:
        origin = self.headers.get("Origin", "")
        if is_allowed_origin(origin):
            return origin if origin else "null"
        return ""

    def send_cors_headers(self) -> None:
        allowed = self._get_cors_origin()
        if allowed:
            self.send_header("Access-Control-Allow-Origin", allowed)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-VF-Token")
        self.send_header("Cache-Control", "no-store")

    def _check_origin_and_token(self, require_token: bool = True) -> bool:
        origin = self.headers.get("Origin", "")
        if origin and not is_allowed_origin(origin):
            self.send_json(403, {"ok": False, "error": "安全拦截：禁止非本机来源访问本地助手"})
            return False
        if require_token:
            tok = self.headers.get("X-VF-Token", "")
            if tok != HELPER_TOKEN:
                self.send_json(401, {"ok": False, "error": "安全鉴权失败：缺少或无效的 X-VF-Token，请刷新工作台重新握手"})
                return False
        return True

    def send_json(self, status: int, payload: dict, close_conn: bool = False) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        try:
            self.send_response(status)
            self.send_cors_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            if close_conn:
                self.send_header("Connection", "close")
                self.close_connection = True
            self.end_headers()
            self.wfile.write(raw)
            self.wfile.flush()
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass

    def do_OPTIONS(self) -> None:  # noqa: N802
        if self.headers.get("Origin") and not is_allowed_origin(self.headers.get("Origin", "")):
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        self.send_cors_headers()
        self.end_headers()

    def do_HEAD(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path.startswith("/media/"):
            self.handle_media(path[len("/media/") :], head_only=True)
            return
        self.send_response(404)
        self.send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path == "/health":
            if not self._check_origin_and_token(require_token=False):
                return
            has_ytdlp, ver = get_ytdlp_info()
            self.send_json(
                200,
                {
                    "ok": True,
                    "ytDlp": has_ytdlp,
                    "version": ver,
                    "helperVersion": "5.0",
                    "port": self.server.server_port,
                    "token": HELPER_TOKEN,
                    "maxTranscribeBytes": MAX_TRANSCRIBE_BYTES,
                    "features": [
                        "video-h264",
                        "subtitles",
                        "subtitles-timeline",
                        "browser-cookie",
                        "llm-proxy-sse",
                        "gemini-native-auth",
                        "audio-asr",
                        "audio-asr-wav-8mb",
                    ],
                    "cacheDir": str(CACHE_DIR),
                },
            )
            return

        if path.startswith("/media/"):
            self.handle_media(path[len("/media/") :], head_only=False)
            return

        self.send_json(404, {"ok": False, "error": "Not found"})

    def run_ytdlp(
        self,
        url: str,
        out_tpl: str,
        cookie_browser: str = "",
        with_subs: bool = True,
        timeout_sec: float = 45.0,
    ) -> subprocess.CompletedProcess:
        cmd = [
            "yt-dlp",
            "--no-playlist",
            "--no-warnings",
            "-f",
            "best[ext=mp4][vcodec^=avc1][height<=720]/best[ext=mp4][height<=720]/best[ext=mp4]/best",
            "--max-filesize",
            f"{MAX_DOWNLOAD_MB}M",
            "--print-json",
            "-o",
            out_tpl,
        ]
        if with_subs:
            cmd.extend(
                [
                    "--write-sub",
                    "--write-auto-sub",
                    "--sub-lang",
                    "zh-Hans,zh-CN,zh,en",
                    "--sub-format",
                    "srt/vtt/best",
                    "--ignore-errors",
                ]
            )
        if cookie_browser in ALLOWED_COOKIE_BROWSERS:
            cmd.extend(["--cookies-from-browser", cookie_browser])
        cmd.append(url)

        return subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=max(8.0, timeout_sec),
            encoding="utf-8",
            errors="replace",
        )

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if not self._check_origin_and_token(require_token=True):
            return
        if path == "/extract":
            self.handle_extract()
            return
        if path == "/api/llm-proxy":
            self.handle_llm_proxy()
            return
        if path == "/api/transcribe":
            self.handle_transcribe()
            return
        self.send_json(404, {"ok": False, "error": "Not found"})

    def handle_extract(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 64 * 1024:
            self.send_json(400, {"ok": False, "error": "请求内容为空或过长"})
            return

        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self.send_json(400, {"ok": False, "error": "JSON 请求格式错误"})
            return

        raw_input = str(body.get("url") or "")
        cookie_browser = str(body.get("cookieBrowser") or "").strip().lower()
        if cookie_browser not in ALLOWED_COOKIE_BROWSERS:
            cookie_browser = ""

        url = extract_first_url(raw_input)
        if not url:
            self.send_json(400, {"ok": False, "error": "未识别到有效的 http/https 视频链接", "tip": "请粘贴完整分享口令或链接。"})
            return

        has_ytdlp, _ = get_ytdlp_info()
        if not has_ytdlp:
            self.send_json(500, {"ok": False, "error": "本机尚未安装 yt-dlp 命令", "tip": "请在终端运行 pip install -U yt-dlp 后重启。"})
            return

        ensure_cache_dir()
        cleanup_old_cache()

        file_id = uuid.uuid4().hex[:12]
        out_tpl = str(CACHE_DIR / f"{file_id}.%(ext)s")
        platform = detect_platform_label(url)
        cookie_fallback_note = ""
        deadline = time.monotonic() + TOTAL_EXTRACT_BUDGET_SEC

        try:
            proc = self.run_ytdlp(url, out_tpl, cookie_browser=cookie_browser, with_subs=True, timeout_sec=min(45.0, deadline - time.monotonic()))
            stderr_low = (proc.stderr or "").lower()
            # 仅在明确出现 Cookie 锁定报错且时间预算充足时回退无 Cookie
            if not self._find_video_files(file_id) and cookie_browser and any(k in stderr_low for k in ("cookie", "dpapi", "database")):
                rem = deadline - time.monotonic()
                if rem > 12:
                    proc_retry = self.run_ytdlp(url, out_tpl, cookie_browser="", with_subs=True, timeout_sec=min(35.0, rem))
                    if self._find_video_files(file_id):
                        proc = proc_retry
                        cookie_fallback_note = f"（读取 {cookie_browser} 登录态受阻，已自动切换无 Cookie 抓取成功）"
            # 若仍未出片且尚有时间，去字幕保底抓一次
            if not self._find_video_files(file_id):
                rem = deadline - time.monotonic()
                if rem > 12:
                    proc_plain = self.run_ytdlp(url, out_tpl, cookie_browser="", with_subs=False, timeout_sec=rem)
                    if self._find_video_files(file_id):
                        proc = proc_plain
        except subprocess.TimeoutExpired:
            self.send_json(504, {"ok": False, "error": "解析下载超过 90 秒总预算已中止", "tip": "建议下载到本地后直接拖入网页抽帧。"})
            return
        except Exception as exc:
            self.send_json(500, {"ok": False, "error": f"执行解析出错：{exc}"})
            return

        matched_files = self._find_video_files(file_id)
        if not matched_files:
            err_msg, tip = translate_ytdlp_error(proc.stderr, platform)
            self.send_json(422, {"ok": False, "error": err_msg, "tip": tip, "raw": (proc.stderr or "")[-300:]})
            return

        media_file = matched_files[0]
        subtitles_text, subtitle_segments = read_extracted_subtitles_with_segments(file_id)

        meta_json = {}
        for line in reversed((proc.stdout or "").splitlines()):
            line = line.strip()
            if line.startswith("{") and line.endswith("}"):
                try:
                    meta_json = json.loads(line)
                    break
                except Exception:
                    pass

        tags = meta_json.get("tags") or []
        if not isinstance(tags, list):
            tags = []

        port = self.server.server_port
        self.send_json(
            200,
            {
                "ok": True,
                "id": file_id,
                "platform": platform,
                "title": meta_json.get("title") or "",
                "description": (meta_json.get("description") or "")[:600],
                "tags": [str(t) for t in tags[:10]],
                "subtitles": subtitles_text,
                "subtitleSegments": subtitle_segments,
                "uploader": meta_json.get("uploader") or meta_json.get("channel") or "",
                "duration": meta_json.get("duration") or 0,
                "filename": media_file.name,
                "note": cookie_fallback_note,
                "videoUrl": f"http://127.0.0.1:{port}/media/{media_file.name}",
            },
        )

    def handle_llm_proxy(self) -> None:
        """
        本地安全大模型转发代理（支持 SSE 实时流式透传，彻底消灭浏览器 CORS 限制）
        严格安全防线：域名白名单 + 禁跟 302 重定向 + 先解析公网 IP 防 DNS Rebinding/SSRF
        """
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 24 * 1024 * 1024:
            self.send_json(400, {"ok": False, "error": "代理请求体为空或超出 24MB 限制"})
            return

        try:
            req_data = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self.send_json(400, {"ok": False, "error": "代理 JSON 解析失败"})
            return

        target_url = str(req_data.get("targetUrl") or "").strip()
        api_key = str(req_data.get("apiKey") or "").strip()
        payload = req_data.get("payload")
        if not target_url or not isinstance(payload, dict):
            self.send_json(400, {"ok": False, "error": "缺少 targetUrl 或 payload"})
            return

        parsed = urlparse(target_url)
        if parsed.scheme not in ("http", "https"):
            self.send_json(400, {"ok": False, "error": "仅允许 http/https 目标地址"})
            return

        hostname = (parsed.hostname or "").lower()
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        allowed, is_ollama = is_allowed_llm_host(hostname, port)
        if not allowed:
            self.send_json(
                403,
                {
                    "ok": False,
                    "error": f"安全策略拦截：主机 {hostname} 不在主流大模型代理白名单内",
                    "tip": "支持通义千问、豆包方舟、Gemini、OpenAI、OpenRouter、硅基流动、DeepSeek、智谱、Kimi 或本机 Ollama (11434)。",
                },
            )
            return

        if parsed.scheme == "http" and not is_ollama:
            self.send_json(403, {"ok": False, "error": "公网大模型接口必须使用 https 加密协议"})
            return

        conn = None
        try:
            if is_ollama:
                conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=120)
            else:
                safe_ip = resolve_safe_public_ip(hostname, port)
                conn = SNIHTTPSConnection(safe_ip, sni_host=hostname, port=port, timeout=120)

            path_q = parsed.path or "/v1/chat/completions"
            if parsed.query:
                path_q = f"{path_q}?{parsed.query}"

            out_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            host_header = hostname if port in (80, 443) else f"{hostname}:{port}"
            gemini_native = is_gemini_native_url(parsed)
            headers = {
                "Host": host_header,
                "Content-Type": "application/json",
                "Accept": "text/event-stream, application/json",
                "Content-Length": str(len(out_body)),
            }
            if api_key:
                if gemini_native:
                    # 红队防爆锁 ①：Gemini 原生接口使用 x-goog-api-key，绝不发送 Bearer
                    headers["x-goog-api-key"] = api_key
                else:
                    headers["Authorization"] = f"Bearer {api_key}"

            conn.request("POST", path_q, body=out_body, headers=headers)
            upstream = conn.getresponse()

            # 严禁跟随 3xx 重定向防止 SSRF 跳转内网
            if upstream.status in (301, 302, 303, 307, 308):
                self.send_json(502, {"ok": False, "error": "上游接口返回重定向，按安全策略已拒绝跟随"})
                return

            ctype = upstream.getheader("Content-Type") or "application/json; charset=utf-8"
            is_sse_req = (
                bool(payload.get("stream"))
                or "alt=sse" in (parsed.query or "").lower()
                or ":streamgeneratecontent" in (parsed.path or "").lower()
            )
            is_sse = "text/event-stream" in ctype.lower() or is_sse_req

            self.send_response(upstream.status)
            self.send_cors_headers()
            self.send_header("Content-Type", ctype)
            if is_sse:
                self.send_header("X-Accel-Buffering", "no")
            self.end_headers()

            while True:
                chunk = upstream.read(2048 if is_sse else 16384)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except ValueError as ve:
            self.send_json(403, {"ok": False, "error": str(ve)})
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass
        except Exception as exc:
            self.send_json(502, {"ok": False, "error": f"本地代理请求上游失败：{exc}"})
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    def handle_transcribe(self) -> None:
        """
        5.0 音频转写网关（8MB 上限，支持 URL 抓音 + 前端本地 16kHz WAV base64 / multipart 直传）：
        - 仍严守 X-VF-Token、本机 Origin、安全域名白名单、禁 3xx 重定向与 SNIHTTPSConnection 防 DNS Rebinding
        - 云端返回 Whisper verbose_json 时透传归一化 segments；否则返回 text
        """
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            self.send_json(400, {"ok": False, "error": "请求内容为空"})
            return
        if length > MAX_TRANSCRIBE_BYTES:
            # 消费少量/合理超限体并显式 Connection: close，避免 Windows TCP RST 吞掉 413 响应
            drain_rem = min(length, MAX_TRANSCRIBE_BYTES * 2)
            try:
                while drain_rem > 0:
                    chunk = self.rfile.read(min(65536, drain_rem))
                    if not chunk:
                        break
                    drain_rem -= len(chunk)
            except Exception:
                pass
            self.send_json(413, {"ok": False, "error": "音频请求体超出 8MB 安全限制"}, close_conn=True)
            return

        req_ctype = (self.headers.get("Content-Type") or "").strip()
        raw_body = self.rfile.read(length)

        url = ""
        asr_url = ""
        asr_key = ""
        asr_model = "FunAudioLLM/SenseVoiceSmall"
        language = ""
        response_format = ""
        audio_bytes: bytes | None = None
        audio_filename = "audio.wav"
        audio_mime = "audio/wav"

        if req_ctype.lower().startswith("multipart/form-data"):
            fields, files = parse_multipart_form_data(req_ctype, raw_body)
            url = extract_first_url(fields.get("url") or "")
            asr_url = (fields.get("asrUrl") or "").strip()
            asr_key = (fields.get("asrKey") or "").strip()
            asr_model = (fields.get("asrModel") or asr_model).strip()
            language = (fields.get("language") or "").strip()
            response_format = (fields.get("responseFormat") or "").strip()
            up_file = files.get("file") or files.get("audio")
            if up_file:
                audio_filename, audio_mime, audio_bytes = up_file
                if not audio_mime or audio_mime == "application/octet-stream":
                    audio_mime = mimetypes.guess_type(audio_filename)[0] or "audio/wav"
        else:
            try:
                body = json.loads(raw_body.decode("utf-8"))
            except Exception:
                self.send_json(400, {"ok": False, "error": "JSON 格式错误"})
                return
            url = extract_first_url(str(body.get("url") or ""))
            asr_url = str(body.get("asrUrl") or "").strip()
            asr_key = str(body.get("asrKey") or "").strip()
            asr_model = str(body.get("asrModel") or asr_model).strip()
            language = str(body.get("language") or "").strip()
            response_format = str(body.get("responseFormat") or "").strip()
            audio_b64 = str(body.get("audioBase64") or "").strip()
            if audio_b64:
                if audio_b64.startswith("data:") and "," in audio_b64:
                    meta_head, audio_b64 = audio_b64.split(",", 1)
                    mm = re.match(r"data:([^;]+)", meta_head, re.IGNORECASE)
                    if mm:
                        audio_mime = mm.group(1).strip()
                try:
                    audio_bytes = base64.b64decode(audio_b64, validate=False)
                except Exception:
                    self.send_json(400, {"ok": False, "error": "audioBase64 解码失败"})
                    return
                if not audio_bytes or len(audio_bytes) > MAX_TRANSCRIBE_BYTES:
                    self.send_json(400, {"ok": False, "error": "音频数据为空或超过 8MB 限制"})
                    return
                raw_fn = os.path.basename(str(body.get("filename") or "audio.wav"))
                audio_filename = re.sub(r"[^a-zA-Z0-9._-]", "_", raw_fn) or "audio.wav"
                if body.get("mimeType"):
                    audio_mime = str(body.get("mimeType")).strip()
                elif audio_mime == "audio/wav" and not audio_filename.lower().endswith(".wav"):
                    audio_mime = mimetypes.guess_type(audio_filename)[0] or "audio/wav"

        if not asr_url or not asr_key:
            self.send_json(400, {"ok": False, "error": "需提供云端 ASR 地址 (asrUrl) 与 API Key (asrKey)"})
            return
        if audio_bytes is None and not url:
            self.send_json(400, {"ok": False, "error": "需提供本地音频 (audioBase64/file) 或视频链接 (url)"})
            return

        parsed = urlparse(asr_url)
        hostname = (parsed.hostname or "").lower()
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        allowed, is_ollama = is_allowed_llm_host(hostname, port)
        if not allowed or (parsed.scheme != "https" and not is_ollama):
            self.send_json(403, {"ok": False, "error": "ASR 目标主机不在安全白名单或未使用 https"})
            return

        # 若未提供本地音频则回退 yt-dlp 免 ffmpeg 抓轻音频流
        if audio_bytes is None:
            ensure_cache_dir()
            aid = uuid.uuid4().hex[:10]
            out_tpl = str(CACHE_DIR / f"aud_{aid}.%(ext)s")
            try:
                subprocess.run(
                    [
                        "yt-dlp",
                        "--no-playlist",
                        "--no-warnings",
                        "-f",
                        "bestaudio[ext=m4a]/bestaudio",
                        "--max-filesize",
                        "25M",
                        "-o",
                        out_tpl,
                        url,
                    ],
                    capture_output=True,
                    text=True,
                    timeout=40,
                    encoding="utf-8",
                    errors="replace",
                )
                audio_files = list(CACHE_DIR.glob(f"aud_{aid}.*"))
                if not audio_files:
                    self.send_json(422, {"ok": False, "error": "未能抓取到音频流"})
                    return
                audio_path = audio_files[0]
                audio_bytes = audio_path.read_bytes()
                audio_filename = audio_path.name
                audio_mime = mimetypes.guess_type(audio_filename)[0] or "audio/mp4"
                audio_path.unlink(missing_ok=True)
            except Exception as exc:
                self.send_json(500, {"ok": False, "error": f"抓取视频音频失败：{exc}"})
                return

        def _post_asr(req_fmt: str) -> tuple[int, str]:
            boundary = f"----VFBoundary{secrets.token_hex(8)}"
            safe_fn = re.sub(r'["\r\n\\]', "_", audio_filename) or "audio.wav"
            parts = [
                f'--{boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\n{asr_model}\r\n'.encode("utf-8"),
            ]
            if language:
                parts.append(
                    f'--{boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\n{language}\r\n'.encode("utf-8")
                )
            if req_fmt:
                parts.append(
                    f'--{boundary}\r\nContent-Disposition: form-data; name="response_format"\r\n\r\n{req_fmt}\r\n'.encode("utf-8")
                )
            parts.extend(
                [
                    (
                        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{safe_fn}"\r\n'
                        f"Content-Type: {audio_mime}\r\n\r\n"
                    ).encode("utf-8"),
                    audio_bytes,
                    f"\r\n--{boundary}--\r\n".encode("utf-8"),
                ]
            )
            multipart_body = b"".join(parts)
            host_header = hostname if port in (80, 443) else f"{hostname}:{port}"
            path_q = parsed.path or "/v1/audio/transcriptions"
            if parsed.query:
                path_q = f"{path_q}?{parsed.query}"

            up_conn = None
            try:
                if is_ollama:
                    up_conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=75)
                else:
                    safe_ip = resolve_safe_public_ip(hostname, port)
                    up_conn = SNIHTTPSConnection(safe_ip, sni_host=hostname, port=port, timeout=75)
                up_conn.request(
                    "POST",
                    path_q,
                    body=multipart_body,
                    headers={
                        "Host": host_header,
                        "Authorization": f"Bearer {asr_key}",
                        "Content-Type": f"multipart/form-data; boundary={boundary}",
                        "Content-Length": str(len(multipart_body)),
                    },
                )
                resp = up_conn.getresponse()
                if resp.status in (301, 302, 303, 307, 308):
                    return 502, "上游 ASR 接口返回重定向，按安全策略已拒绝跟随"
                raw_text = resp.read().decode("utf-8", errors="replace")
                return resp.status, raw_text
            finally:
                if up_conn:
                    try:
                        up_conn.close()
                    except Exception:
                        pass

        try:
            want_fmt = response_format or ("verbose_json" if "whisper" in asr_model.lower() else "")
            status_code, raw = _post_asr(want_fmt)
            # 若某些兼容接口不支持 verbose_json，自动降级为默认 json 重试一次
            if status_code == 400 and want_fmt == "verbose_json" and any(k in raw.lower() for k in ("response_format", "verbose_json", "format")):
                status_code, raw = _post_asr("")

            if status_code >= 400:
                self.send_json(status_code, {"ok": False, "error": f"云端 ASR 返回 {status_code}: {raw[:180]}"})
                return

            try:
                data = json.loads(raw)
            except Exception:
                # 某些接口可能直接返回纯文本
                self.send_json(200, {"ok": True, "text": raw.strip()})
                return

            text = str(data.get("text") or "").strip()
            result_payload: dict = {"ok": True, "text": text}
            raw_segs = data.get("segments")
            if isinstance(raw_segs, list) and raw_segs:
                norm_segs = []
                for seg in raw_segs:
                    if not isinstance(seg, dict):
                        continue
                    seg_txt = str(seg.get("text") or "").strip()
                    if not seg_txt:
                        continue
                    s_val = round(float(seg.get("start", seg.get("s", 0)) or 0), 2)
                    e_val = round(float(seg.get("end", seg.get("e", s_val + 1.0)) or (s_val + 1.0)), 2)
                    norm_segs.append({"s": s_val, "e": max(s_val, e_val), "start": s_val, "end": max(s_val, e_val), "text": seg_txt})
                if norm_segs:
                    result_payload["segments"] = norm_segs
            if data.get("duration") is not None:
                result_payload["duration"] = data.get("duration")
            if data.get("language"):
                result_payload["language"] = data.get("language")
            self.send_json(200, result_payload)
        except ValueError as ve:
            self.send_json(403, {"ok": False, "error": str(ve)})
        except Exception as exc:
            self.send_json(500, {"ok": False, "error": f"音频转写失败：{exc}"})

    @staticmethod
    def _find_video_files(file_id: str) -> list[Path]:
        ignored = {".part", ".ytdl", ".json", ".srt", ".vtt", ".ass", ".jpg", ".webp", ".png"}
        return sorted(
            [p for p in CACHE_DIR.glob(f"{file_id}.*") if p.is_file() and p.suffix.lower() not in ignored],
            key=lambda p: p.stat().st_size,
            reverse=True,
        )

    def handle_media(self, raw_name: str, head_only: bool = False) -> None:
        safe_name = os.path.basename(unquote(raw_name))
        if not safe_name or safe_name != raw_name:
            self.send_json(400, {"ok": False, "error": "非法文件名"})
            return
        target = CACHE_DIR / safe_name
        if not target.exists() or not target.is_file():
            self.send_json(404, {"ok": False, "error": "临时视频已过期或不存在"})
            return

        file_size = target.stat().st_size
        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "video/mp4"

        range_header = self.headers.get("Range")
        try:
            if range_header:
                m = re.match(r"bytes=(\d*)-(\d*)", range_header)
                if m and (m.group(1) or m.group(2)):
                    if not m.group(1) and m.group(2):
                        # 后缀区间 bytes=-500
                        suffix_len = min(int(m.group(2)), file_size)
                        start = max(0, file_size - suffix_len)
                        end = file_size - 1
                    else:
                        start = int(m.group(1))
                        end = int(m.group(2)) if m.group(2) else file_size - 1
                        end = min(end, file_size - 1)
                    if start <= end < file_size:
                        chunk_len = end - start + 1
                        self.send_response(206)
                        self.send_cors_headers()
                        self.send_header("Content-Type", ctype)
                        self.send_header("Accept-Ranges", "bytes")
                        self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                        self.send_header("Content-Length", str(chunk_len))
                        self.end_headers()
                        if not head_only:
                            with target.open("rb") as f:
                                f.seek(start)
                                remaining = chunk_len
                                while remaining > 0:
                                    buf = f.read(min(65536, remaining))
                                    if not buf:
                                        break
                                    self.wfile.write(buf)
                                    remaining -= len(buf)
                        return

            self.send_response(200)
            self.send_cors_headers()
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(file_size))
            self.end_headers()
            if not head_only:
                with target.open("rb") as f:
                    shutil.copyfileobj(f, self.wfile, 65536)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description="ViralFrame 5.0 本地安全全能助手（免 ffmpeg）")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="监听端口（默认 8788）")
    args = parser.parse_args()

    ensure_cache_dir()
    has_ytdlp, ver = get_ytdlp_info(force_refresh=True)
    print("=" * 64)
    print("  ViralFrame 5.0 本地安全全能助手已启动")
    print(f"  服务地址: http://127.0.0.1:{args.port} (仅限本机安全访问)")
    print(f"  yt-dlp 状态: {'就绪 (' + ver + ')' if has_ytdlp else '未检测到 yt-dlp，请先 pip install yt-dlp'}")
    print("  能力：H.264 抓取 + 时间轴字幕 + 8MB WAV ASR + Gemini 原生头/SSE 代理 + X-VF-Token 保护")
    print("=" * 64)

    server = ThreadingHTTPServer(("127.0.0.1", args.port), ViralFrameHelperHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在退出 ViralFrame 5.0 本地助手...")
        server.server_close()


if __name__ == "__main__":
    main()
