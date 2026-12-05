'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, AlertTriangle, RefreshCw, Activity } from 'lucide-react';
import { speakText, type CopyBundle, type Lang } from '@/lib/i18n';

interface Step2Props {
  lang: Lang;
  voiceEnabled: boolean;
  t: CopyBundle;
  trismusRatio: number | null;
  setTrismusRatio: (ratio: number | null) => void;
  onBack: () => void;
  onNext: () => void;
}

declare global {
  interface Window {
    FaceMesh?: new (config: { locateFile: (file: string) => string }) => {
      setOptions: (opts: Record<string, unknown>) => void;
      onResults: (cb: (res: { multiFaceLandmarks?: Array<Array<{ x: number; y: number; z: number }>> }) => void) => void;
      send: (input: { image: HTMLVideoElement }) => Promise<void>;
      close: () => void;
    };
  }
}

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export default function Step2Trismus({
  lang,
  voiceEnabled,
  t,
  trismusRatio,
  setTrismusRatio,
  onBack,
  onNext,
}: Step2Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const samplesRef = useRef<number[]>([]);
  const capturingRef = useRef(false);

  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [liveRatio, setLiveRatio] = useState<number | null>(null);
  const [headAligned, setHeadAligned] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  function stopCamera() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  }

  async function startLiveTrismus() {
    setCamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamActive(true);

      // Load MediaPipe FaceMesh from jsDelivr CDN (zero bundle bloat)
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js');
      if (!window.FaceMesh) {
        throw new Error('MediaPipe FaceMesh unavailable offline. Use manual 3-finger check below.');
      }

      const faceMesh = new window.FaceMesh({
        locateFile: (file: string) =>
          `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
      });
      faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      faceMesh.onResults((results) => {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        if (!canvas || !video) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const lm = results.multiFaceLandmarks?.[0];
        if (!lm) return;

        // Landmarks: 13 (upper inner lip), 14 (lower inner lip), 33 & 263 (eye outer corners)
        const upperLip = lm[13];
        const lowerLip = lm[14];
        const leftEye = lm[33];
        const rightEye = lm[263];

        const eyeDx = (rightEye.x - leftEye.x) * canvas.width;
        const eyeDy = (rightEye.y - leftEye.y) * canvas.height;
        const interEyeDist = Math.hypot(eyeDx, eyeDy);
        const lipOpenDist = Math.hypot(
          (lowerLip.x - upperLip.x) * canvas.width,
          (lowerLip.y - upperLip.y) * canvas.height
        );

        // Head tilt / roll check (warn if eyes tilted > 14 degrees)
        const tiltDeg = Math.abs((Math.atan2(eyeDy, eyeDx) * 180) / Math.PI);
        const aligned = tiltDeg < 14;
        setHeadAligned(aligned);

        if (interEyeDist > 20) {
          const ratio = Math.round((lipOpenDist / interEyeDist) * 1000) / 1000;
          setLiveRatio(ratio);
          if (capturingRef.current && aligned) {
            samplesRef.current.push(ratio);
          }

          // Draw clean clinical overlay markers
          ctx.strokeStyle = aligned ? '#10B981' : '#F59E0B';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(leftEye.x * canvas.width, leftEye.y * canvas.height);
          ctx.lineTo(rightEye.x * canvas.width, rightEye.y * canvas.height);
          ctx.stroke();

          ctx.strokeStyle = ratio < 0.35 ? '#EF4444' : '#0F4C5C';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(upperLip.x * canvas.width, upperLip.y * canvas.height);
          ctx.lineTo(lowerLip.x * canvas.width, lowerLip.y * canvas.height);
          ctx.stroke();
        }
      });

      const loop = async () => {
        if (!videoRef.current || !streamRef.current) return;
        if (videoRef.current.readyState >= 2) {
          try {
            await faceMesh.send({ image: videoRef.current });
          } catch {
            // Skip frame if busy
          }
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      setCamError(
        err instanceof Error
          ? err.message
          : 'Camera unavailable. Use the clinical 3-finger self-check below.'
      );
      stopCamera();
    }
  }

  function run3SecondPeakCapture() {
    samplesRef.current = [];
    capturingRef.current = true;
    setCountdown(3);
    speakText(t.voice.step2PeakStart, lang, false, voiceEnabled);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(interval);
          capturingRef.current = false;
          const sorted = [...samplesRef.current].sort((a, b) => a - b);
          if (sorted.length > 0) {
            const p90 = sorted[Math.floor(sorted.length * 0.9)];
            setTrismusRatio(Math.round(p90 * 100) / 100);
          } else if (liveRatio !== null) {
            setTrismusRatio(Math.round(liveRatio * 100) / 100);
          }
          speakText(t.voice.step2Complete, lang, false, voiceEnabled);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }

  const statusInfo =
    trismusRatio === null
      ? null
      : trismusRatio < 0.32
        ? {
            label: 'Restricted Opening — High OSMF / Trismus Warning',
            color: 'bg-[#FEF2F2] text-[#991B1B] border-[#991B1B]/30',
          }
        : trismusRatio < 0.42
          ? {
              label: 'Borderline Opening — Monitor for Early OSMF',
              color: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
            }
          : {
              label: 'Normal Mouth Opening',
              color: 'bg-[#ECFDF3] text-[#166534] border-[#166534]/30',
            };

  return (
    <div className="clinical-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-[#142126]">
            Live Contactless Trismus (OSMF Jaw-Opening) Pre-Screener
          </h2>
          <p className="mt-1 text-sm text-[#52626A]">
            Gutkha & areca-nut chewing causes Oral Submucous Fibrosis (OSMF), restricting wide mouth
            opening. We measure lip opening (landmarks 13–14) normalized to inter-eye width
            (33–263) locally in your browser.
          </p>
        </div>
        <span className="font-mono-data rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#0F4C5C]">
          MediaPipe FaceMesh • 0ms Server Latency
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Webcam Viewport */}
        <div className="lg:col-span-7">
          <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-[#E2DCD0] bg-[#142126]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full -scale-x-100 object-cover ${camActive ? 'block' : 'hidden'}`}
            />
            <canvas
              ref={canvasRef}
              className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover ${
                camActive ? 'block' : 'hidden'
              }`}
            />

            {!camActive && (
              <div className="p-6 text-center text-white">
                <Camera className="mx-auto mb-3 h-10 w-10 text-teal-300" />
                <p className="text-sm font-semibold">Ready for Live Judge / Patient Trismus Check</p>
                <p className="mt-1 text-xs text-slate-300">
                  Video stays 100% in browser WebGL memory — never uploaded or recorded.
                </p>
                <button
                  type="button"
                  onClick={startLiveTrismus}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-500"
                >
                  <Activity className="h-4 w-4" />
                  Start Live MediaPipe Camera
                </button>
              </div>
            )}

            {camActive && (
              <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    headAligned ? 'bg-emerald-950/85 text-emerald-300' : 'bg-amber-950/85 text-amber-300'
                  }`}
                >
                  {headAligned ? 'Head Aligned' : 'Hold Head Straight'}
                </span>
                {liveRatio !== null && (
                  <span className="font-mono-data rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white">
                    Live Ratio: {liveRatio.toFixed(2)}
                  </span>
                )}
              </div>
            )}

            {countdown !== null && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 text-white">
                <span className="text-xs font-semibold uppercase tracking-widest text-teal-200">
                  Open Mouth Wide (&ldquo;Aaaah&rdquo;)
                </span>
                <span className="font-mono-data mt-1 text-6xl font-bold">{countdown}</span>
              </div>
            )}
          </div>

          {camActive && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={countdown !== null}
                onClick={run3SecondPeakCapture}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F4C5C] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47] disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                {countdown !== null ? `Capturing Peak (${countdown}s)...` : 'Capture 3-Second Peak Opening'}
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-xl border border-[#E2DCD0] bg-white px-4 py-2.5 text-sm font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
              >
                Stop Camera
              </button>
            </div>
          )}

          {camError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{camError}</span>
            </div>
          )}
        </div>

        {/* Right Side: Result + Clinical 3-Finger Manual Fallback */}
        <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-[#E2DCD0] bg-[#FAF9F5] p-4">
            <h3 className="text-sm font-semibold text-[#142126]">Recorded Trismus Biomarker</h3>
            {trismusRatio !== null && statusInfo ? (
              <div className={`mt-3 rounded-xl border p-3.5 ${statusInfo.color}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase">Peak Opening Ratio</span>
                  <span className="font-mono-data text-2xl font-bold">{trismusRatio.toFixed(2)}</span>
                </div>
                <p className="mt-1.5 text-xs font-semibold">{statusInfo.label}</p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#52626A]">
                No measurement captured yet. Run the 3-second live MediaPipe capture, or select the
                clinical 3-finger self-check below if your device has no webcam.
              </p>
            )}

            <div className="mt-4 border-t border-[#E2DCD0] pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#52626A]">
                Clinical 3-Finger Fallback (No-Webcam / Offline)
              </p>
              <div className="space-y-2">
                {[
                  { label: '3+ Fingers Fit Easily (Normal ≥ 35 mm)', ratio: 0.48 },
                  { label: '2 Fingers Only (Borderline ~25–34 mm)', ratio: 0.36 },
                  { label: '≤ 1 Finger (Restricted < 25 mm — OSMF Alert)', ratio: 0.24 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setTrismusRatio(opt.ratio)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                      trismusRatio === opt.ratio
                        ? 'border-[#0F4C5C] bg-[#0F4C5C] text-white'
                        : 'border-[#E2DCD0] bg-white text-[#142126] hover:border-[#0F4C5C]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {trismusRatio === opt.ratio && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#E2DCD0] pt-4">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onBack();
              }}
              className="rounded-xl border border-[#E2DCD0] bg-white px-5 py-2.5 text-sm font-semibold text-[#52626A] hover:bg-[#FAF9F5]"
            >
              ← {t.prevStep}
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onNext();
              }}
              className="rounded-xl bg-[#0F4C5C] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B3A47]"
            >
              Run AI Clinical Triage →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
