/**
 * Opens a page in one piece: its skeleton shows at once, the real page loads
 * hidden underneath, and they swap when nothing is still on its first load.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, StyleSheet, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useReducedMotion } from "@/theme";
import { PageSkeleton, type PageLayout } from "./PageSkeleton";

/** Quiet time before showing the page, so a request that follows another is waited for too. */
const SETTLE_MS = 60;
/** Never hide a page longer than this; what's missing shows its own skeleton. */
const MAX_WAIT_MS = 8_000;
const SWAP_MS = 180;

const HoldContext = createContext<(() => () => void) | null>(null);

/** Keeps the page's skeleton up while the calling component is on screen. */
export function useHoldPage() {
  const hold = useContext(HoldContext);
  useEffect(() => hold?.(), [hold]);
}

export interface PageLoaderProps {
  layout: PageLayout;
  /** False for pages without a back button. */
  back?: boolean;
  children: ReactNode;
}

export function PageLoader({ layout, back, children }: PageLoaderProps) {
  const client = useQueryClient();
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<"skeleton" | "loading" | "swapping" | "ready">("skeleton");
  const shown = useRef(new Animated.Value(0)).current;
  const holds = useRef(0);
  const recheck = useRef<() => void>(undefined);
  const [hold] = useState(() => () => {
    holds.current++;
    return () => {
      holds.current--;
      recheck.current?.();
    };
  });

  // Let the skeleton reach the screen before the page starts its heavier work.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setStage("loading"));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (stage !== "loading") return;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const busy = () => holds.current > 0 || client.isFetching({ type: "active", predicate: (q) => q.state.status === "pending" }) > 0;
    const check = () => {
      if (busy()) {
        clearTimeout(quiet);
        quiet = undefined;
      } else {
        quiet ??= setTimeout(() => setStage("swapping"), SETTLE_MS);
      }
    };
    recheck.current = check;
    const stop = client.getQueryCache().subscribe(check);
    const limit = setTimeout(() => setStage("swapping"), MAX_WAIT_MS);
    check();
    return () => {
      recheck.current = undefined;
      stop();
      clearTimeout(quiet);
      clearTimeout(limit);
    };
  }, [stage, client]);

  useEffect(() => {
    if (stage !== "swapping") return;
    const anim = Animated.timing(shown, { toValue: 1, duration: reduce ? 0 : SWAP_MS, useNativeDriver: Platform.OS !== "web" });
    anim.start(({ finished }) => finished && setStage("ready"));
    return () => anim.stop();
  }, [stage, reduce, shown]);

  const open = stage === "swapping" || stage === "ready";
  return (
    <View style={{ flex: 1 }}>
      {stage === "skeleton" ? null : (
        <Animated.View
          style={{ flex: 1, opacity: shown }}
          pointerEvents={open ? "auto" : "none"}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        >
          <HoldContext.Provider value={hold}>{children}</HoldContext.Provider>
        </Animated.View>
      )}
      {stage === "ready" ? null : (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} pointerEvents={open ? "none" : "auto"}>
          <PageSkeleton layout={layout} back={back} />
        </Animated.View>
      )}
    </View>
  );
}
