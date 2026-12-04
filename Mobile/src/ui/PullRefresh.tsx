import { useEffect, useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";
import { useTheme } from "@/theme";

/** Pull to refresh. The circle only shows when the person pulled; background refreshes stay silent. */
export function PullRefresh({ refreshing, onRefresh, ...rest }: RefreshControlProps) {
  const { colors } = useTheme();
  const [pulled, setPulled] = useState(false);

  useEffect(() => {
    if (!pulled) return;
    if (refreshing) return () => setPulled(false);
    // The refresh never started, or finished at once.
    const timer = setTimeout(() => setPulled(false), 500);
    return () => clearTimeout(timer);
  }, [pulled, refreshing]);

  return (
    <RefreshControl
      progressBackgroundColor={colors.surface}
      {...rest}
      refreshing={pulled}
      onRefresh={() => {
        setPulled(true);
        onRefresh?.();
      }}
    />
  );
}
