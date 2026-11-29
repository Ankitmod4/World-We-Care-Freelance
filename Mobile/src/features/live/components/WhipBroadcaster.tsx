/**
 * Native stage for the studio. Publishing is WebRTC/WHIP, which needs
 * react-native-webrtc (not installed), so camera broadcasting happens on
 * the website for now. The studio still manages the stream natively
 * (status, recording, viewers, chat moderation, End).
 * The web build uses WhipBroadcaster.web.tsx.
 */
import { useImperativeHandle } from "react";
import { View } from "react-native";
import { openOnWeb } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText } from "@/ui";
import { broadcastWebPath } from "../api";
import type { WhipBroadcasterProps } from "./broadcaster-types";
import { StreamThumb } from "./LiveCard";
import { StageNote, WatchButton } from "./StageParts";

export type { BroadcasterHandle, WhipBroadcasterProps } from "./broadcaster-types";

export function WhipBroadcaster({ stream, viewers, ref }: WhipBroadcasterProps) {
  const { spacing } = useTheme();
  useImperativeHandle(ref, () => ({ stop: async () => undefined }), []);

  const ended = stream.status === "ENDED";
  return (
    <View style={{ gap: spacing.md }}>
      <StreamThumb stream={stream} viewers={viewers}>
        {ended ? (
          <StageNote emoji="🎬" title="This broadcast has ended" />
        ) : (
          <StageNote emoji="📷" title={stream.status === "LIVE" ? "You're live from the web" : "Camera broadcasting needs the web for now"} />
        )}
      </StreamThumb>
      {ended ? null : (
        <>
          <AppText variant="caption" tone="muted">
            {stream.status === "LIVE"
              ? "Keep the broadcaster tab open. Status, recording, viewers and chat moderation work from here."
              : "Open the broadcaster in a browser, check your preview, then tap Go live. Status, recording, viewers and chat update here."}
          </AppText>
          <View style={{ alignItems: "flex-start" }}>
            <WatchButton icon="open-in-new" label="Open broadcaster on the web" onPress={() => openOnWeb(broadcastWebPath(stream.slug))} />
          </View>
        </>
      )}
    </View>
  );
}
