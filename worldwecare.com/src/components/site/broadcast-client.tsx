"use client";

/**
 * Going live.
 *
 * The camera preview is local and starts immediately; publishing is a
 * deliberate second step. Someone about to broadcast to strangers
 * should see themselves, fix their hair and read the visibility line
 * before anything leaves the room.
 *
 * ── THE CONTROLS SIT ON THE PICTURE ──
 *
 * Mute and camera live over the video rather than in a toolbar
 * underneath it, for the same reason every video call puts them
 * there: the thing you check before hitting them is your own face,
 * and a control bar in a different part of the screen makes you look
 * away to answer "am I muted" — the one question this page must never
 * make anybody guess at.
 *
 * ── WHY NOT AUTO-PUBLISH ──
 *
 * A page that starts broadcasting the moment it loads means one
 * misclick puts a person's bedroom in front of an audience. Preview
 * first, then a button that says exactly what it does.
 *
 * ── WHAT GOES OUT: CAMERA, SCREEN OR SLIDES ──
 *
 * A teacher (PDF 4.4: screen sharing, presentation support) can send,
 * instead of the camera:
 *   • a shared screen, window or tab, with the tab's sound mixed in
 *     with the microphone when the browser offers it. PDF or
 *     PowerPoint slides are presented this way, from their own app;
 *   • slides chosen as images, shown by this page with the camera in
 *     a corner (drawn onto a canvas, so viewers get one picture).
 * Switching swaps the track on the same connection (`replaceTrack`),
 * so the broadcast never stops and nothing is renegotiated. MediaMTX
 * keeps one video track per path; the picture just changes.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { canShareScreen, getLocalMedia, getScreen, publish, StreamError, type StreamHandle } from "@/lib/whip";
import { LiveChat } from "./live-chat";
import { useT } from "./locale-context";
import { serverText } from "@/lib/i18n-core";

interface Ticket {
  streamId: string;
  slug: string;
  token: string;
  expiresAt: string;
  publishUrl: string;
  watchUrl: string;
  maxHeight: number;
  maxDurationMin: number;
  recording: boolean;
}

type Phase = "preview" | "starting" | "live" | "ended" | "error";
/** What the picture is: the camera, a shared screen, or slides with the camera in a corner. */
type Source = "camera" | "screen" | "slides";

/** Slides are drawn at this many frames a second: plenty for pages that change by hand. */
const SLIDE_FPS = 15;

/**
 * The height the stage and the chat both take once they are side by
 * side. One constant, used twice — see the note at the stage.
 */
const STAGE_H = "lg:h-[min(calc(100dvh_-_13rem),620px)]";

export function BroadcastClient({
  slug,
  title,
  visibility,
  shareUrl,
  initialStatus = "IDLE",
  initialRecordingEnabled = false,
  classCourse = null,
}: {
  slug: string;
  title: string;
  visibility: "PUBLIC" | "UNLISTED";
  shareUrl: string;
  /** LIVE when the page was reloaded (or reopened) mid-broadcast: the stream is on air but nothing is sending. */
  initialStatus?: "IDLE" | "LIVE";
  /** Whether a recording was asked for, so the Record switch starts in the right place. */
  initialRecordingEnabled?: boolean;
  /** Set when this broadcast is a class: only the course's enrolled students can watch. */
  classCourse?: { title: string; href: string } | null;
}) {
  const t = useT();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const handleRef = useRef<StreamHandle | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [phase, setPhase] = useState<Phase>("preview");
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [recording, setRecording] = useState(false);
  // What the Record switch shows: the wish, which takes effect when video arrives.
  const [recordWanted, setRecordWanted] = useState(initialRecordingEnabled);
  // On air without this page sending (reloaded, or the connection dropped): the button says Reconnect.
  const [onAir, setOnAir] = useState(initialStatus === "LIVE");
  const [endedNote, setEndedNote] = useState<string | null>(null);
  const [viewers, setViewers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // ── screen and slides ──
  const [source, setSource] = useState<Source>("camera");
  const sourceRef = useRef<Source>("camera");
  const [shareable, setShareable] = useState(false); // after mount: phones can't share a screen
  const screenRef = useRef<MediaStream | null>(null);
  const mixRef = useRef<{ ctx: AudioContext; track: MediaStreamTrack } | null>(null);
  const slideImagesRef = useRef<HTMLImageElement[]>([]);
  const [slideCount, setSlideCount] = useState(0);
  const slideIndexRef = useRef(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasTrackRef = useRef<MediaStreamTrack | null>(null);
  const camVideoRef = useRef<HTMLVideoElement | null>(null);
  const drawTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const camOnRef = useRef(true);
  const maxHeightRef = useRef(720);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setShareable(canShareScreen()), []);

  const stopScreen = useCallback(() => {
    screenRef.current?.getTracks().forEach((tr) => tr.stop());
    screenRef.current = null;
    void mixRef.current?.ctx.close().catch(() => undefined);
    mixRef.current = null;
  }, []);

  const stopSlidesDrawing = useCallback(() => {
    if (drawTimerRef.current) clearInterval(drawTimerRef.current);
    drawTimerRef.current = null;
    canvasTrackRef.current?.stop();
    canvasTrackRef.current = null;
  }, []);

  const forgetSlides = useCallback(() => {
    slideImagesRef.current.forEach((img) => URL.revokeObjectURL(img.src));
    slideImagesRef.current = [];
    setSlideCount(0);
  }, []);

  const teardown = useCallback(async () => {
    await handleRef.current?.close().catch(() => undefined);
    handleRef.current = null;
    stopScreen();
    stopSlidesDrawing();
    forgetSlides();
    if (camVideoRef.current) camVideoRef.current.srcObject = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [stopScreen, stopSlidesDrawing, forgetSlides]);

  /** The picture going out now. */
  const videoOut = (): MediaStreamTrack | null => {
    if (sourceRef.current === "screen") return screenRef.current?.getVideoTracks()[0] ?? null;
    if (sourceRef.current === "slides") return canvasTrackRef.current;
    return streamRef.current?.getVideoTracks()[0] ?? null;
  };
  /** The sound going out now: the microphone, mixed with a shared tab's sound. */
  const audioOut = (): MediaStreamTrack | null =>
    mixRef.current?.track ?? streamRef.current?.getAudioTracks()[0] ?? null;

  /** Show the current picture in the preview and, when on air, send it. */
  const showAndSend = async () => {
    const v = videoOut();
    if (videoRef.current) videoRef.current.srcObject = v ? new MediaStream([v]) : null;
    await handleRef.current?.replaceTrack("video", v).catch(() => undefined);
    await handleRef.current?.replaceTrack("audio", audioOut()).catch(() => undefined);
  };

  const switchSource = async (next: Source) => {
    if (next !== "screen") stopScreen();
    if (next !== "slides") stopSlidesDrawing();
    sourceRef.current = next;
    setSource(next);
    await showAndSend();
  };

  const backToCamera = () => switchSource("camera");

  const shareScreen = async () => {
    setError(null);
    let screen: MediaStream | null;
    try {
      screen = await getScreen();
    } catch (err) {
      setError(err instanceof StreamError ? err.message : t("broadcast.shareFailed", "Couldn't share your screen."));
      return;
    }
    if (!screen) return; // they closed the picker
    stopScreen();
    screenRef.current = screen;
    const v = screen.getVideoTracks()[0];
    if (v) {
      // Sharp text matters more than smooth motion for slides and documents.
      v.contentHint = "detail";
      void v.applyConstraints({ height: { max: Math.max(maxHeightRef.current, 720) } }).catch(() => undefined);
      // The browser's own "Stop sharing" bar.
      v.addEventListener("ended", () => {
        if (screenRef.current === screen) void backToCamera();
      });
    }
    const tabSound = screen.getAudioTracks()[0];
    if (tabSound) {
      try {
        const ctx = new AudioContext();
        const out = ctx.createMediaStreamDestination();
        const mic = streamRef.current?.getAudioTracks()[0];
        // Muting still works: a disabled microphone track feeds silence.
        if (mic) ctx.createMediaStreamSource(new MediaStream([mic])).connect(out);
        ctx.createMediaStreamSource(new MediaStream([tabSound])).connect(out);
        void ctx.resume();
        mixRef.current = { ctx, track: out.stream.getAudioTracks()[0] };
      } catch {
        mixRef.current = null; // the shared picture still goes out, with the microphone only
      }
    }
    await switchSource("screen");
  };

  /* ── slides ── */

  const drawSlide = () => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const W = canvas.width;
    const H = canvas.height;
    g.fillStyle = "#0b0f10";
    g.fillRect(0, 0, W, H);
    const img = slideImagesRef.current[slideIndexRef.current];
    if (img?.naturalWidth) {
      const k = Math.min(W / img.naturalWidth, H / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    }
    // The camera in the bottom-right corner, while it's on.
    const cam = camVideoRef.current;
    if (camOnRef.current && cam && cam.readyState >= 2 && cam.videoWidth) {
      const bw = Math.round(W * 0.2);
      const bh = Math.round((bw * 9) / 16);
      const m = Math.round(W * 0.018);
      const x = W - bw - m;
      const y = H - bh - m;
      // Cover-crop the camera into 16:9.
      const sk = Math.max(bw / cam.videoWidth, bh / cam.videoHeight);
      const sw = bw / sk;
      const sh = bh / sk;
      g.save();
      g.beginPath();
      g.roundRect(x, y, bw, bh, Math.round(bw * 0.06));
      g.clip();
      g.drawImage(cam, (cam.videoWidth - sw) / 2, (cam.videoHeight - sh) / 2, sw, sh, x, y, bw, bh);
      g.restore();
      g.strokeStyle = "rgba(255,255,255,0.7)";
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x, y, bw, bh, Math.round(bw * 0.06));
      g.stroke();
    }
  };

  const presentSlides = async () => {
    if (!slideImagesRef.current.length) return;
    stopSlidesDrawing();
    const H = Math.min(720, maxHeightRef.current);
    const canvas = canvasRef.current ?? document.createElement("canvas");
    canvas.width = Math.round((H * 16) / 9);
    canvas.height = H;
    canvasRef.current = canvas;
    if (!camVideoRef.current) {
      const cam = document.createElement("video");
      cam.muted = true;
      cam.playsInline = true;
      camVideoRef.current = cam;
    }
    camVideoRef.current.srcObject = streamRef.current;
    void camVideoRef.current.play().catch(() => undefined);
    drawSlide();
    // A timer, not requestAnimationFrame: rAF stops altogether when the
    // tab is hidden, and a frozen picture is worse than a slow one.
    drawTimerRef.current = setInterval(drawSlide, 1000 / SLIDE_FPS);
    const track = canvas.captureStream(SLIDE_FPS).getVideoTracks()[0] ?? null;
    if (track) track.contentHint = "detail";
    canvasTrackRef.current = track;
    await switchSource("slides");
  };

  const chooseSlides = async (files: FileList | null) => {
    const picked = [...(files ?? [])];
    if (fileRef.current) fileRef.current.value = "";
    if (!picked.length) return;
    const images = picked.filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type)).slice(0, 200);
    if (!images.length) {
      setError(t("broadcast.slidesImagesOnly", "Choose your slides as images (PNG or JPG). For a PDF or PowerPoint, open it in its own window and use Share your screen instead."));
      return;
    }
    setError(null);
    // Exported slides are named Slide1, Slide2 … Slide10: number-aware order.
    images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    const loaded = await Promise.all(
      images.map(async (f) => {
        const img = new Image();
        img.src = URL.createObjectURL(f);
        await img.decode().catch(() => undefined);
        return img;
      }),
    );
    forgetSlides();
    slideImagesRef.current = loaded.filter((img) => img.naturalWidth > 0);
    setSlideCount(slideImagesRef.current.length);
    slideIndexRef.current = 0;
    setSlideIndex(0);
    await presentSlides();
  };

  const goToSlide = useCallback((i: number) => {
    const n = slideImagesRef.current.length;
    if (!n) return;
    const next = Math.max(0, Math.min(n - 1, i));
    slideIndexRef.current = next;
    setSlideIndex(next);
  }, []);

  // Arrow keys and Page Up/Down turn the page (not while typing in the chat).
  useEffect(() => {
    if (source !== "slides") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); goToSlide(slideIndexRef.current + 1); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); goToSlide(slideIndexRef.current - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [source, goToSlide]);

  /* ── preview ───────────────────────────────────────────────── */

  const openCamera = useCallback(async () => {
    setError(null);
    try {
      const stream = await getLocalMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setPhase("preview");
    } catch (err) {
      setError(err instanceof StreamError ? err.message : t("broadcast.cameraFailed", "Couldn't start your camera."));
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    void openCamera();
    return () => { void teardown(); };
    // Once. Retrying is a button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Closing the tab must free the camera light and the server path.
  useEffect(() => {
    const bye = () => { void teardown(); };
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, [teardown]);

  /* ── viewers ───────────────────────────────────────────────── */

  useEffect(() => {
    if (phase !== "live") return;
    const tick = () =>
      void fetch(`/api/user/live/${slug}/viewers`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { viewers?: number; live?: boolean } | null) => {
          if (typeof d?.viewers === "number") setViewers(d.viewers);
          // Ended without us: the time limit, a moderator, or another window.
          if (d?.live === false) {
            void teardown();
            setOnAir(false);
            setPhase("ended");
            setEndedNote(t("broadcast.endedElsewhere", "This broadcast has ended. It may have reached its time limit, or been ended by a moderator or from another window."));
          }
        })
        .catch(() => undefined);
    tick();
    const timer = setInterval(tick, 10_000);
    return () => clearInterval(timer);
  }, [phase, slug, teardown, t]);

  /* ── a dropped connection ──────────────────────────────────── */

  // Watch the WebRTC link while live. "failed" is final; "disconnected"
  // often recovers on its own, so give it 8 seconds before calling it.
  useEffect(() => {
    const pc = handleRef.current?.pc;
    if (phase !== "live" || !pc) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const lost = () => {
      void handleRef.current?.close().catch(() => undefined);
      handleRef.current = null;
      setPhase("preview");
      setError(t("broadcast.connectionLost", "The connection to the streaming server dropped. Press Reconnect to carry on — the broadcast and its chat are still there."));
    };
    const onChange = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (pc.connectionState === "failed") lost();
      else if (pc.connectionState === "disconnected") timer = setTimeout(lost, 8000);
    };
    pc.addEventListener("connectionstatechange", onChange);
    return () => {
      pc.removeEventListener("connectionstatechange", onChange);
      if (timer) clearTimeout(timer);
    };
  }, [phase, t]);

  /* ── going live ────────────────────────────────────────────── */

  const goLive = async () => {
    const stream = streamRef.current;
    if (!stream) { await openCamera(); return; }

    setPhase("starting");
    setError(null);

    const res = await fetch(`/api/user/live/${slug}/start`, { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setError(serverText(t, d?.error) || t("broadcast.startFailed", "Couldn't start the broadcast."));
      setPhase("preview");
      return;
    }
    // Named `ticketRow`, not `t`: `t` is the translator now, and a
    // local shadow of it is a page that silently stops translating.
    const ticketRow = (await res.json()) as Ticket;
    setTicket(ticketRow);
    setRecording(ticketRow.recording);
    maxHeightRef.current = ticketRow.maxHeight;
    // The site's quality cap (Admin → Live streaming → Maximum height).
    await Promise.all(
      stream.getVideoTracks().map((v) =>
        v.applyConstraints({ height: { ideal: Math.min(720, ticketRow.maxHeight), max: ticketRow.maxHeight } }).catch(() => undefined),
      ),
    );

    try {
      // Whatever is chosen now — camera, screen or slides — and the sound.
      const out = new MediaStream([videoOut(), audioOut()].filter((x): x is MediaStreamTrack => !!x));
      handleRef.current = await publish(ticketRow.publishUrl, ticketRow.token, out);
    } catch (err) {
      setError(
        err instanceof StreamError
          ? err.message
          : t("broadcast.serverUnreachable", "Couldn't reach the streaming server."),
      );
      setPhase("preview");
      return;
    }

    // The WHIP POST succeeding is not the same as media arriving. Ask
    // the server to confirm with MediaMTX before anyone is told this
    // is live — a stream that says LIVE with nothing behind it shows
    // a black player to whoever clicks it.
    const confirmed = await confirmLive();
    if (!confirmed.live) {
      await handleRef.current?.close().catch(() => undefined);
      handleRef.current = null;
      // `problem` is the server saying what actually arrived — no
      // video, or a codec viewers can't play. Only fall back to the
      // generic network guess when nothing reached MediaMTX at all,
      // which is the case that guess was written for.
      setError(
        confirmed.problem ??
          t(
            "broadcast.noVideo",
            "Your camera is on, but your video didn't reach the live server. Check your internet connection and try again. If it keeps happening, the live server may be down — please let us know.",
          ),
      );
      setPhase("preview");
      return;
    }
    setOnAir(true);
    setPhase("live");
    // Recording waits for video, so a switch flipped in the preview starts now.
    if (recordWanted && !ticketRow.recording) void setRecordingWanted(true);
  };

  const setRecordingWanted = async (wanted: boolean) => {
    setRecordWanted(wanted);
    const res = await fetch(`/api/user/live/${slug}/recording`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wanted }),
    }).catch(() => null);
    const d = res?.ok ? ((await res.json()) as { recording?: boolean }) : null;
    if (!d) {
      setRecordWanted(!wanted);
      setError(t("broadcast.recordingFailed", "Couldn't change the recording. Try again."));
      return;
    }
    setRecording(!!d.recording);
    if (wanted && !d.recording && phase === "live") {
      setRecordWanted(false);
      setError(t("broadcast.recordingUnavailable", "Recording couldn't start on the streaming server."));
    }
  };

  /**
   * Poll the confirm endpoint for a few seconds.
   *
   * MediaMTX takes a moment to register a new publisher, so a single
   * check right after the handshake reports "no" on a broadcast that
   * is about to be perfectly fine.
   */
  const confirmLive = async (): Promise<{ live: boolean; problem?: string }> => {
    let problem: string | undefined;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const res = await fetch(`/api/user/live/${slug}/live`, { method: "POST" }).catch(() => null);
      if (res?.ok) {
        const d = (await res.json()) as { live?: boolean; problem?: string };
        if (d.live) return { live: true };
        // Keep the most recent explanation. A codec problem does not
        // resolve itself on the next poll, but the tracks can take a
        // moment to appear, so we keep polling and report at the end.
        if (d.problem) problem = d.problem;
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
    return { live: false, problem };
  };

  const endBroadcast = async () => {
    if (
      !window.confirm(
        t("broadcast.endConfirm", "End this broadcast? Everyone watching will be disconnected."),
      )
    )
      return;
    setBusy(true);
    const res = await fetch(`/api/user/live/${slug}/end`, { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      // Still on air: say so rather than leaving people watching a broadcast we think has ended.
      setBusy(false);
      setError(t("broadcast.endFailed", "Couldn't end the broadcast. Check your connection and try again."));
      return;
    }
    await teardown();
    setBusy(false);
    setPhase("ended");
    router.push(`/live/${slug}`);
  };


  const toggleMic = () => {
    const on = !micOn;
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = on; });
    setMicOn(on);
  };
  const toggleCam = () => {
    const on = !camOn;
    streamRef.current?.getVideoTracks().forEach((t) => { t.enabled = on; });
    camOnRef.current = on;
    setCamOn(on);
  };

  const share = async () => {
    await navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  /* ── render ────────────────────────────────────────────────── */

  const liveNow = phase === "live";

  return (
    <div className="mx-auto w-full max-w-[1100px] px-3 py-4 sm:px-5 sm:py-6">
      {/*
       * Stage on the left, chat on the right from `lg` up.
       *
       * THE BROADCASTER NEEDS THIS MORE THAN THE VIEWER DOES. They
       * are the only person watching their own chat while it is
       * happening, and they are the one who can remove something from
       * it — a moderation control the owner cannot see during the
       * broadcast is not a moderation control.
       */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div>
      {/*
        16:9 when the chat is stacked underneath, and the CHAT'S OWN
        HEIGHT once they sit side by side — two columns that end at
        different points look like one of them failed to load.

        `STAGE_H` is shared with the chat below rather than written
        twice: they only look deliberate while the two numbers agree,
        and two copies of a magic number is one copy and a future bug.

        Note the underscores. Tailwind turns them into spaces, and
        `calc()` REQUIRES the spaces around its operator — the version
        of this without them was invalid CSS, so the browser dropped
        the declaration and the height silently never applied.
      */}
      {/*
       * The stage and its controls are SIBLINGS, not parent and
       * child. On a phone the bar sits under the picture; from `sm`
       * up it floats on it. It cannot do both while it lives inside
       * an `overflow-hidden` box — CSS has no way to move a child out
       * of one — and rendering it twice would put two "Go live"
       * buttons in the accessibility tree.
       */}
      <div className="relative">
      <div
        className={`relative w-full overflow-hidden rounded-[14px] bg-[#0b0f10] shadow-card aspect-video lg:aspect-auto ${STAGE_H}`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          // `contain`, not `cover`. While the stage was exactly 16:9
          // the two were identical; now that it is taller than the
          // camera's frame, `cover` would crop the sides — and a
          // preview that crops is showing the broadcaster something
          // different from what is going out, which is the one thing
          // a preview must never do.
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ${
            camOn || source !== "camera" ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Camera off gets a face, not a void. */}
        {!camOn && source === "camera" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-[22px] font-semibold text-white/80 sm:h-20 sm:w-20 sm:text-[26px]">
              {title.trim().charAt(0).toUpperCase() || "?"}
            </span>
            <p className="text-[13px] text-white/60">{t("broadcast.cameraOff", "Your camera is off")}</p>
          </div>
        )}

        {/* ── what's going out, top-left: the screen, or the slide controls ── */}
        {source === "screen" && (
          <span className="absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur">
            <ScreenIcon size={14} />
            {t("broadcast.sharingScreen", "Sharing your screen")}
          </span>
        )}
        {source === "slides" && slideCount > 0 && (
          <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-full bg-black/60 p-1 text-white backdrop-blur">
            <button
              type="button"
              onClick={() => goToSlide(slideIndex - 1)}
              disabled={slideIndex === 0}
              aria-label={t("broadcast.prevSlide", "Previous slide")}
              title={t("broadcast.prevSlide", "Previous slide")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
            >
              <ArrowIcon dir="left" />
            </button>
            <span className="min-w-[3.5rem] text-center text-[12.5px] font-medium tabular-nums" aria-live="polite">
              {t("broadcast.slideOf", "{n} / {total}", { n: slideIndex + 1, total: slideCount })}
            </span>
            <button
              type="button"
              onClick={() => goToSlide(slideIndex + 1)}
              disabled={slideIndex >= slideCount - 1}
              aria-label={t("broadcast.nextSlide", "Next slide")}
              title={t("broadcast.nextSlide", "Next slide")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40"
            >
              <ArrowIcon dir="right" />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="ml-0.5 inline-flex h-8 items-center rounded-full px-2.5 text-[12px] font-medium hover:bg-white/15"
            >
              {t("broadcast.changeSlides", "Change")}
            </button>
          </div>
        )}

        {/* ── state, top-right: the one thing you glance up to check ── */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-end gap-2 bg-gradient-to-b from-black/55 to-transparent p-3">
          {liveNow ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5484d] px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" aria-hidden />
                {t("nav.live", "Live")}
              </span>
              <span className="rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium tabular-nums text-white backdrop-blur">
                {t("live.nWatching", "{n} watching", { n: viewers })}
              </span>
              {recording && (
                <span className="rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium text-[#ff8f96] backdrop-blur">
                  {t("live.recording", "Recording")}
                </span>
              )}
            </>
          ) : (
            <span className="rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium text-white/85 backdrop-blur">
              {phase === "ended"
                ? t("live.ended", "Ended")
                : onAir
                  ? t("broadcast.onAirNotSending", "On air \u2014 not sending video")
                  : t("broadcast.previewOnly", "Preview \u2014 nobody can see this yet")}
            </span>
          )}
        </div>

      </div>

        {/*
         * ── the controls ──
         *
         * ON THE PICTURE FROM `sm` UP, UNDER IT ON A PHONE. Overlaid,
         * this bar was covering roughly a fifth of a portrait video —
         * on the broadcaster's own preview, which is the one picture
         * they need to be able to see. There is empty page below it
         * and none to spare inside it.
         */}
        <div className="mt-2 flex flex-col items-center gap-2 sm:absolute sm:inset-x-0 sm:bottom-0 sm:mt-0 sm:bg-gradient-to-t sm:from-black/70 sm:to-transparent sm:px-3 sm:pb-4 sm:pt-10">
          {error && (
            <p
              role="alert"
              className="max-w-[62ch] rounded-[10px] bg-black/75 px-3 py-2 text-center text-[12.5px] leading-relaxed text-[#ff9aa1] backdrop-blur"
            >
              {error}
            </p>
          )}

          {/* On the page the black pill is invisible against a dark
              background, so it borrows a surface colour there and
              only goes black once it is over the video. */}
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-[28px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-1.5 backdrop-blur sm:border-transparent sm:bg-black/55">
            <CircleButton
              label={
                micOn
                  ? t("broadcast.muteMic", "Mute your microphone")
                  : t("broadcast.unmuteMic", "Unmute your microphone")
              }
              pressed={!micOn}
              onClick={toggleMic}
              disabled={phase === "error"}
            >
              {micOn ? <MicIcon /> : <MicOffIcon />}
            </CircleButton>

            <CircleButton
              label={
                camOn
                  ? t("broadcast.camOff", "Turn your camera off")
                  : t("broadcast.camOn", "Turn your camera on")
              }
              pressed={!camOn}
              onClick={toggleCam}
              disabled={phase === "error"}
            >
              {camOn ? <CamIcon /> : <CamOffIcon />}
            </CircleButton>

            <CircleButton
              label={
                copied
                  ? t("campaignDetail.copied", "Link copied")
                  : t("broadcast.copyLink", "Copy the link to share")
              }
              onClick={() => void share()}
            >
              {copied ? <CheckIcon /> : <LinkIcon />}
            </CircleButton>

            <CircleButton
              label={
                recordWanted
                  ? t("broadcast.stopRecording", "Stop recording")
                  : t("broadcast.startRecording", "Record this broadcast")
              }
              pressed={recordWanted}
              onClick={() => void setRecordingWanted(!recordWanted)}
              disabled={phase === "error" || phase === "starting" || phase === "ended"}
            >
              <RecIcon />
            </CircleButton>

            {shareable && (
              <CircleButton
                label={
                  source === "screen"
                    ? t("broadcast.stopSharing", "Stop sharing your screen")
                    : t("broadcast.shareScreen", "Share your screen")
                }
                pressed={source === "screen"}
                onClick={() => void (source === "screen" ? backToCamera() : shareScreen())}
                disabled={phase === "error" || phase === "starting" || phase === "ended"}
              >
                <ScreenIcon />
              </CircleButton>
            )}

            <CircleButton
              label={
                source === "slides"
                  ? t("broadcast.stopSlides", "Stop presenting slides")
                  : t("broadcast.presentSlides", "Present slides")
              }
              pressed={source === "slides"}
              onClick={() => {
                if (source === "slides") void backToCamera();
                else if (slideImagesRef.current.length) void presentSlides();
                else fileRef.current?.click();
              }}
              disabled={phase === "error" || phase === "starting" || phase === "ended"}
            >
              <SlidesIcon />
            </CircleButton>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              hidden
              onChange={(e) => void chooseSlides(e.target.files)}
            />

            <span className="mx-1 h-6 w-px bg-white/15" aria-hidden />

            {onAir && !liveNow && phase !== "ended" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void endBroadcast()}
                className="inline-flex h-10 items-center rounded-full border border-white/25 px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-60 sm:h-11"
              >
                {t("live.end", "End")}
              </button>
            )}
            {liveNow ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void endBroadcast()}
                className="inline-flex h-10 items-center rounded-full bg-[#e5484d] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#d13840] disabled:opacity-60 sm:h-11 sm:px-5 sm:text-[14px]"
              >
                {t("live.end", "End")}
              </button>
            ) : (
              <button
                type="button"
                disabled={phase === "error" || phase === "starting" || phase === "ended"}
                onClick={() => void goLive()}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[color:var(--color-brand)] px-4 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)] disabled:opacity-60 sm:h-11 sm:px-5 sm:text-[14px]"
              >
                {phase === "starting" && (
                  <span
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                    aria-hidden
                  />
                )}
                {phase === "starting"
                  ? t("broadcast.connecting", "Connecting…")
                  : onAir
                    ? t("broadcast.reconnect", "Reconnect")
                    : t("live.goLive", "Go live")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── below the player, like every video page you've used ── */}
      <div className="mt-4">
        <h1 className="text-[19px] font-semibold leading-snug tracking-[-0.02em] sm:text-[22px]">
          {title}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[color:var(--color-text-muted)]">
          <span className="[overflow-wrap:anywhere]">
            {classCourse ? (
              <>
                {t("broadcast.classFor", "A class of")}{" "}
                <a href={classCourse.href} className="font-medium text-[color:var(--color-brand)] hover:underline">
                  {classCourse.title}
                </a>
                {" \u2014 "}
                {t("broadcast.classOnly", "only the course's enrolled students can watch")}
              </>
            ) : visibility === "PUBLIC"
              ? t("broadcast.public", "Public — listed on Live while you're broadcasting")
              : t("broadcast.unlisted", "Unlisted — only people you send the link to")}
          </span>
          {liveNow && ticket && (
            <>
              <span aria-hidden>·</span>
              <span>
                {t("broadcast.endsAfter", "Ends automatically after {n} minutes", {
                  n: ticket.maxDurationMin,
                })}
              </span>
            </>
          )}
        </p>

        <p className="mt-3 max-w-[70ch] text-[13px] leading-relaxed text-[color:var(--color-text-subtle)]">
          {liveNow && classCourse
            ? t(
                "broadcast.liveNoteClass",
                "Your enrolled students can watch now. {recording} Live video is relayed by our streaming server, so it's encrypted in transit but not end-to-end encrypted.",
                {
                  recording: recording
                    ? t("broadcast.isRecording", "This broadcast is being recorded.")
                    : t("broadcast.notRecording", "Nothing is being recorded."),
                },
              )
            : liveNow
            ? t(
                "broadcast.liveNote",
                "Anyone {where} can watch. {recording} Live video is relayed by our streaming server, so it's encrypted in transit but not end-to-end encrypted.",
                {
                  where:
                    visibility === "PUBLIC"
                      ? t("broadcast.onLivePage", "on the Live page")
                      : t("broadcast.withYourLink", "with your link"),
                  recording: recording
                    ? t("broadcast.isRecording", "This broadcast is being recorded.")
                    : t("broadcast.notRecording", "Nothing is being recorded."),
                },
              )
            : t(
                "broadcast.previewNote",
                "Your camera is only showing on this device until you press Go live. Nobody can see or hear you yet.",
              )}
        </p>

        {phase !== "ended" && phase !== "error" && source === "camera" && (
          <p className="mt-2 max-w-[70ch] text-[12.5px] leading-relaxed text-[color:var(--color-text-subtle)]">
            {shareable
              ? t("broadcast.presentHint", "Presenting? Use Share your screen to show a window with your slides, a document or a website, or Present slides to show slides saved as images, with your camera in the corner.")
              : t("broadcast.presentHintPhone", "Presenting? Use Present slides to show slides saved as images, with your camera in the corner.")}
          </p>
        )}

        {endedNote && (
          <p role="status" className="mt-3 max-w-[70ch] rounded-[12px] bg-[color:var(--color-surface-muted)] px-3.5 py-2.5 text-[13px] leading-relaxed">
            {endedNote}{" "}
            <a href={`/live/${slug}`} className="font-medium text-[color:var(--color-brand)] hover:underline">
              {t("broadcast.seeStream", "See the stream page")}
            </a>
          </p>
        )}
        {onAir && phase === "preview" && !error && (
          <p className="mt-3 max-w-[70ch] rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
            {t("broadcast.resumeNote", "Your broadcast is still on air, but this page isn't sending video. Press Reconnect to carry on, or End to finish.")}
          </p>
        )}

        {phase === "error" && (
          <button
            type="button"
            onClick={() => void openCamera()}
            className="mt-3 inline-flex h-10 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13.5px] font-medium transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]"
          >
            {t("broadcast.retryCamera", "Try the camera again")}
          </button>
        )}
      </div>
      </div>

        {/* Signed in by definition — this page redirects to login. */}
        <div className={STAGE_H}>
          <LiveChat slug={slug} status={phase === "ended" ? "ENDED" : liveNow || onAir ? "LIVE" : "IDLE"} signedIn />
        </div>
      </div>
    </div>
  );
}

/* ── control primitives ──────────────────────────────────────── */

/**
 * A round toggle on the player.
 *
 * `pressed` means the OFF state — muted, camera down, recording — and
 * it fills red, which is the convention every video call already
 * taught people. A control whose two states differ only by icon is
 * one people misread at a glance, and misreading "am I muted" is the
 * one mistake this page must not invite.
 */
function CircleButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed === undefined ? undefined : pressed}
      title={label}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-40 ${
        pressed
          ? "bg-[#e5484d] text-white hover:bg-[#d13840]"
          : "bg-white/10 text-white hover:bg-white/20"
      }`}
    >
      {children}
    </button>
  );
}

const ICON = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function MicIcon() {
  return (
    <svg {...ICON}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg {...ICON}>
      <path d="M15 5a3 3 0 00-6 0v5m0 2.2A3 3 0 0015 12v-1" />
      <path d="M5.5 11a6.5 6.5 0 0010.9 4.8M18.5 11v.6M12 17.5V21M8.5 21h7" />
      <path d="M4 3l16 18" />
    </svg>
  );
}

function CamIcon() {
  return (
    <svg {...ICON}>
      <rect x="2.5" y="6.5" width="12" height="11" rx="2.5" />
      <path d="M14.5 11l6-3v8l-6-3z" />
    </svg>
  );
}

function CamOffIcon() {
  return (
    <svg {...ICON}>
      <path d="M14.5 11l6-3v8l-3-1.5" />
      <path d="M11 6.5h1a2.5 2.5 0 012.5 2.5v1m0 4.5a2.5 2.5 0 01-2.5 2.5H5A2.5 2.5 0 012.5 15V9a2.5 2.5 0 012.5-2.5" />
      <path d="M4 3l16 18" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg {...ICON}>
      <path d="M10 13.5a3.5 3.5 0 005 0l3-3a3.5 3.5 0 00-5-5l-1 1" />
      <path d="M14 10.5a3.5 3.5 0 00-5 0l-3 3a3.5 3.5 0 005 5l1-1" />
    </svg>
  );
}

function ScreenIcon({ size = 20 }: { size?: number }) {
  return (
    <svg {...ICON} width={size} height={size}>
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M8.5 20h7M12 16.5V20" />
    </svg>
  );
}

function SlidesIcon() {
  return (
    <svg {...ICON}>
      <path d="M3 4.5h18M4.5 4.5v10a1.5 1.5 0 001.5 1.5h12a1.5 1.5 0 001.5-1.5v-10" />
      <path d="M12 16v3M9 21l3-2 3 2" />
      <path d="M9 12.5v-3M12 12.5V8M15 12.5v-2" />
    </svg>
  );
}

function ArrowIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg {...ICON} width={16} height={16}>
      <path d={dir === "left" ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} />
    </svg>
  );
}

function RecIcon() {
  return (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...ICON}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

