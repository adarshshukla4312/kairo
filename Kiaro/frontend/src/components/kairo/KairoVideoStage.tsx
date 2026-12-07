import { useEffect, useRef, useState } from "react";
import { Camera, X } from "@phosphor-icons/react";
import { uploadMedia } from "../../api/client";

interface KairoVideoStageProps {
  active: boolean;
  audioBands: number[];
  onFrameUploaded: (mediaId: string, kb: number) => void;
  onClose: () => void;
}

export function KairoVideoStage({
  active,
  audioBands,
  onFrameUploaded,
  onClose,
}: KairoVideoStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastPatchRef = useRef<number[] | null>(null);
  const lastUploadAtRef = useRef<number>(0);
  const [snappedKb, setSnappedKb] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

  const captureAndUpload = async (force = false) => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const maxEdge = 1024;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    // 4x4 patch-diff dedupe within 5 seconds
    const small = document.createElement("canvas");
    small.width = 4;
    small.height = 4;
    const sctx = small.getContext("2d");
    if (sctx) {
      sctx.drawImage(canvas, 0, 0, 4, 4);
      const px = Array.from(sctx.getImageData(0, 0, 4, 4).data);
      const now = performance.now();
      if (!force && lastPatchRef.current && now - lastUploadAtRef.current < 5000) {
        let diff = 0;
        for (let i = 0; i < px.length; i++) diff += Math.abs(px[i] - lastPatchRef.current[i]);
        const similarity = 1 - diff / (px.length * 255);
        if (similarity >= 0.96) return;
      }
      lastPatchRef.current = px;
      lastUploadAtRef.current = now;
    }

    setFlash(true);
    setTimeout(() => setFlash(false), 180);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        try {
          const res = await uploadMedia(blob, "frame.webp");
          setSnappedKb(res.raw_kb);
          onFrameUploaded(res.media_id, res.raw_kb);
        } catch {
          // Non-fatal in preview
        }
      },
      "image/webp",
      0.78
    );
  };

  useEffect(() => {
    if (!active) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadeddata = () => {
            void captureAndUpload(true);
          };
        }
      })
      .catch(() => {
        if (!cancelled) setCamError("Camera permission unavailable");
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      className="relative mb-3 w-[min(440px,calc(100vw-32px))] aspect-video overflow-hidden rounded-[18px] border border-white/12 bg-[#07080c]"
      style={{ boxShadow: "0 20px 50px -12px rgba(0,0,0,0.78)" }}
    >
      <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
      {camError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#07080c]/90 text-xs text-[#a6aab4]">
          {camError}
        </div>
      )}
      {flash && <div className="pointer-events-none absolute inset-0 bg-white/25 transition-opacity duration-150" />}

      {/* Top-left minimal Live Cam pill; top-center stays 100% empty for perched Kairo */}
      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0f0f0f]/80 px-2.5 py-1 text-[11px] font-medium text-[#f5f6f8]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#38bdf8]" />
        Live Cam
      </div>

      {/* Top-right Snap + Close */}
      <div className="absolute right-3 top-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void captureAndUpload(true)}
          title="Snap frame now"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-[#0f0f0f]/80 text-[#f5f6f8] transition-colors hover:bg-[#21242b]"
        >
          <Camera size={14} />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Cancel video session"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-[#0f0f0f]/80 text-[#f5f6f8] transition-colors hover:bg-[#2e1214] hover:text-[#ff5555]"
        >
          <X size={14} />
        </button>
      </div>

      {/* Bottom-left 5-bar live audio meter */}
      <div className="absolute bottom-3 left-3 flex h-4 items-end gap-1 rounded-full bg-[#0f0f0f]/75 px-2.5 py-1">
        {audioBands.map((b, i) => (
          <span
            key={i}
            className="w-[3px] rounded-full bg-[#38bdf8] transition-all duration-75"
            style={{ height: `${Math.max(3, Math.round(b * 12))}px` }}
          />
        ))}
      </div>

      {/* Bottom-right compression readout */}
      <div className="font-mono-tabular absolute bottom-3 right-3 rounded-full bg-[#0f0f0f]/75 px-2.5 py-0.5 text-[10.5px] text-[#a6aab4]">
        {snappedKb ? `Snapped · ~${snappedKb} KB WebP` : "Waiting for frame..."}
      </div>
    </div>
  );
}
