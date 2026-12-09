import type { ReactNode, Ref } from "react";
import type { MessagingLive as L } from "@/types/api-types";

/** Imperative controls the studio uses on the stage (End tears down WHIP + camera). */
export interface BroadcasterHandle {
  stop: () => Promise<void>;
}

export interface WhipBroadcasterProps {
  stream: L.LiveStreamCard;
  viewers?: number;
  recording: boolean;
  /** After start → WHIP publish → confirm go-live succeeds. */
  onLive: (ticket: L.LiveBroadcastTicket) => void;
  /** Shown over the bottom of the stage (latest chat lines). */
  overlay?: ReactNode;
  /** Muted line under "Ready when you are" (who will see it, guidelines). */
  note?: string;
  ref?: Ref<BroadcasterHandle>;
}
