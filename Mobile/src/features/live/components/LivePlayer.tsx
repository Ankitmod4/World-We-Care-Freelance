/**
 * Native live player. Inline HLS playback needs expo-video (not installed),
 * so the stage shows the stream art and "Watch" opens the website watch page
 * in the in-app browser. Chat, viewers and info stay native on the screen.
 * The web build uses LivePlayer.web.tsx (inline <video> where HLS plays).
 */
import { openOnWeb } from "@/lib/utils/web-path";
import { liveWebPath } from "../api";
import { StreamThumb } from "./LiveCard";
import { idleOrEndedNote, WatchButton, type LivePlayerProps } from "./StageParts";

export type { LivePlayerProps } from "./StageParts";

export function LivePlayer({ stream, watchUrl, viewers }: LivePlayerProps) {
  return (
    <StreamThumb stream={stream} viewers={viewers}>
      {stream.status === "LIVE" ? (
        <WatchButton label={watchUrl ? "Watch" : "Watch on the web"} onPress={() => openOnWeb(liveWebPath(stream.slug))} />
      ) : (
        idleOrEndedNote(stream)
      )}
    </StreamThumb>
  );
}
