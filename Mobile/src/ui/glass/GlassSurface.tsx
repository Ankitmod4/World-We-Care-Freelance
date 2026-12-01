import { useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";
import { useTheme, withAlpha } from "@/theme";

export type GlassVariant = "card" | "strong" | "solid";

export interface GlassSurfaceProps {
  children?: ReactNode;
  /** card (default container) · strong (long text, forms, money) · solid (a card lifted into focus: nothing shows through). */
  variant?: GlassVariant;
  /** Corner radius; defaults to the card radius (20). */
  rounded?: number;
  /** Inner padding; defaults to 16. Pass 0 for edge-to-edge media. */
  padding?: number;
  /** Drop the soft shadow (e.g. rows inside an already-elevated panel). */
  flat?: boolean;
  /** Use the elevated shadow (a card that has been lifted into focus). */
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * Faux glass — what makes a card read as glass without a real blur:
 *  1. a translucent fill, so the AmbientBackground's colour shows through;
 *  2. a gradient "edge light": bright where light would catch the top-left
 *     rim, fading toward the bottom-right (drawn with SVG, so the fill stays
 *     see-through — a gradient behind the fill would whiten the whole card);
 *  3. a diagonal sheen across the upper half;
 *  4. a soft tinted shadow that lifts it off the background.
 *
 * Cheap enough for every card in a long list (the plan's performance rule).
 * With "Reduce transparency" on it becomes a plain solid card.
 */
export function GlassSurface({
  children,
  variant = "card",
  rounded,
  padding,
  flat,
  elevated,
  style,
  contentStyle,
}: GlassSurfaceProps) {
  const { colors, glass, shadow, radius, spacing, reduceTransparency } = useTheme();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const r = rounded ?? radius.lg;
  const pad = padding ?? spacing.lg;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.w - width) > 0.5 || Math.abs(size.h - height) > 0.5) setSize({ w: width, h: height });
  };

  if (reduceTransparency) {
    return (
      <View style={[{ borderRadius: r }, flat ? null : { boxShadow: shadow.card }, style]}>
        <View
          style={[
            { borderRadius: r, overflow: "hidden", borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: pad },
            contentStyle,
          ]}
        >
          {children}
        </View>
      </View>
    );
  }

  // Dark mode: the Figma post card (Mobile/designs/Post_Card.svg): solid
  // #292536, 1px #514563 stroke, radius 18, no shadow. The fill/border/shadow
  // values live in the `smoke` tokens. An opaque card also serves as the
  // "solid" variant (the card lifted into focus), since nothing shows through.
  const smoke = glass.recipe === "smoke" ? glass.smoke : undefined;
  if (smoke && (variant === "card" || (variant === "solid" && typeof smoke.fill === "string"))) {
    const sr = rounded ?? smoke.radius;
    const shadowCss = flat ? undefined : elevated ? shadow.elevated : smoke.shadow;
    // A one-colour stroke is drawn as the view's own border: an SVG overlay
    // can lose its bottom line when the card's height isn't a whole pixel.
    const firstStop = smoke.border.stops[0]?.[1] ?? "#000000";
    const solidBorder = smoke.border.stops.every(([, c]) => c === firstStop) ? withAlpha(firstStop, smoke.border.opacity) : null;
    return (
      <View style={[{ borderRadius: sr }, shadowCss ? { boxShadow: shadowCss } : null, style]}>
        <View
          onLayout={onLayout}
          style={[
            { borderRadius: sr, overflow: "hidden", padding: pad },
            typeof smoke.fill === "string" ? { backgroundColor: smoke.fill } : null,
            solidBorder ? { borderWidth: 1, borderColor: solidBorder } : null,
            contentStyle,
          ]}
        >
          {typeof smoke.fill === "string" ? null : (
            <LinearGradient
              pointerEvents="none"
              colors={smoke.fill}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.965 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          {children}
        </View>
        {size && !solidBorder ? (
          <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
            <Defs>
              <SvgGradient
                id="smokeEdge"
                x1={smoke.border.start.x}
                y1={smoke.border.start.y}
                x2={smoke.border.end.x}
                y2={smoke.border.end.y}
              >
                {smoke.border.stops.map(([offset, color]) => (
                  <Stop key={offset} offset={offset} stopColor={color} />
                ))}
              </SvgGradient>
            </Defs>
            {/* Inside stroke: a 1px line centred 0.5px in from the edge. */}
            <Rect
              x={0.5}
              y={0.5}
              width={size.w - 1}
              height={size.h - 1}
              rx={sr - 0.5}
              ry={sr - 0.5}
              fill="none"
              stroke="url(#smokeEdge)"
              strokeOpacity={smoke.border.opacity}
              strokeWidth={1}
            />
          </Svg>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[{ borderRadius: r }, flat ? null : { boxShadow: elevated ? shadow.elevated : shadow.card }, style]}>
      <View
        onLayout={onLayout}
        style={[
          { borderRadius: r, overflow: "hidden", backgroundColor: variant === "solid" ? colors.surface : glass[variant], padding: pad },
          contentStyle,
        ]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={glass.sheen}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.75, y: 0.6 }}
          style={StyleSheet.absoluteFill}
        />
        {children}
      </View>
      {size ? (
        <Svg pointerEvents="none" width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
          <Defs>
            <SvgGradient id="edge" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={glass.edgeGradient[0]} />
              <Stop offset="0.35" stopColor={glass.edgeGradient[1]} />
              <Stop offset="0.8" stopColor={glass.edgeGradient[1]} stopOpacity={0.35} />
              <Stop offset="1" stopColor={glass.edgeGradient[0]} stopOpacity={0.35} />
            </SvgGradient>
          </Defs>
          <Rect x={0.5} y={0.5} width={size.w - 1} height={size.h - 1} rx={r - 0.5} ry={r - 0.5} fill="none" stroke="url(#edge)" strokeWidth={1} />
        </Svg>
      ) : null}
    </View>
  );
}
