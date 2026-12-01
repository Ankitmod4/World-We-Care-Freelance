import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { SCENE_BLOB_STOPS, sceneFor, useTheme, washFor, type WashName, type WashScene } from "@/theme";

/**
 * The soft colour field every screen sits on — what gives the glass
 * something to be glass over.
 *
 * Fixed behind the content (absolute fill, no pointer events). Lists on top
 * of it must have a transparent background.
 *
 * `wash` picks the area's mood: brand (Feed, Messages), warm (Gratitude,
 * Heroes), tint (Alerts, Journal, Progress), neutral (crisis/support).
 *
 * Where a Figma scene exists for the area (today: dark "brand", from the
 * "Calm feed · Dark" frame) it is drawn layer-for-layer from the design;
 * otherwise the token washes are used.
 */
export const AmbientBackground = memo(function AmbientBackground({ wash = "brand" }: { wash?: WashName }) {
  const { colors, scheme, reduceTransparency } = useTheme();
  const scene = sceneFor(scheme, wash);

  if (scene) {
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scene.base }]}>
        {reduceTransparency ? null : <SceneLayers scene={scene} />}
      </View>
    );
  }

  const blobs = washFor(scheme, wash);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.ground }]}>
      {reduceTransparency ? null : (
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            {blobs.map((b, i) => (
              <RadialGradient
                key={i}
                id={`wash${i}`}
                cx={b.cx * 100}
                cy={b.cy * 100}
                r={b.r * 100}
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0" stopColor={colors[b.color]} stopOpacity={b.opacity} />
                <Stop offset="0.55" stopColor={colors[b.color]} stopOpacity={b.opacity * 0.4} />
                <Stop offset="1" stopColor={colors[b.color]} stopOpacity={0} />
              </RadialGradient>
            ))}
          </Defs>
          {blobs.map((_, i) => (
            <Rect key={i} x="0" y="0" width="100" height="100" fill={`url(#wash${i})`} />
          ))}
        </Svg>
      )}
    </View>
  );
});

/**
 * The Figma frame, in its own coordinate space (viewBox = frame size),
 * scaled to cover the screen without distorting it ("slice"): on the
 * 360×800 phone it maps 1:1; on other phones and tablets it scales up
 * uniformly and the overflow is trimmed equally from both sides, so
 * blobs stay round and nothing is stretched. Paint order matches the layer order in Figma:
 * frame gradient → blobs (top to bottom of the layer list) → veil.
 */
function SceneLayers({ scene }: { scene: WashScene }) {
  const { frame, baseGradient: g, blobs, veil } = scene;
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${frame.w} ${frame.h}`} preserveAspectRatio="xMidYMid slice">
      <Defs>
        {g ? (
          <LinearGradient id="sceneBase" x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} gradientUnits="userSpaceOnUse">
            {figmaStops(g.stops).map((st) => (
              <Stop key={st.offset} offset={st.offset} stopColor={st.color} stopOpacity={st.opacity} />
            ))}
          </LinearGradient>
        ) : null}
        {blobs.map((b, i) => (
          <RadialGradient key={i} id={`sceneBlob${i}`} cx={b.cx} cy={b.cy} rx={b.rx} ry={b.ry} fx={b.cx} fy={b.cy} gradientUnits="userSpaceOnUse">
            {SCENE_BLOB_STOPS.map(([offset, k]) => (
              <Stop key={offset} offset={offset} stopColor={b.color} stopOpacity={b.opacity * k} />
            ))}
          </RadialGradient>
        ))}
      </Defs>
      {g ? <Rect x={0} y={0} width={frame.w} height={frame.h} fill="url(#sceneBase)" fillOpacity={g.opacity} /> : null}
      {blobs.map((b, i) => (
        <Ellipse key={i} cx={b.cx} cy={b.cy} rx={b.rx} ry={b.ry} fill={`url(#sceneBlob${i})`} />
      ))}
      {veil ? <Rect x={0} y={0} width={frame.w} height={frame.h} fill={veil.color} fillOpacity={veil.opacity} /> : null}
    </Svg>
  );
}

type GradientStop = NonNullable<WashScene["baseGradient"]>["stops"][number];

/**
 * Figma blends between two stops of different opacity in straight
 * (un-premultiplied) colour; Android's SVG renderer blends premultiplied,
 * which drifts the middle of such a span toward the more opaque stop's hue
 * (measured: up to 8/255 bluer on the "Calm feed · Dark" purple). Adding
 * in-between stops computed Figma's way leaves each renderer only tiny spans
 * to interpolate, so both agree to within a level.
 */
function figmaStops(stops: GradientStop[], steps = 12): GradientStop[] {
  const out: GradientStop[] = [];
  stops.forEach((a, i) => {
    out.push(a);
    const b = stops[i + 1];
    if (!b || (a.opacity === b.opacity && a.color === b.color)) return;
    const ca = rgb(a.color);
    const cb = rgb(b.color);
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const mix = ca.map((v, j) => Math.round(v + ((cb[j] ?? v) - v) * t));
      out.push({
        offset: a.offset + (b.offset - a.offset) * t,
        color: `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`,
        opacity: a.opacity + (b.opacity - a.opacity) * t,
      });
    }
  });
  return out;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
