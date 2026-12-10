/**
 * Profile background presets: what shows behind a member's profile header
 * when they have no cover photo (Appearance → Profile background).
 *
 * Ids match worldwecare.com/src/lib/profile-backgrounds.ts, which validates
 * and stores them; this file decides how each one looks.
 */
import { View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { msg, type Msg } from "@/lib/i18n";
import type { Account } from "@/types/api-types";

export type ProfileBackgroundId = Account.AccountProfileBackgroundId;
type PatternKind = "dots" | "stripes" | "grid";

export interface ProfileBackgroundLook {
  id: ProfileBackgroundId;
  name: Msg;
  /** One colour = solid; two = a 135° gradient. */
  colors: readonly [string] | readonly [string, string];
  pattern?: PatternKind;
}

const solid = (key: string, name: Msg, color: string): ProfileBackgroundLook => ({ id: `solid:${key}` as ProfileBackgroundId, name, colors: [color] });
const gradient = (key: string, name: Msg, from: string, to: string): ProfileBackgroundLook => ({ id: `gradient:${key}` as ProfileBackgroundId, name, colors: [from, to] });
const pattern = (key: string, name: Msg, from: string, to: string, kind: PatternKind): ProfileBackgroundLook => ({
  id: `pattern:${key}` as ProfileBackgroundId,
  name,
  colors: [from, to],
  pattern: kind,
});

export const SOLID_BACKGROUNDS: readonly ProfileBackgroundLook[] = [
  solid("violet", msg("mobile.profileBg.solidViolet", "Violet"), "#6748E9"),
  solid("indigo", msg("mobile.profileBg.solidIndigo", "Indigo"), "#4F46E5"),
  solid("sky", msg("mobile.profileBg.solidSky", "Sky"), "#0EA5E9"),
  solid("teal", msg("mobile.profileBg.solidTeal", "Teal"), "#0D9488"),
  solid("green", msg("mobile.profileBg.solidGreen", "Green"), "#16A34A"),
  solid("gold", msg("mobile.profileBg.solidGold", "Gold"), "#DCAE54"),
  solid("amber", msg("mobile.profileBg.solidAmber", "Amber"), "#F59E0B"),
  solid("coral", msg("mobile.profileBg.solidCoral", "Coral"), "#F97360"),
  solid("rose", msg("mobile.profileBg.solidRose", "Rose"), "#F43F5E"),
  solid("berry", msg("mobile.profileBg.solidBerry", "Berry"), "#C026D3"),
  solid("plum", msg("mobile.profileBg.solidPlum", "Plum"), "#7E22CE"),
  solid("slate", msg("mobile.profileBg.solidSlate", "Slate"), "#64748B"),
];

export const GRADIENT_BACKGROUNDS: readonly ProfileBackgroundLook[] = [
  gradient("aurora", msg("mobile.profileBg.gradientAurora", "Aurora"), "#6748E9", "#924CEF"),
  gradient("orchid", msg("mobile.profileBg.gradientOrchid", "Orchid"), "#C06CFF", "#F07AD0"),
  gradient("sunset", msg("mobile.profileBg.gradientSunset", "Sunset"), "#F97360", "#F59E0B"),
  gradient("ocean", msg("mobile.profileBg.gradientOcean", "Ocean"), "#0EA5E9", "#6366F1"),
  gradient("meadow", msg("mobile.profileBg.gradientMeadow", "Meadow"), "#22C55E", "#0D9488"),
  gradient("dusk", msg("mobile.profileBg.gradientDusk", "Dusk"), "#1E1B4B", "#4F46E5"),
  gradient("ember", msg("mobile.profileBg.gradientEmber", "Ember"), "#EA580C", "#FACC15"),
  gradient("blush", msg("mobile.profileBg.gradientBlush", "Blush"), "#FDA4AF", "#F43F5E"),
];

export const PATTERN_BACKGROUNDS: readonly ProfileBackgroundLook[] = [
  pattern("dots-aurora", msg("mobile.profileBg.patternDotsAurora", "Aurora dots"), "#6748E9", "#C06CFF", "dots"),
  pattern("stripes-teal", msg("mobile.profileBg.patternStripesTeal", "Teal stripes"), "#0D9488", "#14B8A6", "stripes"),
  pattern("grid-violet", msg("mobile.profileBg.patternGridViolet", "Violet grid"), "#6748E9", "#8B5CF6", "grid"),
  pattern("dots-ocean", msg("mobile.profileBg.patternDotsOcean", "Ocean dots"), "#0EA5E9", "#06B6D4", "dots"),
  pattern("dots-sunset", msg("mobile.profileBg.patternDotsSunset", "Sunset dots"), "#F43F5E", "#F97316", "dots"),
  pattern("dots-night", msg("mobile.profileBg.patternDotsNight", "Night dots"), "#334155", "#0F172A", "dots"),
];

const ALL = [...SOLID_BACKGROUNDS, ...GRADIENT_BACKGROUNDS, ...PATTERN_BACKGROUNDS];

/** The look for a stored id; undefined for none or an id this build doesn't know. */
export function profileBackgroundLook(id: string | null | undefined): ProfileBackgroundLook | undefined {
  return id ? ALL.find((b) => b.id === id) : undefined;
}

const FILL: ViewStyle = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 };
const DOTS = [
  { top: "18%", left: "14%" },
  { top: "30%", left: "62%" },
  { top: "68%", left: "24%" },
  { top: "74%", left: "80%" },
  { top: "46%", left: "42%" },
  { top: "14%", left: "88%" },
] as const;

function Pattern({ kind }: { kind: PatternKind }) {
  const ink = "rgba(255,255,255,0.34)";
  if (kind === "dots") {
    return (
      <>
        {DOTS.map((d, i) => (
          <View key={i} style={{ position: "absolute", top: d.top, left: d.left, width: 6, height: 6, borderRadius: 3, backgroundColor: ink }} />
        ))}
      </>
    );
  }
  if (kind === "grid") {
    return (
      <>
        <View style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 1, backgroundColor: ink }} />
        <View style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, backgroundColor: ink }} />
      </>
    );
  }
  // Diagonal stripes: wide bands rotated 45°, clipped by the parent.
  return (
    <>
      {Array.from({ length: 14 }, (_, i) => (
        <View
          key={i}
          style={{ position: "absolute", top: "-60%", height: "220%", width: 12, left: `${i * 9 - 20}%`, backgroundColor: "rgba(255,255,255,0.16)", transform: [{ rotate: "45deg" }] }}
        />
      ))}
    </>
  );
}

/**
 * Fills its parent with a profile background (the parent sets size, radius
 * and overflow). Decorative: hidden from screen readers.
 */
export function ProfileBackgroundArt({ look, style }: { look: ProfileBackgroundLook; style?: StyleProp<ViewStyle> }) {
  const [from, to] = look.colors;
  return (
    <View style={[FILL, { overflow: "hidden" }, style]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {to ? (
        <LinearGradient colors={[from, to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} />
      ) : (
        <View style={[FILL, { backgroundColor: from }]} />
      )}
      {look.pattern ? <Pattern kind={look.pattern} /> : null}
    </View>
  );
}
