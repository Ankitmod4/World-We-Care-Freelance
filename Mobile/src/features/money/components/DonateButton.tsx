/**
 * "Donate 💚" — renders NOTHING while donations are off (admin switch or no
 * Stripe key), like the web's DonateButton: a dead button advertises a
 * feature that isn't there. Callers decide whether the cause can receive
 * (published campaign, approved upcoming event, stream that is LIVE).
 */
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { useArea } from "@/theme";
import { Button, GradientButton } from "@/ui";
import { useDonationsConfig } from "../hooks";
import { donateHref, type DonateTarget } from "../recipient";

export interface DonateButtonProps extends DonateTarget {
  /** Extra gate from the caller (e.g. campaign is PUBLISHED). Defaults to true. */
  when?: boolean;
  /** "gradient" (main CTA) or "tonal" (secondary, compact). */
  variant?: "gradient" | "tonal";
  /** Defaults to "Donate 💚" (translated). */
  title?: string;
}

export function DonateButton({ when = true, variant = "gradient", title: titleProp, ...target }: DonateButtonProps) {
  const a = useArea("money");
  const t = useT();
  const { config } = useDonationsConfig();
  if (!when || !config.enabled) return null;

  const title = titleProp ?? t("mobile.money.donateTitle", "Donate 💚");
  const label = target.name ? t("mobile.money.donateToA11y", "Donate to {name}", { name: target.name }) : t("mobile.money.donate", "Donate");
  const go = () => router.push(donateHref(target));

  if (variant === "tonal") {
    return <Button title={title} icon="volunteer-activism" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={go} accessibilityLabel={label} />;
  }
  return <GradientButton title={title} icon="volunteer-activism" gradient={[a.strong, a.deep]} onPress={go} accessibilityLabel={label} accessibilityHint={t("mobile.money.donateHint", "Opens the donation form")} />;
}
