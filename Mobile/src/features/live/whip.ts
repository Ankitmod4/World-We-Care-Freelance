/**
 * WHIP publishing, by hand — a port of the website's src/lib/whip.ts.
 * Browser-only (RTCPeerConnection / getUserMedia): import it from *.web.tsx.
 * (`orderVideoCodecs` and `StreamError` are platform-neutral; the native
 * broadcaster in whip-native.ts reuses them.)
 *
 *  - sendonly transceivers, H.264 first (packetization-mode=1, constrained
 *    baseline 42e01f first) — HLS can't carry VP8/VP9/AV1.
 *  - no trickle ICE: wait (max 3 s) for gathering, then one full offer.
 *  - POST offer to publishUrl with `Content-Type: application/sdp` and
 *    `Authorization: Bearer <grant token>`; 201 = answer + Location.
 *  - stop = DELETE <Location> with the same Bearer header.
 * The token is kept in memory only — never persisted or logged.
 */
import { getT } from "@/lib/i18n";

const GATHER_TIMEOUT_MS = 3000;
const H264 = /h264/i;

/** The codec fields the ranking reads (DOM RTCRtpCodec and react-native-webrtc's capability objects both fit). */
export interface CodecLike {
  mimeType: string;
  sdpFmtpLine?: string;
}

function rankH264(codec: CodecLike): number {
  const fmtp = codec.sdpFmtpLine ?? "";
  if (!/packetization-mode=1/.test(fmtp)) return 2;
  if (/profile-level-id=42e01f/i.test(fmtp)) return 0;
  return 1;
}

/** H.264 entries first (ranked), the rest kept after in their original order. */
export function orderVideoCodecs<T extends CodecLike>(codecs: readonly T[]): T[] | null {
  const h264 = codecs.filter((c) => H264.test(c.mimeType));
  if (h264.length === 0) return null;
  const ranked = h264
    .map((c, i) => ({ c, i, r: rankH264(c) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
  return [...ranked, ...codecs.filter((c) => !H264.test(c.mimeType))];
}

/** Can this browser send H.264 (packetization-mode=1) at all? Unknown → true. */
export function canSendH264(): boolean {
  if (typeof RTCRtpSender === "undefined" || !RTCRtpSender.getCapabilities) return true;
  const caps = RTCRtpSender.getCapabilities("video");
  if (!caps) return true;
  return caps.codecs.some((c) => H264.test(c.mimeType) && /packetization-mode=1/.test(c.sdpFmtpLine ?? ""));
}

function preferH264(tx: RTCRtpTransceiver): void {
  if (typeof tx.setCodecPreferences !== "function") return;
  const caps = RTCRtpSender.getCapabilities?.("video");
  if (!caps?.codecs?.length) return;
  const ordered = orderVideoCodecs(caps.codecs);
  if (!ordered) return;
  try {
    tx.setCodecPreferences(ordered);
  } catch {
    // The server-side track check is the backstop.
  }
}

export class StreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StreamError";
  }
}

export interface StreamHandle {
  pc: RTCPeerConnection;
  close: () => Promise<void>;
}

function iceComplete(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    const timer = setTimeout(() => done(), GATHER_TIMEOUT_MS);
    function done() {
      pc.removeEventListener("icegatheringstatechange", check);
      clearTimeout(timer);
      resolve();
    }
    pc.addEventListener("icegatheringstatechange", check);
  });
}

async function exchange(url: string, token: string, offer: RTCSessionDescriptionInit): Promise<{ answer: string; location: string | null }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/sdp", Authorization: `Bearer ${token}` },
      body: offer.sdp ?? "",
    });
  } catch {
    throw new StreamError(getT()("mobile.live.serverUnreachable", "Couldn't reach the streaming server. Check your connection and try again."));
  }
  if (res.status === 401 || res.status === 403) throw new StreamError(getT()("mobile.live.sessionExpired", "Your place in this session has expired. Rejoin to continue."));
  if (res.status === 404) throw new StreamError(getT()("mobile.live.sessionNotOpen", "That session isn't open on the streaming server."));
  if (!res.ok) throw new StreamError(getT()("mobile.live.serverRefused", "The streaming server refused the connection ({status}).", { status: res.status }));

  const answer = await res.text();
  if (!answer.trim()) throw new StreamError(getT()("mobile.live.serverEmptyReply", "The streaming server sent an empty reply."));
  // Location is relative to the request URL (WHIP spec).
  const raw = res.headers.get("Location");
  const location = raw ? new URL(raw, url).toString() : null;
  return { answer, location };
}

function attachClose(pc: RTCPeerConnection, location: string | null, token: string): StreamHandle {
  let closed = false;
  return {
    pc,
    close: async () => {
      if (closed) return;
      closed = true;
      if (location) {
        await fetch(location, { method: "DELETE", headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => undefined);
      }
      // Tracks belong to the preview; the caller stops them.
      pc.close();
    },
  };
}

/** Publish a local MediaStream to a MediaMTX WHIP endpoint. */
export async function publish(url: string, token: string, stream: MediaStream): Promise<StreamHandle> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  for (const track of stream.getTracks()) {
    const tx = pc.addTransceiver(track, { direction: "sendonly", streams: [stream] });
    if (track.kind === "video") preferH264(tx); // before createOffer
  }
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await iceComplete(pc);
    const { answer, location } = await exchange(url, token, pc.localDescription ?? offer);
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    return attachClose(pc, location, token);
  } catch (err) {
    pc.close();
    throw err instanceof StreamError ? err : new StreamError(getT()("mobile.live.cameraStreamFailed", "Couldn't start your camera stream."));
  }
}

/** Camera + mic (ideal 1280×720, echo cancellation + noise suppression), with readable failures. */
/** Lower the camera to the server's max height when it is under 720p (no-op otherwise). */
export async function capHeight(media: MediaStream, maxHeight: number): Promise<void> {
  const height = Math.min(720, Math.max(240, Math.round(maxHeight) || 720));
  const track = media.getVideoTracks()[0];
  if (!track || height >= 720) return;
  try {
    await track.applyConstraints({ width: { ideal: Math.round((height * 16) / 9) }, height: { ideal: height, max: height } });
  } catch {
    // The server still caps it.
  }
}

export async function getLocalMedia(maxHeight = 720): Promise<MediaStream> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new StreamError(getT()("mobile.live.browserNoCamera", "This browser can't use your camera. Try Chrome, Edge, Firefox or Safari."));
  }
  const height = Math.min(720, maxHeight);
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: Math.round((height * 16) / 9) }, height: { ideal: height } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") throw new StreamError(getT()("mobile.live.browserBlocked", "Your browser blocked access to the camera and microphone. Allow it in the address bar, then try again."));
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new StreamError(getT()("mobile.live.noCamMic", "No camera or microphone was found on this device."));
    if (name === "NotReadableError") throw new StreamError(getT()("mobile.live.cameraBusy", "Something else is already using the camera. Close other video apps and try again."));
    throw new StreamError(getT()("mobile.live.cameraStartFailed", "Couldn't start your camera."));
  }
}
