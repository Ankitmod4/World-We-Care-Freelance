import type { PressableProps } from "react-native";
import { Button } from "./Button";
import type { IconName } from "./Icon";

export interface GradientButtonProps extends Omit<PressableProps, "children"> {
  title: string;
  loading?: boolean;
  /** Label while busy ("Saving…"). Defaults to a spinner. */
  loadingTitle?: string;
  icon?: IconName;
  /** Kept for older call sites; the designs use one gold main button everywhere. */
  gradient?: readonly [string, string];
  /** "aurora" for a violet secondary action. */
  tone?: "gold" | "aurora";
}

/** The screen's main action: the full-width gold button. */
export function GradientButton({ gradient, tone = "gold", ...rest }: GradientButtonProps) {
  void gradient;
  return <Button variant={tone === "aurora" ? "aurora" : "primary"} {...rest} />;
}
