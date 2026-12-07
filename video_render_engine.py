import sys
import os
import re
import json
import time
import subprocess
from pathlib import Path

def hex_to_ffmpeg_color(hex_str: str) -> str:
    cleaned = hex_str.strip().lstrip('#')
    if len(cleaned) == 6:
        return f'0x{cleaned}'
    return '0xF5D77F'

def render_video(
    audio_path: str,
    template_image_path: str,
    output_path: str,
    mode: str = 'teaser',
    start_time: float = 0.0,
    duration: float = 30.0,
    aspect_ratio: str = '1:1',
    visualizer_style: str = 'bars',
    bar_color: str = '#F5D77F',
    fps: int = 60
) -> dict:
    if not os.path.exists(audio_path):
        raise FileNotFoundError(f'Audio file not found: {audio_path}')
    if not os.path.exists(template_image_path):
        raise FileNotFoundError(f'Template image not found: {template_image_path}')

    # 1. Determine dimensions & overlay coords
    if aspect_ratio == '9:16':
        width, height = 1080, 1920
        vis_w, vis_h = int(width * 0.84), int(height * 0.18)
        vis_x = int(width * 0.08)
        vis_y = int(height * 0.60)
    elif aspect_ratio == '16:9':
        width, height = 1920, 1080
        vis_w, vis_h = int(width * 0.84), int(height * 0.22)
        vis_x = int(width * 0.08)
        vis_y = int(height * 0.50)
    else: # 1:1
        width, height = 1080, 1080
        vis_w, vis_h = int(width * 0.84), int(height * 0.22)
        vis_x = int(width * 0.08)
        vis_y = int(height * 0.50)

    color_ffmpeg = hex_to_ffmpeg_color(bar_color)

    # 2. Build visualizer filter
    if visualizer_style in ('waves', 'wave'):
        vis_filter = f'showwaves=s={vis_w}x{vis_h}:mode=line:scale=cbrt:colors={color_ffmpeg}|0xFFFFFF:r={fps}'
    elif visualizer_style == 'mirror_bars':
        vis_filter = f'showfreqs=s={vis_w}x{vis_h}:mode=bar:ascale=log:fscale=log:win_func=hann:colors={color_ffmpeg}|0xFFFFFF:r={fps}'
    else: # bars or spectrum
        vis_filter = f'showfreqs=s={vis_w}x{vis_h}:mode=bar:ascale=log:fscale=log:win_func=hann:colors={color_ffmpeg}|0xFFFFFF:r={fps}'

    # 3. Build audio filter
    is_teaser = mode == 'teaser'
    if is_teaser:
        fade_out_start = max(0.5, duration - 1.5)
        audio_filter = (
            f'atrim=start={start_time}:duration={duration},asetpts=PTS-STARTPTS,'
            f'afade=t=in:ss=0:d=0.5,afade=t=out:st={fade_out_start}:d=1.5,'
            f'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo'
        )
    else:
        # Full song
        fade_out_start = max(1.0, duration - 2.0)
        audio_filter = (
            f'atrim=start=0:duration={duration},asetpts=PTS-STARTPTS,'
            f'afade=t=out:st={fade_out_start}:d=2.0,'
            f'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo'
        )

    # 4. Compose complete filtergraph
    filter_complex = (
        f'[0:v]scale={width}:{height}[bg];'
        f'[1:a]{audio_filter}[aout];'
        f'[aout]asplit=2[a1][a2];'
        f'[a1]{vis_filter}[vis];'
        f'[bg][vis]overlay={vis_x}:{vis_y}:shortest=1[vout]'
    )

    cmd = [
        'ffmpeg', '-y',
        '-loop', '1', '-framerate', str(fps), '-i', template_image_path,
        '-i', audio_path,
        '-filter_complex', filter_complex,
        '-map', '[vout]', '-map', '[a2]',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(fps),
        '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
        '-movflags', '+faststart',
        '-t', str(duration),
        output_path
    ]

    t0 = time.time()
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    elapsed = time.time() - t0

    if res.returncode != 0:
        err_msg = res.stderr.decode('utf-8', errors='ignore')[-600:]
        raise RuntimeError(f'FFmpeg rendering failed (code {res.returncode}): {err_msg}')

    return {
        'success': True,
        'outputPath': output_path,
        'duration': duration,
        'fps': fps,
        'resolution': f'{width}x{height}',
        'elapsedSeconds': round(elapsed, 2),
        'fileSize': os.path.getsize(output_path)
    }

if __name__ == '__main__':
    # Skip an explicit "--" option terminator if the caller (server.ts) inserts one
    args = [a for a in sys.argv[1:] if a != "--"]
    if args:
        req = json.loads(args[0])
        res = render_video(**req)
        print(json.dumps(res))
