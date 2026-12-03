# Vigilant Ops

Browser-based object detection using YOLOv8n, ONNX, and ONNX Runtime Web.

Vigilant Ops runs object detection in the browser from an integrated webcam or a user-selected image. It displays class labels, confidence scores, and bounding boxes, and reports measured inference performance for the current session.

> **Scope:** This is an object-detection demo, not a security system. It recognizes only the 80 object classes in COCO. It does not detect weapons or security threats, identify people, or track objects across frames.

## Features

- Live webcam detection while the Live Monitor is open.
- Single-image detection from a local image file.
- Bounding boxes, COCO class labels, and confidence scores.
- Adjustable confidence threshold.
- Measured webcam FPS and inference latency.
- Session analytics, including measurements and class counts from the latest processed frame.
- PNG frame snapshots and a temporary in-session gallery.
- Browser-side inference; the app has no application backend to receive image or video data.

The webcam requires browser permission. Use `http://localhost:3000/` locally or a secure HTTPS page when hosting the app.

## Model and runtime

- **Model:** YOLOv8n exported to ONNX
- **Model file:** `public/models/yolov8n.onnx`
- **Model input:** 640 × 640 pixels
- **Classes:** the 80 classes in the COCO dataset
- **Runtime:** ONNX Runtime Web, configured for WebGPU and WASM execution providers

The model file must be present at `public/models/yolov8n.onnx` for detection to work. The actual execution provider depends on browser and device support.

## Run locally

### Requirements

- Node.js 20 or later
- npm

### Install and start

From the project folder, run:

```bash
npm install
npm run dev