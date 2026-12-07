# -*- coding: utf-8 -*-
"""
Local speech/vocal transcription and lyric timestamp alignment engine
using faster-whisper + ffmpeg vocal bandpass preprocessing.
"""

import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import wave
import struct
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def find_ffmpeg() -> str | None:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    winget_glob = Path.home() / "AppData/Local/Microsoft/WinGet/Packages"
    if winget_glob.exists():
        for candidate in winget_glob.glob("Gyan.FFmpeg*/**/ffmpeg.exe"):
            return str(candidate)
    return None


def get_wav_duration_and_energy(wav_path: str) -> tuple[float, list[tuple[float, float, float]]]:
    """Read 16kHz mono WAV and compute 100ms RMS energy frames."""
    frames_energy: list[tuple[float, float, float]] = []
    try:
        with wave.open(wav_path, "rb") as wf:
            sr = wf.getframerate()
            n_channels = wf.getnchannels()
            n_frames = wf.getnframes()
            duration = n_frames / float(sr or 16000)
            step = max(1, int((sr or 16000) * 0.1))
            t = 0.0
            while True:
                raw = wf.readframes(step)
                if not raw:
                    break
                count = len(raw) // 2
                if count == 0:
                    break
                samples = struct.unpack(f"<{count}h", raw[: count * 2])
                if n_channels > 1:
                    samples = samples[::n_channels]
                sq = sum((s / 32768.0) ** 2 for s in samples)
                rms = math.sqrt(sq / max(1, len(samples)))
                dt = len(samples) / float(sr or 16000)
                frames_energy.append((t, t + dt, rms))
                t += dt
        return duration, frames_energy
    except Exception:
        return 0.0, []


def energy_in_range(frames: list[tuple[float, float, float]], start: float, end: float) -> int:
    if not frames:
        return 85
    vals = [rms for t0, t1, rms in frames if t1 >= start and t0 <= end]
    if not vals:
        return 80
    avg = sum(vals) / len(vals)
    # Normalize typical vocal RMS (0.01 .. 0.25) -> 58 .. 99
    score = int(round(max(55, min(99, 55 + (avg / 0.20) * 44))))
    return score


def split_segment_by_words(seg, max_dur: float = 5.5, max_chars: int = 58) -> list[dict]:
    """Split long Whisper segments into subtitle-friendly phrases using word timestamps."""
    text = (getattr(seg, "text", "") or "").strip()
    start = float(getattr(seg, "start", 0.0) or 0.0)
    end = float(getattr(seg, "end", start + 1.0) or (start + 1.0))
    if not text:
        return []

    words = getattr(seg, "words", None) or []
    if not words or (end - start <= max_dur and len(text) <= max_chars):
        return [{"startTime": round(start, 3), "endTime": round(max(start + 0.4, end), 3), "text": text}]

    chunks: list[dict] = []
    cur_words: list[str] = []
    cur_start: float | None = None
    cur_end: float = start

    for idx, w in enumerate(words):
        w_text = getattr(w, "word", "") or ""
        w_start = float(getattr(w, "start", cur_end) or cur_end)
        w_end = float(getattr(w, "end", w_start + 0.2) or (w_start + 0.2))
        if cur_start is None:
            cur_start = w_start

        gap = w_start - cur_end if cur_words else 0.0
        joined_len = sum(len(x) for x in cur_words) + len(w_text)
        cur_dur = w_end - cur_start

        should_split = (
            len(cur_words) > 0
            and (
                gap >= 0.35
                or cur_dur > max_dur
                or joined_len > max_chars
            )
        )
        if should_split:
            chunk_text = "".join(cur_words).strip()
            if chunk_text:
                chunks.append({
                    "startTime": round(cur_start, 3),
                    "endTime": round(max(cur_start + 0.4, cur_end), 3),
                    "text": chunk_text,
                })
            cur_words = [w_text]
            cur_start = w_start
            cur_end = w_end
        else:
            cur_words.append(w_text)
            cur_end = max(cur_end, w_end)

    if cur_words and cur_start is not None:
        chunk_text = "".join(cur_words).strip()
        if chunk_text:
            chunks.append({
                "startTime": round(cur_start, 3),
                "endTime": round(max(cur_start + 0.4, cur_end), 3),
                "text": chunk_text,
            })

    return chunks or [{"startTime": round(start, 3), "endTime": round(max(start + 0.4, end), 3), "text": text}]


def align_provided_lyrics(
    lines: list[str],
    whisper_chunks: list[dict],
    duration: float,
    energy_frames: list[tuple[float, float, float]],
) -> list[dict]:
    """Align user-provided lyric lines onto detected Whisper vocal segments & pause boundaries."""
    if not lines:
        return []

    # Build merged active vocal regions from Whisper segments (or fallback to energy envelope)
    regions: list[list[float]] = []
    for ch in whisper_chunks:
        s = max(0.0, float(ch["startTime"]))
        e = min(duration if duration > 0 else ch["endTime"], float(ch["endTime"]))
        if e <= s:
            continue
        if regions and s - regions[-1][1] < 0.8:
            regions[-1][1] = max(regions[-1][1], e)
        else:
            regions.append([s, e])

    # Collect pause boundaries from Whisper chunks for snapping
    pause_points = sorted({float(c["startTime"]) for c in whisper_chunks} | {float(c["endTime"]) for c in whisper_chunks})

    total_active = sum(e - s for s, e in regions)
    if total_active < len(lines) * 0.9:
        # Vocal detection too sparse (e.g. heavy music masked VAD) -> span from first voice to near track end
        first_t = regions[0][0] if regions else (2.5 if duration > 30 else 0.2)
        last_t = max(regions[-1][1] if regions else 0.0, max(first_t + len(lines) * 1.2, duration - 1.5))
        last_t = min(duration if duration > 0 else last_t, last_t)
        regions = [[first_t, last_t]]
        total_active = max(0.5, last_t - first_t)

    weights = [max(4, len(re.sub(r"[\s.,!?'\"()\-—]", "", ln))) for ln in lines]
    total_weight = float(sum(weights))

    def map_active_to_track(pos: float) -> float:
        rem = max(0.0, pos)
        for s, e in regions:
            span = e - s
            if rem <= span:
                return s + rem
            rem -= span
        return regions[-1][1]

    def snap_boundary(t: float, min_t: float, max_t: float) -> float:
        best = t
        best_dist = 0.45
        for pt in pause_points:
            if pt <= min_t + 0.35 or pt >= max_t - 0.1:
                continue
            d = abs(pt - t)
            if d < best_dist:
                best_dist = d
                best = pt
        return best

    cues: list[dict] = []
    cursor = 0.0
    for idx, ln in enumerate(lines):
        share = (weights[idx] / total_weight) * total_active
        raw_start = map_active_to_track(cursor)
        cursor += share
        raw_end = map_active_to_track(cursor)

        start_t = raw_start if idx == 0 else max(cues[-1]["endTime"] + 0.05, raw_start)
        if idx < len(lines) - 1:
            end_t = snap_boundary(raw_end, start_t, raw_end + 0.5)
        else:
            end_t = raw_end
        end_t = max(start_t + 0.6, end_t - 0.05)
        if duration > 0:
            end_t = min(duration, end_t)
            if end_t <= start_t:
                start_t = max(0.0, duration - 0.6)
                end_t = duration

        cues.append({
            "id": idx + 1,
            "startTime": round(start_t, 3),
            "endTime": round(end_t, 3),
            "text": ln,
            "vocalEnergy": energy_in_range(energy_frames, start_t, end_t),
        })
    return cues


def load_whisper_model(preferred: str = "small"):
    from faster_whisper import WhisperModel

    order = ["small", "base", "tiny"] if preferred == "small" else ["base", "tiny", "small"]
    for size in order:
        try:
            return WhisperModel(size, device="cpu", compute_type="int8", local_files_only=True), size
        except Exception:
            continue
    # Fallback allowing download if no local cache exists
    return WhisperModel("base", device="cpu", compute_type="int8"), "base"


def run_transcription(payload: dict) -> dict:
    audio_path = payload.get("audio_path", "")
    language = (payload.get("language") or "auto").strip().lower()
    provided_lyrics = (payload.get("provided_lyrics") or "").strip()
    preferred_model = (payload.get("model_size") or "small").strip().lower()

    if not audio_path or not os.path.exists(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    ffmpeg_bin = find_ffmpeg()
    with tempfile.TemporaryDirectory() as tmpdir:
        proc_wav = os.path.join(tmpdir, "vocal_16k.wav")
        used_wav = audio_path
        if ffmpeg_bin:
            cmd = [
                ffmpeg_bin, "-y", "-i", audio_path,
                "-ac", "1", "-ar", "16000",
                "-af", "highpass=f=180,lowpass=f=4000,dynaudnorm=f=150:g=15",
                proc_wav,
            ]
            res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if res.returncode == 0 and os.path.exists(proc_wav) and os.path.getsize(proc_wav) > 44:
                used_wav = proc_wav

        duration, energy_frames = get_wav_duration_and_energy(used_wav if used_wav.endswith(".wav") else "")
        model, loaded_size = load_whisper_model(preferred_model)

        lang_arg = None if language in ("", "auto") else language
        initial_prompt = None
        if provided_lyrics:
            snippet = " ".join(l.strip() for l in provided_lyrics.splitlines() if l.strip())
            initial_prompt = snippet[:220] if snippet else None

        segments, info = model.transcribe(
            used_wav,
            language=lang_arg,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 350, "speech_pad_ms": 180},
            word_timestamps=True,
            initial_prompt=initial_prompt,
        )

        raw_segments = list(segments)
        track_dur = float(getattr(info, "duration", 0.0) or duration or 0.0)

        chunks: list[dict] = []
        for seg in raw_segments:
            chunks.extend(split_segment_by_words(seg))

        # Clamp and enforce strictly non-overlapping sequential timestamps
        cleaned_chunks: list[dict] = []
        for ch in chunks:
            s = max(0.0, float(ch["startTime"]))
            e = max(s + 0.35, float(ch["endTime"]))
            if track_dur > 0:
                e = min(track_dur, e)
                if e <= s:
                    continue
            if cleaned_chunks and s < cleaned_chunks[-1]["endTime"]:
                s = cleaned_chunks[-1]["endTime"]
                if e <= s:
                    e = min(track_dur, s + 0.4) if track_dur > 0 else (s + 0.4)
            cleaned_chunks.append({
                "id": len(cleaned_chunks) + 1,
                "startTime": round(s, 3),
                "endTime": round(e, 3),
                "text": ch["text"],
                "vocalEnergy": energy_in_range(energy_frames, s, e),
            })

        if provided_lyrics:
            lyric_lines = [ln.strip() for ln in provided_lyrics.splitlines() if ln.strip()]
            final_cues = align_provided_lyrics(lyric_lines, cleaned_chunks, track_dur, energy_frames)
            mode = f"whisper-{loaded_size}-lyric-align"
        else:
            final_cues = cleaned_chunks
            mode = f"whisper-{loaded_size}"

        return {
            "success": True,
            "engine": mode,
            "detectedLanguage": getattr(info, "language", language) or language,
            "duration": round(track_dur, 3),
            "cues": final_cues,
        }


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--"]
    if not args:
        print(json.dumps({"success": False, "error": "Missing payload file path"}))
        sys.exit(1)

    arg = args[0]
    try:
        if os.path.exists(arg):
            with open(arg, "r", encoding="utf-8") as f:
                payload = json.load(f)
        else:
            payload = json.loads(arg)
        result = run_transcription(payload)
        print(json.dumps(result, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)
