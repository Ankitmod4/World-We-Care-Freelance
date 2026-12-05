/**
 * WHIP publishing on iOS/Android with react-native-webrtc — the native twin
 * of whip.ts (same protocol, same messages):
 *
 *  - sendonly transceivers, H.264 first via setCodecPreferences
 *    (packetization-mode=1, 42e01f first) — HLS can't carry VP8/VP9/AV1.
 *  - no trickle ICE: wait (max 3 s) for gathering, then one full offer.
 *  - POST offer to publishUrl, `Content-Type: application/sdp` +
 *    `Authorization: Bearer <grant token>`; 201 = answer + Location.
 *  - stop = DELETE <Location> with the same Bearer header.
 *
 * react-native-webrtc is loaded lazily and only when its native module is
 * present, so Expo Go (no WebRTCModule) never evaluates it and can show a
 * friendly message instead of crashing. Only native code imports this file
 * (WhipBroadcaster.tsx); the web build uses WhipBroadcaster.web.tsx + whip.ts.
 * The token is kept in memory only — never persisted or logged.
 */
import { NativeModules } from "react-native";
import type {
  MediaStream as RNMediaStream,
  MediaStreamTrack as RNMediaStreamTrack,
  RTCPeerConnection as RNPeerConnection,
  RTCRtpTransceiver as RNTransceiver,
} from "react-native-webrtc";
import { getT } from "@/lib/i18n";
import { orderVideoCodecs, StreamError } from "./whip";

export type WebRTC = typeof import("react-native-webrtc");
export type NativeMediaStream = RNMediaStream;
export type NativeTrack = RNMediaStreamTrack;
export type PeerState = RNPeerConnection["connectionState"];
export type Facing = "user" | "environment";

const GATHER_TIMEOUT_MS = 3000;
const TARGET = { width: 1280, height: 720, frameRate: 30 } as const;

/** What createOffer resolves to (its typing is `any` upstream). */
interface SessionInit {
  type: string | null;
  sdp: string;
}

/** Codec capability as the native side actually returns it (the d.ts only lists mimeType). */
interface NativeCodec {
  mimeType: string;
  sdpFmtpLine?: string;
}

let loaded: WebRTC | null | undefined;

/** react-native-webrtc, or null when this build doesn't include it (Expo Go). */
export function loadWebRTC(): WebRTC | null {
  if (loaded !== undefined) return loaded;
  const nativeModules: Record<string, unknown> = NativeModules;
  if (!nativeModules.WebRTCModule) {
    loaded = null;
    return loaded;
  }
  try {
    // Lazy on purpose: evaluating the package without its native module crashes.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require("react-native-webrtc") as WebRTC;
  } catch {
    loaded = null;
  }
  return loaded;
}

export type PermissionState = "granted" | "denied" | "prompt";

function asPermission(v: unknown): PermissionState {
  return v === "granted" || v === "denied" ? v : "prompt";
}

/** Combined camera + microphone permission state (worst of the two). */
export async function queryAvPermissions(rtc: WebRTC): Promise<PermissionState> {
  try {
    const [cam, mic] = await Promise.all([rtc.permissions.query({ name: "camera" }) as Promise<unknown>, rtc.permissions.query({ name: "microphone" }) as Promise<unknown>]);
    const states = [asPermission(cam), asPermission(mic)];
    if (states.includes("denied")) return "denied";
    if (states.includes("prompt")) return "prompt";
    return "granted";
  } catch {
    return "prompt";
  }
}

/** Ask for camera, then microphone (the OS shows its own prompt for each). True only if both are granted. */
export async function requestAvPermissions(rtc: WebRTC): Promise<boolean> {
  try {
    const cam = (await rtc.permissions.request({ name: "camera" })) as unknown;
    const mic = (await rtc.permissions.request({ name: "microphone" })) as unknown;
    return cam === true && mic === true;
  } catch {
    return false;
  }
}

/** The admin's picture-size limit (Settings → Live streaming → max height), set from the publish ticket. */
let heightCap: number = TARGET.height;

function videoConstraints(facing: Facing) {
  const height = heightCap;
  return { facingMode: facing, width: { ideal: Math.round((height * 16) / 9) }, height: { ideal: height }, frameRate: { ideal: TARGET.frameRate } };
}

/** Keep the camera at or under the server's max height (only ever lowers it below 720p). */
export async function capHeight(media: NativeMediaStream, facing: Facing, maxHeight: number): Promise<void> {
  const next = Math.min(TARGET.height, Math.max(240, Math.round(maxHeight) || TARGET.height));
  if (next === heightCap) return;
  heightCap = next;
  const track = media.getVideoTracks()[0];
  if (!track) return;
  try {
    await track.applyConstraints(videoConstraints(facing));
  } catch {
    // Some cameras refuse a new size mid-stream; the server still caps it.
  }
}

/** Camera (front by default, 720p@30 target) + microphone. */
export async function getNativeMedia(rtc: WebRTC, facing: Facing = "user"): Promise<NativeMediaStream> {
  let media: NativeMediaStream;
  try {
    media = await rtc.mediaDevices.getUserMedia({ video: videoConstraints(facing), audio: true });
  } catch (err) {
    const name = typeof err === "object" && err !== null && "name" in err ? String((err as { name: unknown }).name) : "";
    if (name === "SecurityError" || name === "NotAllowedError") throw new StreamError(getT()("mobile.live.appNotAllowed", "The app isn't allowed to use your camera and microphone. Allow both in Settings, then try again."));
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new StreamError(getT()("mobile.live.noCamMic", "No camera or microphone was found on this device."));
    if (name === "NotReadableError") throw new StreamError(getT()("mobile.live.cameraBusy", "Something else is already using the camera. Close other video apps and try again."));
    throw new StreamError(getT()("mobile.live.cameraStartFailed", "Couldn't start your camera."));
  }
  // getUserMedia silently drops a kind whose permission was refused.
  if (media.getVideoTracks().length === 0 || media.getAudioTracks().length === 0) {
    stopMedia(media);
    throw new StreamError(getT()("mobile.live.needsCamAndMic", "Going live needs both the camera and the microphone. Allow both in Settings, then try again."));
  }
  return media;
}

/** Switch the camera without renegotiating (same track, new device). */
export async function switchFacing(media: NativeMediaStream, facing: Facing): Promise<void> {
  const track = media.getVideoTracks()[0];
  if (!track) return;
  await track.applyConstraints(videoConstraints(facing));
}

export function stopMedia(media: NativeMediaStream | null): void {
  if (!media) return;
  media.getTracks().forEach((t) => t.stop());
  try {
    media.release(false);
  } catch {
    // Already released.
  }
}

function preferH264(rtc: WebRTC, tx: RNTransceiver): void {
  try {
    const caps = rtc.RTCRtpSender.getCapabilities("video");
    const codecs: NativeCodec[] = caps?.codecs ?? [];
    if (codecs.length === 0) return;
    const ordered = orderVideoCodecs(codecs);
    if (!ordered) return;
    // Pass the native objects back untouched: the native side matches them field-for-field.
    tx.setCodecPreferences(ordered as typeof caps.codecs);
  } catch {
    // The server-side track check is the backstop.
  }
}

function iceComplete(pc: RNPeerConnection): Promise<void> {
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

/** Resolve a WHIP Location against the publish URL (RN's URL doesn't resolve relative paths). */
export function resolveLocation(raw: string, base: string): string {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return raw;
  const origin = /^([a-z][a-z0-9+.-]*:\/\/[^/?#]+)/i.exec(base)?.[1] ?? "";
  if (raw.startsWith("//")) return `${base.split(":")[0]}:${raw}`;
  if (raw.startsWith("/")) return `${origin}${raw}`;
  const path = base.replace(/[?#].*$/, "");
  return `${path.slice(0, path.lastIndexOf("/") + 1)}${raw}`;
}

async function exchange(url: string, token: string, sdp: string): Promise<{ answer: string; location: string | null }> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/sdp", Authorization: `Bearer ${token}` },
      body: sdp,
    });
  } catch {
    throw new StreamError(getT()("mobile.live.serverUnreachable", "Couldn't reach the streaming server. Check your connection and try again."));
  }
  if (res.status === 401 || res.status === 403) throw new StreamError(getT()("mobile.live.sessionExpired", "Your place in this session has expired. Rejoin to continue."));
  if (res.status === 404) throw new StreamError(getT()("mobile.live.sessionNotOpen", "That session isn't open on the streaming server."));
  if (!res.ok) throw new StreamError(getT()("mobile.live.serverRefused", "The streaming server refused the connection ({status}).", { status: res.status }));

  const answer = await res.text();
  if (!answer.trim()) throw new StreamError(getT()("mobile.live.serverEmptyReply", "The streaming server sent an empty reply."));
  const raw = res.headers.get("Location");
  return { answer, location: raw ? resolveLocation(raw, url) : null };
}

export interface NativeStreamHandle {
  pc: RNPeerConnection;
  /** DELETE the WHIP resource and close the connection (tracks belong to the preview). */
  close: () => Promise<void>;
}

/** Publish a local stream to a MediaMTX WHIP endpoint. `onState` reports connection-state changes. */
export async function publishNative(rtc: WebRTC, url: string, token: string, media: NativeMediaStream, onState?: (s: PeerState) => void): Promise<NativeStreamHandle> {
  const pc = new rtc.RTCPeerConnection({ iceServers: [] });
  for (const track of media.getTracks()) {
    const tx = pc.addTransceiver(track, { direction: "sendonly", streams: [media] });
    if (track.kind === "video") preferH264(rtc, tx); // before createOffer
  }
  const onChange = () => onState?.(pc.connectionState);
  pc.addEventListener("connectionstatechange", onChange);
  try {
    const offer: SessionInit = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await iceComplete(pc);
    const { answer, location } = await exchange(url, token, pc.localDescription?.sdp ?? offer.sdp);
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    let closed = false;
    return {
      pc,
      close: async () => {
        if (closed) return;
        closed = true;
        pc.removeEventListener("connectionstatechange", onChange);
        if (location) {
          await fetch(location, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
        }
        pc.close();
      },
    };
  } catch (err) {
    pc.removeEventListener("connectionstatechange", onChange);
    pc.close();
    throw err instanceof StreamError ? err : new StreamError(getT()("mobile.live.cameraStreamFailed", "Couldn't start your camera stream."));
  }
}
