import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Microphone,
  Plus,
  SlidersHorizontal,
  Stop,
  VideoCamera,
  X,
} from "@phosphor-icons/react";
import { transcribeAudio, uploadMedia } from "../../api/client";
import type { InputMode, PolicyMode, STTTelemetry } from "../../types/kairo";
import { KairoOrb, type OrbMode } from "./KairoOrb";
import { KairoPillFluid } from "./KairoPillFluid";
import { KairoVideoStage } from "./KairoVideoStage";

interface AttachedImage {
  id: string;
  previewUrl: string;
  mediaId?: string;
  kb?: number;
}

interface KairoChatDockProps {
  policyMode: PolicyMode;
  onCyclePolicy: () => void;
  isRunning: boolean;
  stageText: string;
  onAbort: () => void;
  onSubmit: (payload: {
    query: string;
    input_mode: InputMode;
    media_id?: string | null;
    has_captured_frame?: boolean;
    stt?: STTTelemetry | null;
  }) => void;
}

export function KairoChatDock({
  policyMode,
  onCyclePolicy,
  isRunning,
  stageText,
  onAbort,
  onSubmit,
}: KairoChatDockProps) {
  const [text, setText] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [videoArmed, setVideoArmed] = useState(false);
  const [listeningMode, setListeningMode] = useState<"none" | "voice" | "video">("none");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachedImage[]>([]);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [audioBands, setAudioBands] = useState<number[]>([0.2, 0.3, 0.25, 0.2, 0.15]);
  const [mobileOrbFirst, setMobileOrbFirst] = useState(
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recMimeRef = useRef<string>("audio/webm");
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const bandRafRef = useRef<number>(0);
  const capturedMediaIdRef = useRef<string | null>(null);

  // Synchronous capture refs prevent Hold-Space race conditions & stale closures
  const captureActiveRef = useRef(false);
  const captureTokenRef = useRef(0);
  const captureStartMsRef = useRef(0);
  const listeningModeRef = useRef<"none" | "voice" | "video">("none");
  const isTranscribingRef = useRef(false);
  const isRunningRef = useRef(isRunning);
  const videoArmedRef = useRef(videoArmed);
  const spaceHeldRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const onSubmitRef = useRef(onSubmit);

  isRunningRef.current = isRunning;
  videoArmedRef.current = videoArmed;
  onSubmitRef.current = onSubmit;

  const showNotice = (msg: string) => {
    setVoiceNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setVoiceNotice(null), 3000);
  };

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileOrbFirst(false);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const stopVoiceCapture = async (submitResult: boolean) => {
    if (!captureActiveRef.current) return;
    captureActiveRef.current = false;
    captureTokenRef.current += 1;

    cancelAnimationFrame(bandRafRef.current);
    const wasVideo = listeningModeRef.current === "video";
    const elapsedMs = performance.now() - captureStartMsRef.current;
    listeningModeRef.current = "none";
    setListeningMode("none");

    const rec = mediaRecRef.current;
    mediaRecRef.current = null;

    if (rec && rec.state !== "inactive") {
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });
    }

    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
    await audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;

    const chunks = audioChunksRef.current;
    audioChunksRef.current = [];
    if (!submitResult) return;

    const blob = new Blob(chunks, { type: recMimeRef.current || "audio/webm" });
    if (elapsedMs < 260 || blob.size < 600) {
      showNotice("Hold Space while speaking, then release");
      return;
    }

    isTranscribingRef.current = true;
    setIsTranscribing(true);
    try {
      const { text: transcript, stt } = await transcribeAudio(blob);
      if (transcript.trim()) {
        const mid = capturedMediaIdRef.current;
        capturedMediaIdRef.current = null;
        onSubmitRef.current({
          query: transcript.trim(),
          input_mode: wasVideo ? "voice_video" : "voice",
          media_id: wasVideo ? mid : null,
          has_captured_frame: wasVideo && Boolean(mid),
          stt,
        });
      } else {
        showNotice("No speech detected — try again");
      }
    } catch {
      showNotice("Couldn't transcribe voice — check mic and try again");
    } finally {
      isTranscribingRef.current = false;
      setIsTranscribing(false);
    }
  };

  const startVoiceCapture = async () => {
    if (isRunningRef.current || captureActiveRef.current || isTranscribingRef.current) return;
    captureActiveRef.current = true;
    captureTokenRef.current += 1;
    const token = captureTokenRef.current;
    captureStartMsRef.current = performance.now();

    const mode = videoArmedRef.current ? "video" : "voice";
    listeningModeRef.current = mode;
    setListeningMode(mode);
    setMobileOrbFirst(false);
    setVoiceNotice(null);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // If user released Space or cancelled while getUserMedia was pending, clean up immediately
      if (!captureActiveRef.current || captureTokenRef.current !== token) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      audioStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const chosenMime =
        typeof MediaRecorder !== "undefined"
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ""
          : "";
      const rec = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
      recMimeRef.current = rec.mimeType || chosenMime || "audio/webm";
      mediaRecRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      // Start without timeslice so stop() flushes one complete, valid container header + audio payload
      rec.start();

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      await ctx.resume().catch(() => undefined);
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const pump = () => {
        if (!captureActiveRef.current) return;
        analyser.getByteFrequencyData(data);
        setAudioBands([
          (data[1] || 20) / 255,
          (data[3] || 25) / 255,
          (data[5] || 25) / 255,
          (data[7] || 20) / 255,
          (data[9] || 15) / 255,
        ]);
        bandRafRef.current = requestAnimationFrame(pump);
      };
      bandRafRef.current = requestAnimationFrame(pump);
    } catch {
      captureActiveRef.current = false;
      listeningModeRef.current = "none";
      setListeningMode("none");
      showNotice("Microphone unavailable — check browser mic permissions");
    }
  };

  const startVoiceRef = useRef(startVoiceCapture);
  const stopVoiceRef = useRef(stopVoiceCapture);
  startVoiceRef.current = startVoiceCapture;
  stopVoiceRef.current = stopVoiceCapture;

  // Hold Space outside text inputs to summon voice/video listening (stable listener, zero mid-hold rebind)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "BUTTON" || tag === "SELECT" || el?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (e.repeat || spaceHeldRef.current) return;
      spaceHeldRef.current = true;
      void startVoiceRef.current();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !spaceHeldRef.current) return;
      spaceHeldRef.current = false;
      e.preventDefault();
      void stopVoiceRef.current(true);
    };
    const onBlur = () => {
      if (!spaceHeldRef.current) return;
      spaceHeldRef.current = false;
      void stopVoiceRef.current(true);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setExpanded(true);
    for (const file of Array.from(files).slice(0, 3)) {
      const previewUrl = URL.createObjectURL(file);
      const tempId = Math.random().toString(36).slice(2);
      setAttachments((prev) => [...prev, { id: tempId, previewUrl }]);
      try {
        const res = await uploadMedia(file, file.name);
        setAttachments((prev) =>
          prev.map((a) => (a.id === tempId ? { ...a, mediaId: res.media_id, kb: res.raw_kb } : a))
        );
      } catch {
        // Leave preview visible
      }
    }
  };

  const handleSendText = () => {
    const clean = text.trim();
    if (!clean || isRunning || attachments.some((a) => !a.mediaId)) return;
    const attached = attachments.find((a) => a.mediaId);
    onSubmit({
      query: clean,
      input_mode: attached ? "voice_video" : "text",
      media_id: attached?.mediaId ?? null,
      has_captured_frame: Boolean(attached?.mediaId),
    });
    attachments.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    setText("");
    setAttachments([]);
    setExpanded(false);
  };

  const isVoicePill = listeningMode !== "none" || isTranscribing;

  const orbMode: OrbMode = isRunning || isTranscribing
    ? "ducked"
    : listeningMode === "video"
    ? "listening-video"
    : listeningMode === "voice"
    ? "listening-voice"
    : mobileOrbFirst
    ? "orb-floating"
    : expanded
    ? "peek-expanded"
    : "peek-collapsed";

  const hasText = text.trim().length > 0 || attachments.length > 0;
  const policyLabel = policyMode === "auto" ? "Auto" : policyMode === "eco" ? "Eco" : "High Assurance";

  const dockWidthClass = isRunning || isVoicePill
    ? "w-[min(360px,calc(100vw-32px))]"
    : expanded
    ? "w-[min(500px,calc(100vw-32px))]"
    : "w-[min(390px,calc(100vw-32px))]";

  return (
    <div className="relative flex w-full flex-col items-center pt-4">
      <div
        className={`relative flex flex-col items-center transition-[width] duration-300 ease-out ${
          mobileOrbFirst && !isRunning && !isVoicePill ? "w-[180px]" : dockWidthClass
        }`}
      >
        {/* Kairo WebGL Orb anchored cleanly to the chat bar width */}
        <KairoOrb
          mode={orbMode}
          typingGaze={expanded && text.length > 0}
          audioBands={audioBands}
          trayOffsetPx={!isVoicePill && expanded && attachments.length > 0 ? 64 : 0}
          onClick={() => {
            if (mobileOrbFirst) setMobileOrbFirst(false);
            else if (!expanded && !isVoicePill) {
              setExpanded(true);
              setTimeout(() => textareaRef.current?.focus(), 60);
            }
          }}
          onHoldStart={() => void startVoiceCapture()}
          onHoldEnd={() => void stopVoiceCapture(true)}
        />

        {/* Pre-Armed Live Video Card */}
        <KairoVideoStage
          active={listeningMode === "video"}
          audioBands={audioBands}
          onFrameUploaded={(mid) => {
            capturedMediaIdRef.current = mid;
          }}
          onClose={() => void stopVoiceCapture(false)}
        />

        {/* State 1: Liquid-Glass Processing Capsule while running */}
        {isRunning ? (
          <div className="relative z-20 flex w-full justify-center">
            <KairoPillFluid stage={stageText || "Routing..."} settling={stageText === "Done"} onStop={onAbort} />
          </div>
        ) : mobileOrbFirst && !isVoicePill ? (
          <div className="h-[156px]" />
        ) : (
          /* Single Persistent Morphing Bar: Collapsed <-> Expanded <-> Listening <-> Transcribing */
          <div className="relative z-20 flex w-full flex-col items-center">
            {/* Sliding Attachment Tray */}
            {!isVoicePill && expanded && attachments.length > 0 && (
              <div className="flex h-[64px] w-[min(476px,calc(100vw-48px))] items-center gap-2.5 rounded-t-[16px] border border-b-0 border-white/10 bg-[#141518] px-3">
                {attachments.map((att) => (
                  <div key={att.id} className="group relative h-[46px] w-[46px] overflow-hidden rounded-[8px] border border-white/15">
                    <img
                      src={att.previewUrl}
                      alt="Attached frame"
                      onClick={() => setLightboxUrl(att.previewUrl)}
                      className="h-full w-full cursor-pointer object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(att.previewUrl);
                        setAttachments((prev) => prev.filter((x) => x.id !== att.id));
                      }}
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div
              onClick={() => {
                if (!expanded && !isVoicePill) {
                  setExpanded(true);
                  setTimeout(() => textareaRef.current?.focus(), 40);
                }
              }}
              className={`kairo-dock-bar relative flex w-full flex-col justify-between overflow-hidden ${
                isVoicePill
                  ? "h-[46px] justify-center rounded-[23px] px-4 py-0"
                  : expanded
                  ? "is-expanded min-h-[112px] rounded-[22px] px-4 py-3"
                  : "h-[52px] cursor-text rounded-[26px] px-4 py-2"
              }`}
            >
              {isTranscribing ? (
                <div className="flex h-full items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#638cff]" />
                    <span className="text-[13px] font-medium text-[#f5f6f8]">Transcribing voice...</span>
                  </div>
                </div>
              ) : listeningMode !== "none" ? (
                <div className="flex h-full items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#ff5555]" />
                    <span className="text-[13px] font-medium text-[#f5f6f8]">
                      {listeningMode === "video" ? "Listening + Live Cam..." : "Listening — release Space to send"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.currentTarget.blur();
                      spaceHeldRef.current = false;
                      void stopVoiceCapture(true);
                    }}
                    className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full bg-[#ff5555] text-[#f5f6f8] transition-transform active:scale-95"
                    title="Finish speaking"
                  >
                    <Stop weight="fill" size={14} />
                  </button>
                </div>
              ) : !expanded ? (
                <div className="flex h-full items-center justify-between gap-2">
                  <span className="truncate pl-1 text-[13.5px] text-[#828794]">
                    {videoArmed ? "Video armed — hold Space or tap Mic" : "Ask Kairo anything..."}
                  </span>
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setVideoArmed((v) => !v);
                      }}
                      title={videoArmed ? "Disarm camera" : "Arm live camera for voice"}
                      className={`flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors ${
                        videoArmed
                          ? "bg-[#f5f6f8] text-[#0f0f0f]"
                          : "bg-[#21242c] text-[#a6aab4] hover:text-[#f5f6f8]"
                      }`}
                    >
                      <VideoCamera size={16} weight={videoArmed ? "fill" : "regular"} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        void startVoiceCapture();
                      }}
                      title="Voice input (or hold Space)"
                      className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#0007cd] text-[#f5f6f8] transition-colors hover:bg-[#1422e8] active:bg-[#0005a3]"
                    >
                      <Microphone size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    value={text}
                    rows={2}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendText();
                      } else if (e.key === "Escape" && !text.trim() && attachments.length === 0) {
                        setExpanded(false);
                      }
                    }}
                    placeholder={
                      videoArmed
                        ? "Video armed — tap Mic to talk live, or type here..."
                        : "Ask Kairo anything... (Enter to send, hold Space for voice)"
                    }
                    className="w-full resize-none bg-transparent text-[14px] leading-relaxed text-[#f5f6f8] placeholder-[#828794] focus:outline-none"
                  />

                  <div className="mt-2 flex items-center justify-between">
                    {/* Bottom-left minimal controls: + attach & borderless SlidersHorizontal + Policy */}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach image"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-[#21242c] text-[#a6aab4] transition-colors hover:text-[#f5f6f8]"
                      >
                        <Plus size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={onCyclePolicy}
                        title="Cycle routing policy (Auto / Eco / High Assurance)"
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#a6aab4] transition-colors hover:text-[#f5f6f8]"
                      >
                        <SlidersHorizontal size={15} />
                        <span>{policyLabel}</span>
                      </button>
                    </div>

                    {/* Bottom-right action pair: Camera Pre-Arm + Mic/Send */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setVideoArmed((v) => !v);
                        }}
                        title={videoArmed ? "Disarm camera" : "Arm live camera for voice"}
                        className={`flex h-[34px] w-[34px] items-center justify-center rounded-full transition-colors ${
                          videoArmed
                            ? "bg-[#f5f6f8] text-[#0f0f0f]"
                            : "bg-[#21242c] text-[#a6aab4] hover:text-[#f5f6f8]"
                        }`}
                      >
                        <VideoCamera size={16} weight={videoArmed ? "fill" : "regular"} />
                      </button>
                      {hasText ? (
                        <button
                          type="button"
                          onClick={handleSendText}
                          title="Send"
                          className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#0007cd] text-[#f5f6f8] transition-colors hover:bg-[#1422e8] active:bg-[#0005a3]"
                        >
                          <ArrowUp size={16} weight="bold" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            void startVoiceCapture();
                          }}
                          title="Voice input (or hold Space)"
                          className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-[#0007cd] text-[#f5f6f8] transition-colors hover:bg-[#1422e8] active:bg-[#0005a3]"
                        >
                          <Microphone size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {voiceNotice && (
        <p className="mt-2 text-[12px] text-[#828794]" role="status" aria-live="polite">
          {voiceNotice}
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => void handleAttachFiles(e.target.files)}
      />

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
        >
          <img src={lightboxUrl} alt="Attachment preview" className="max-h-[80vh] max-w-[90vw] rounded-xl border border-white/15" />
        </div>
      )}
    </div>
  );
}
