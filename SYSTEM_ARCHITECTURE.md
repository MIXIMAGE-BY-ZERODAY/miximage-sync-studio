# สถาปัตยกรรมระบบสมบูรณ์ (Master Architecture Blueprint)
## ZeroDay (ZFM) AI Audio Mastering Studio & Media Downloader Ecosystem

> **วันที่แก้ไขล่าสุด**: 18 กันยายน 2026 (18 September 2026) • 00:56 น.  
> **เป้าหมายโปรเจกต์**: รองรับการใช้งานระดับโปรดักชันระยะยาว 8 เดือน (กันยายน 2026 – พฤษภาคม 2027)  
> **ไฟล์เอกสารนี้ถูกเก็บไว้ที่**:
> 1. `c:\Users\mixim\Documents\media-downloader\SYSTEM_ARCHITECTURE.md` (Root Directory)
> 2. `c:\Users\mixim\Documents\media-downloader\ai-audio-mastering-pro\SYSTEM_ARCHITECTURE.md` (App Directory)

---

## สารบัญ (Table of Contents)
1. [ภาพรวมสถาปัตยกรรมทั้งระบบ (End-to-End Architecture)](#1-ภาพรวมสถาปัตยกรรมทั้งระบบ)
2. [โครงสร้างคลาวด์ AWS (AWS Cloud Infrastructure)](#2-โครงสร้างคลาวด์-aws)
3. [ระบบสตูดิโอและการประมวลผล (Frontend & Studio DSP Engine)](#3-ระบบสตูดิโอและการประมวลผล)
4. [เอนจินเรนเดอร์วิดีโอ 60 FPS (WebCodecs & Cloud Worker)](#4-เอนจินเรนเดอร์วิดีโอ-60-fps)
5. [ระบบความปลอดภัยและการควบคุมงบประมาณ (Security & Cost Control)](#5-ระบบความปลอดภัยและการควบคุมงบประมาณ)
6. [สรุปข้อมูลทรัพยากรและจุดเชื่อมต่อ (Master Endpoints & Credentials)](#6-สรุปข้อมูลทรัพยากรและจุดเชื่อมต่อ)
7. [คู่มือการบำรุงรักษาตลอด 8 เดือน (Operations & Maintenance Manual)](#7-คู่มือการบำรุงรักษาตลอด-8-เดือน)

---

## 1. ภาพรวมสถาปัตยกรรมทั้งระบบ

ระบบได้รับการออกแบบเป็น **Hybrid Edge-Cloud Architecture** ผสานการประมวลผลบนเบราว์เซอร์ของผู้ใช้ (Client-Side Computing) เข้ากับคลาวด์ระดับโลก (AWS Serverless & On-Demand Worker) ทำให้ไม่มีปัญหาเซิร์ฟเวอร์ล่ม ค่าใช้จ่ายต่ำมาก และรองรับการทำงานจากคอมพิวเตอร์และมือถือทั่วโลก

```mermaid
graph TD
    User([ผู้ใช้งานทั่วโลก: Mobile / PC]) -->|HTTPS Global CDN| CF[Amazon CloudFront<br/>d15qvumjt6fm04.cloudfront.net]
    CF -->|Static Assets| S3_Web[Amazon S3 Web Hosting<br/>miximage-studio-125650147143]
    
    User -->|WebCodecs Hardware 60 FPS| LocalGPU[GPU ในเครื่องผู้ใช้<br/>Export 1080p MP4 ทันที ไม่ติด 413]
    
    User -->|API Calls / JSON| APIGW[Amazon API Gateway v2<br/>miximage-studio-api]
    APIGW --> Lambdas[AWS Lambda Microservices<br/>7 ฟังก์ชันประมวลผล]
    
    Lambdas -->|Queue Render Jobs| SQS[Amazon SQS<br/>miximage-render-queue]
    Lambdas -->|Store Projects| Dynamo[Amazon DynamoDB<br/>miximage_projects]
    Lambdas -->|Creative AI| Bedrock[Amazon Bedrock<br/>Claude 3 Haiku]
    
    SQS -->|On-Demand Wakeup| Worker[AWS Cloud Worker<br/>Instance: i-080b6ab3081d9860e<br/>(C6a / NVIDIA T4 GPU)]
    Worker -->|Read Audio & Cover| S3_Media[Amazon S3 Media Storage<br/>miximage-studio-media-125650147143]
    Worker -->|Upload Finished 60 FPS MP4| S3_Media
    Worker -->|Watchdog 3 Min Idle| AutoStop[สั่ง sudo poweroff ดับเครื่องตัวเองทันที<br/>ค่าใช้จ่าย = 0 บาท]
    
    LocalPC[Local PC Server<br/>Node.js + Python yt-dlp] -.->|Cloudflare Tunnel / Localhost| User
```

---

## 2. โครงสร้างคลาวด์ AWS

ระบบทั้งหมดทำงานอยู่บน **AWS Account ID: `125650147143`** (Region: `us-east-1`):

### 2.1 Amazon CloudFront (Global CDN & HTTPS)
* **Distribution ID**: `E3TIJLZKQY2BMB`
* **Domain Name**: `https://d15qvumjt6fm04.cloudfront.net`
* **Status**: `Deployed` (เปิดใช้งานทั่วโลก)
* **การตั้งค่าแคช**: แคชไฟล์ static assets นาน 1 ปี (`max-age=31536000, immutable`) สำหรับโฟลเดอร์ `assets/` และ `no-cache` สำหรับ `index.html` เพื่อให้อัปเดตเวอร์ชันใหม่ได้ทันที
* **Single Page Application Routing**: รองรับ Custom Error 403 และ 404 รีไดเรกต์ไปที่ `/index.html` แบบ HTTP 200

### 2.2 Amazon S3 (Object Storage)
1. **`miximage-studio-125650147143`**:
   * เก็บโค้ด Production Bundle (HTML, JS, CSS, PWA Manifest, Service Worker)
   * เปิดระบบ Static Website Hosting
   * มี Bucket Policy กำหนด Public Read สิทธิ์เฉพาะ GetObject
2. **`miximage-studio-media-125650147143`**:
   * แหล่งเก็บไฟล์มีเดียขนาดใหญ่ (WAV, MP3, ภาพปกความละเอียดสูง, วิดีโอ MP4 60 FPS ที่เรนเดอร์เสร็จ)
   * กำหนดค่า CORS ครบถ้วน (`GET`, `PUT`, `POST`, `HEAD`, AllowedOrigins: `*`)

### 2.3 Amazon API Gateway (HTTP API v2)
* **API ID**: `0tw186fv4g`
* **ชื่อ**: `miximage-studio-api`
* **Endpoint URL**: `https://0tw186fv4g.execute-api.us-east-1.amazonaws.com`
* **CORS**: อนุญาตทุก Origin (`*`)
* **เส้นทาง API (Routes)**:
  * `POST /api/content-generator` -> เชื่อมต่อ `miximage-content-generator`
  * `POST /api/media-analyzer` -> เชื่อมต่อ `miximage-media-analyzer`
  * `POST /api/audio-intelligence` -> เชื่อมต่อ `miximage-audio-intelligence`
  * `POST /api/audio-visualizer` -> เชื่อมต่อ `miximage-audio-visualizer`
  * `POST /api/cloud-rendering` -> เชื่อมต่อ `miximage-cloud-rendering` (ส่งงานและปลุก Worker)
  * `GET /api/cloud-rendering` -> ตรวจสอบสถานะการทำงานของ Worker
  * `GET /api/cloud-rendering/{jobId}` -> ดึงผลลัพธ์และดาวน์โหลดวิดีโอ
  * `GET /api/projects` & `POST /api/projects` -> เชื่อมต่อ `miximage-project-manager`

### 2.4 AWS Lambda Microservices (7 ฟังก์ชัน)
| ฟังก์ชัน | Memory | Runtime | หน้าที่ |
| :--- | :--- | :--- | :--- |
| `miximage-cloud-rendering` | 256 MB | Python 3.12 | สั่งเปิด Worker EC2, ส่งงานเข้า SQS, ตรวจสอบสถานะการเรนเดอร์ |
| `miximage-downloader` | 1024 MB | Python 3.12 | ระบบดึงข้อมูลเพลง/วิดีโอและแคชลิงก์ |
| `miximage-project-manager` | 256 MB | Python 3.12 | บันทึกและดึงข้อมูลโปรเจกต์จาก DynamoDB |
| `miximage-audio-intelligence` | 256 MB | Python 3.12 | ประมวลผลแนะนำสไตล์มาสเตอริงผ่าน Claude 3 Haiku |
| `miximage-content-generator` | 256 MB | Python 3.12 | สร้าง Concept, เนื้อเพลง และ Tags ดนตรี |
| `miximage-audio-visualizer` | 256 MB | Python 3.12 | คำนวณพารามิเตอร์คลื่นเสียงและธีมสี |
| `miximage-media-analyzer` | 256 MB | Python 3.12 | วิเคราะห์คุณลักษณะเชิงเทคนิค (LUFS, Dynamic Range, Key) |

### 2.5 Amazon DynamoDB & SQS
* **DynamoDB Table**: `miximage_projects` (Billing Mode: Pay-Per-Request On-Demand)
* **SQS Queue**: `miximage-render-queue` (`https://sqs.us-east-1.amazonaws.com/125650147143/miximage-render-queue`)

### 2.6 On-Demand Cloud Worker & GPU Quota
* **Instance ID**: `i-080b6ab3081d9860e` (Name: `miximage-render-worker`)
* **Security Group**: `sg-09c60abe361ac55d0` (`miximage-render-worker-sg` ปิด Inbound 100%)
* **IAM Instance Profile**: `miximage-render-worker-profile`
* **สถานะปกติ**: `stopped` (ดับเครื่องสนิท คิดค่าใช้จ่าย = 0.00 บาท)
* **สคริปต์ควบคุม**: [cloud_render_worker.py](file:///c:/Users/mixim/Documents/media-downloader/ai-audio-mastering-pro/cloud_render_worker.py) ทำงานเป็น Systemd Service เมื่อตื่น
* **คำขอโควตา GPU จาก AWS (Service Quota Request)**:
  * **Quota Code**: `L-DB2E81BA` (`Running On-Demand G and VT instances`)
  * **Request ID**: `9adc538098374a24bd36aed4b6f8811eSscEGpHN` (8 vCPUs สำหรับ NVIDIA T4)
  * **สถานะ**: `PENDING` (รอระบบ AWS อนุมัติ)

---

## 3. ระบบสตูดิโอและการประมวลผล (Frontend & Studio DSP)

ตัวระบบสตูดิโอหลักเขียนด้วย **React 19 + TypeScript + Vite + Tailwind CSS** ออกแบบสไตล์ Dark Luxury สตูดิโอระดับเวิลด์คลาส:

### 3.1 Web Audio DSP Architecture
ระบบประมวลผลเสียงทำงานแบบ 32-bit Float Precision แบบไร้ความหน่วง:
1. **Gain Staging & In/Out Trim**: ควบคุมระดับสัญญาณขาเข้า
2. **High-Pass / Low-Cut Filter**: ตัดสัญญาณความถี่ต่ำเกินจำเป็น (Sub-bass rumble) ที่ 20–40 Hz
3. **Parametric 3-Band Equalizer**: ปรับแต่งย่าน Low, Mid, High อย่างอิสระ
4. **Stereo Imager & Widener**: ขยายมิติสเตอริโอ 3D Soundstage
5. **Dynamic Glue Compressor**: เชื่อมเสียงให้แน่น หนักแน่น ไม่แตกพร่า
6. **Harmonic Saturator / Tube Exciter**: จำลองความอุ่นของหลอดสุญญากาศแบบแอนะล็อก
7. **True Peak Brickwall Limiter**: ป้องกันการแตกที่ 0.0 dBFS ด้วย Oversampling
8. **Real-Time ITU-R BS.1770 LUFS Meter**: วัดความดังแบบ Integrated, Short-term และ Momentary LUFS พร้อมไดนามิกเรนจ์ (dB)

### 3.2 4-Stem Separation Preview
รองรับการจำลองการแยกแทร็กเครื่องดนตรี 4 ชิ้น:
* **Vocals** (เสียงร้อง)
* **Drums** (กลอง/เพอร์คัสชัน)
* **Bass** (เบส)
* **Other** (เปียโน ซินธ์ กีตาร์ เมโลดี้)

### 3.3 Media Downloader Vault
* รองรับการดาวน์โหลดเพลงจาก **Suno AI** และ **YouTube**
* แก้ไขปัญหาภาษาไทย: ถอดรหัสชื่อเพลงภาษาไทย UTF-8 สมบูรณ์แบบ ไม่เป็นภาษาต่างดาว
* บายพาสระบบบ็อต: ใส่ User-Agent และแฟล็ก `android_creator` ป้องกันการโดนแบน
* ฟังก์ชัน **"ส่งเข้าสตูดิโอ (Master in Studio)"**: กดปุ่มเดียว เสียงจะถูกแปลงเข้าสู่หน่วยความจำของสตูดิโอเพื่อเริ่มมาสเตอร์ได้ทันที

---

## 4. เอนจินเรนเดอร์วิดีโอ 60 FPS

เราแก้ไขปัญหา Error 413 และปัญหาคลิปสะดุดได้อย่างถาวรด้วย 2 ระบบคู่ขนาน:

### 4.1 In-Browser Hardware 60 FPS Engine ([clientVideoRenderer.ts](file:///c:/Users/mixim/Documents/media-downloader/ai-audio-mastering-pro/src/dsp/clientVideoRenderer.ts))
* **เทคโนโลยี**: W3C **WebCodecs API** (`VideoEncoder`, `AudioEncoder`) + **`mp4-muxer`**
* **ความเร็วและความลื่น**:
  * ใช้ชิป GPU ของเครื่องผู้ใช้งาน (NVENC, Intel QuickSync, Apple Silicon, AMD)
  * ประมวลผลแบบ **Offline Frame-by-Frame** ไม่ขึ้นกับการเปิดเพลงฟังจริง
  * คำนวณคลื่นเสียงด้วย **512-point Radix-2 Real FFT (Hann Window)** ทุกๆ มิลลิวินาที
  * การันตี **Constant Frame Rate (CFR) 60.00 FPS แท้ 100% ปราศจาก Dropped Frames**
* **วิดีโอ & เสียง**:
  * ภาพ: H.264 High Profile (`avc1.640028`) 8 Mbps คมชัด 1080p
  * เสียง: AAC-LC 48 kHz Stereo 256 kbps สตูดิโอ
* **ความปลอดภัยจาก Error 413**: ข้อมูลประมวลผลในเครื่อง 100% ไม่ส่งข้อมูล 48MB ข้ามอินเทอร์เน็ต จึงไม่มีวันเกิด Error 413

### 4.2 On-Demand Cloud Worker Engine ([cloud_render_worker.py](file:///c:/Users/mixim/Documents/media-downloader/ai-audio-mastering-pro/cloud_render_worker.py))
* เหมาะสำหรับกรณีเรนเดอร์ผ่านอุปกรณ์ที่สเปกต่ำมาก
* สั่งงานผ่าน API -> ปลุก EC2 -> ดึงไฟล์จาก S3 -> รัน FFmpeg 60 FPS -> อัปโหลดผลลัพธ์กลับ S3 -> ดับเครื่องตัวเองทันที

---

## 5. ระบบความปลอดภัยและการควบคุมงบประมาณ

### 5.1 ระบบล็อกรหัสผ่าน (PIN Lock Protection)
* **รหัส PIN ปัจจุบัน**: `144990`
* **การตรวจสอบสิทธิ์**: เข้ารหัสผ่าน **SHA-256 Hash**:
  `c1c4f51e3427ce333470081d6d67b545d55268c783281c7e997f3b8908daecfc`
* หน้าเว็บมีม่านป้องกัน: หากไม่กรอก PIN จะไม่สามารถเข้าถึงเครื่องมือมาสเตอร์หรือดาวน์โหลดเพลงได้

### 5.2 การควบคุมค่าใช้จ่าย AWS (ไม่บานปลายสำหรับเป้าหมาย 8 เดือน)
* **AWS CloudFront**: Free Tier ตลอดชีพ ให้ Data Out **1 TB (1,000 GB) ต่อเดือน** ฟรี!
* **AWS Lambda**: Free Tier ตลอดชีพ **1,000,000 ครั้งต่อเดือน** ฟรี!
* **Amazon DynamoDB & SQS**: อยู่ในโควตา Always Free
* **Amazon S3**: ค่าเก็บไฟล์หน้าเว็บ (~50 MB) เดือนละไม่ถึง $0.01
* **Cloud Worker EC2**: อยู่ในสถานะ `stopped` เสมอ (ค่าใช้จ่าย 0.00 บาทเมื่อไม่ได้ใช้งาน) เสียเฉพาะตอนเปิดเครื่องทำคลิป ตกคลิปละประมาณ **0.50 – 1.00 บาท**
👉 **ค่าใช้จ่ายเฉลี่ยทั้งระบบอยู่ที่ประมาณ 30 – 100 บาท ต่อเดือน อยู่ได้เกิน 8 เดือนในงบจำกัดแน่นอน**

---

## 6. สรุปข้อมูลทรัพยากรและจุดเชื่อมต่อ (Master Cheat Sheet)

| รายการ | ค่าที่ใช้งาน / ลิงก์ | หมายเหตุ |
| :--- | :--- | :--- |
| **เว็บแอปหลัก (Global HTTPS)** | [https://d15qvumjt6fm04.cloudfront.net](https://d15qvumjt6fm04.cloudfront.net) | แนะนำใช้งานผ่านลิงก์นี้ (CloudFront) |
| **เว็บแอปสำรอง (S3 Direct)** | `http://miximage-studio-125650147143.s3-website-us-east-1.amazonaws.com` | S3 Direct HTTP Endpoint |
| **API Gateway URL** | `https://0tw186fv4g.execute-api.us-east-1.amazonaws.com` | REST/HTTP API สำหรับฟังก์ชันต่างๆ |
| **รหัส PIN เข้าแอป** | `144990` | เปลี่ยนได้ในโค้ด `App.tsx` |
| **AWS Account ID** | `125650147143` | Region: `us-east-1` (N. Virginia) |
| **CloudFront Dist ID** | `E3TIJLZKQY2BMB` | ใช้ล้างแคชเมื่ออัปเดตเว็บ |
| **Cloud Worker ID** | `i-080b6ab3081d9860e` | EC2 On-Demand Worker (C6a/T4) |
| **S3 Media Storage** | `miximage-studio-media-125650147143` | ถังเก็บไฟล์เรนเดอร์และเสียง |
| **SQS Render Queue** | `https://sqs.us-east-1.amazonaws.com/125650147143/miximage-render-queue` | คิวงานเรนเดอร์คลาวด์ |
| **GPU Quota Request** | `9adc538098374a24bd36aed4b6f8811eSscEGpHN` | 8 vCPUs (NVIDIA T4) |

---

## 7. คู่มือการบำรุงรักษาตลอด 8 เดือน

### 7.1 วิธีการบิลด์และ Deploy หน้าเว็บเวอร์ชันใหม่
เมื่อมีการแก้ไขโค้ดในโฟลเดอร์ `ai-audio-mastering-pro`:
```bash
# 1. เข้าไปยังโฟลเดอร์โปรเจกต์
cd c:\Users\mixim\Documents\media-downloader\ai-audio-mastering-pro

# 2. คอมไพล์ Production Bundle
npm run build

# 3. อัปโหลดขึ้น S3 และล้างแคช CloudFront
python c:\Users\mixim\.gemini\antigravity\brain\2af31260-3020-4d7b-af65-c59c7a904b26\scratch\deploy_to_aws_s3.py
```

### 7.2 วิธีการอัปเดตตัวดาวน์โหลด YouTube / Suno (`yt-dlp`)
หาก YouTube หรือ Suno ปรับอัลกอริทึมจนโหลดไม่ได้:
```bash
python -m pip install --upgrade yt-dlp
```

### 7.3 การเปลี่ยนเครื่อง Worker เป็นการ์ดจอ NVIDIA T4 (เมื่อโควตาอนุมัติ)
เมื่อ AWS อนุมัติคำร้อง `9adc538098374a24bd36aed4b6f8811eSscEGpHN`:
1. เปลี่ยน `InstanceType` ของเครื่อง `i-080b6ab3081d9860e` เป็น `g4dn.xlarge`
2. ระบบจะสามารถใช้งานคำสั่งเข้ารหัส `h264_nvenc` ของ NVIDIA ได้ทันทีแบบ 100%
