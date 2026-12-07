#!/usr/bin/env python3
"""
ZeroDay ZFM Studio - On-Demand Cloud Render Worker
Polls SQS for video render jobs, processes them with FFmpeg at 60 FPS,
uploads the finished MP4 to S3, and shuts down immediately to stop billing.
"""

import os
import sys
import json
import time
import subprocess
import boto3

REGION = "us-east-1"
MEDIA_BUCKET = "miximage-studio-media-125650147143"
QUEUE_URL = "https://sqs.us-east-1.amazonaws.com/125650147143/miximage-render-queue"
WORK_DIR = "/tmp/render_work"

os.makedirs(WORK_DIR, exist_ok=True)

sqs = boto3.client("sqs", region_name=REGION)
s3 = boto3.client("s3", region_name=REGION)

def log(msg):
    print(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}", flush=True)

def auto_shutdown():
    log("Shutting down worker instance to stop billing...")
    time.sleep(2)
    os.system("sudo poweroff")

def process_job(msg):
    body = json.loads(msg.get("Body", "{}"))
    job_id = body.get("jobId", f"job_{int(time.time())}")
    log(f"Processing Render Job: {job_id}")

    # Paths
    audio_key = body.get("audioS3Key")
    image_key = body.get("imageS3Key")
    duration = float(body.get("duration", 30))
    start_time = float(body.get("startTime", 0))
    bar_color = body.get("barColor", "#F5D77F")
    
    local_audio = os.path.join(WORK_DIR, f"{job_id}_audio.wav")
    local_image = os.path.join(WORK_DIR, f"{job_id}_cover.png")
    output_mp4 = os.path.join(WORK_DIR, f"{job_id}_60fps.mp4")

    # 1. Download assets from S3
    if audio_key:
        log(f"Downloading audio: s3://{MEDIA_BUCKET}/{audio_key}")
        s3.download_file(MEDIA_BUCKET, audio_key, local_audio)
    if image_key:
        log(f"Downloading template image: s3://{MEDIA_BUCKET}/{image_key}")
        s3.download_file(MEDIA_BUCKET, image_key, local_image)

    # 2. Render 60 FPS MP4 via FFmpeg
    log(f"Starting 60 FPS Video Render Engine (Duration: {duration}s)...")
    t0 = time.time()
    
    # High-Performance FFmpeg command with 60 FPS and audio visualizer filter
    # Uses NVENC if NVIDIA GPU is present, otherwise high-efficiency libx264
    has_nvenc = subprocess.run(["which", "nvidia-smi"], stdout=subprocess.PIPE, stderr=subprocess.PIPE).returncode == 0
    vcodec = "h264_nvenc" if has_nvenc else "libx264"
    preset = "p4" if has_nvenc else "veryfast"

    filter_complex = (
        f"[0:a]atrim=start={start_time}:duration={duration},asetpts=PTS-STARTPTS[a];"
        f"[1:v]scale=1080:1080[bg];"
        f"[a]showwaves=s=1080x300:mode=line:colors={bar_color}:rate=60[wave];"
        f"[bg][wave]overlay=0:700:format=auto[v]"
    )

    cmd = [
        "ffmpeg", "-y",
        "-ss", str(start_time), "-t", str(duration), "-i", local_audio,
        "-loop", "1", "-t", str(duration), "-i", local_image,
        "-filter_complex", filter_complex,
        "-map", "[v]", "-map", "[a]",
        "-c:v", vcodec, "-preset", preset, "-b:v", "8M", "-r", "60", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
        "-movflags", "+faststart",
        output_mp4
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)
    elapsed = round(time.time() - t0, 2)
    log(f"FFmpeg finished in {elapsed}s (Return Code: {res.returncode})")

    if res.returncode != 0:
        log(f"FFmpeg Error: {res.stderr[-500:]}")
        raise RuntimeError("FFmpeg rendering failed")

    # 3. Upload Output MP4 to S3
    output_s3_key = f"renders/{job_id}.mp4"
    log(f"Uploading output to s3://{MEDIA_BUCKET}/{output_s3_key}")
    s3.upload_file(
        output_mp4,
        MEDIA_BUCKET,
        output_s3_key,
        ExtraArgs={"ContentType": "video/mp4", "ACL": "public-read"}
    )

    # 4. Save Status JSON to S3
    download_url = f"https://{MEDIA_BUCKET}.s3.amazonaws.com/{output_s3_key}"
    status_payload = {
        "jobId": job_id,
        "status": "COMPLETED",
        "progress": 100,
        "downloadUrl": download_url,
        "filename": f"MixImage_{job_id}_60FPS.mp4",
        "elapsedSeconds": elapsed
    }
    s3.put_object(
        Bucket=MEDIA_BUCKET,
        Key=f"status/{job_id}.json",
        Body=json.dumps(status_payload),
        ContentType="application/json"
    )

    # Delete message from SQS
    receipt_handle = msg.get("ReceiptHandle")
    if receipt_handle:
        sqs.delete_message(QueueUrl=QUEUE_URL, ReceiptHandle=receipt_handle)

    # Cleanup temp files
    for p in [local_audio, local_image, output_mp4]:
        if os.path.exists(p):
            try: os.remove(p)
            except: pass

    log(f"Job {job_id} successfully completed and published!")

def main():
    log("=== Cloud Render Worker Started ===")
    idle_wait_seconds = 0
    max_idle_seconds = 180 # 3 minutes timeout safety switch

    while True:
        log("Checking for jobs in SQS queue...")
        response = sqs.receive_message(
            QueueUrl=QUEUE_URL,
            MaxNumberOfMessages=1,
            WaitTimeSeconds=10
        )
        messages = response.get("Messages", [])

        if messages:
            idle_wait_seconds = 0
            for msg in messages:
                try:
                    process_job(msg)
                except Exception as e:
                    log(f"Error processing job: {e}")
        else:
            idle_wait_seconds += 10
            log(f"No jobs in queue. Idle: {idle_wait_seconds}/{max_idle_seconds}s")
            if idle_wait_seconds >= max_idle_seconds:
                log("Max idle timeout reached. Initiating auto-shutdown.")
                auto_shutdown()
                break

if __name__ == "__main__":
    main()
