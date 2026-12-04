/**
 * The website's navigation icons (worldwecare.com/src/components/site/nav-icons.tsx):
 * 24×24 line drawings with a 1.7 stroke, so the app menu matches the web menu.
 * Decorative; give the wrapping pressable the accessibility label.
 */
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "@/theme";

const PATHS = {
  menu: <Path d="M3.6 7.2h16.8M3.6 12h16.8M3.6 16.8h16.8" />,
  home: <Path d="M3.5 10.5L12 4l8.5 6.5V19a1 1 0 01-1 1h-4.5v-5.5h-6V20H4.5a1 1 0 01-1-1v-8.5z" />,
  chat: <Path d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7a2.5 2.5 0 01-2.5 2.5H9l-5 4v-4H6.5A2.5 2.5 0 014 13.5v-7z" />,
  pin: (
    <>
      <Path d="M12 20.5s6.5-5.6 6.5-10.7A6.5 6.5 0 105.5 9.8C5.5 14.9 12 20.5 12 20.5z" />
      <Circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <Path d="M3.5 9.5h17M8.5 3.5v3M15.5 3.5v3" />
    </>
  ),
  megaphone: (
    <>
      <Path d="M5 9.5v4A1.5 1.5 0 006.5 15H8.5l7.5 4V6L8.5 9.5H6.5A1.5 1.5 0 005 11z" />
      <Path d="M8.5 15v4" />
    </>
  ),
  petition: (
    <>
      <Path d="M6 3.5h8.5L18 7v13.5H6V3.5z" />
      <Path d="M14 3.5V7h4" />
      <Path d="M9 16.5c1.2-1.6 2-2.4 2.6-2.4.9 0 .5 2.2 1.4 2.2.6 0 1-.7 2-1.8" />
    </>
  ),
  article: (
    <>
      <Path d="M6 3.5h8.5L19 8v12.5a1 1 0 01-1 1H6a1 1 0 01-1-1v-16a1 1 0 011-1z" />
      <Path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h4.5" />
    </>
  ),
  clip: (
    <>
      <Rect x="3" y="6" width="13" height="12" rx="2.5" />
      <Path d="M16 11l5-2.75v7.5L16 13" />
    </>
  ),
  live: (
    <>
      <Circle cx="12" cy="12" r="2.5" />
      <Path d="M8.2 8.2a5.4 5.4 0 000 7.6M15.8 8.2a5.4 5.4 0 010 7.6" />
      <Path d="M5.4 5.4a9.3 9.3 0 000 13.2M18.6 5.4a9.3 9.3 0 010 13.2" />
    </>
  ),
  star: <Path d="M12 3.6l2.55 5.17 5.7.83-4.12 4.02.97 5.68L12 16.6l-5.1 2.68.97-5.68-4.12-4.02 5.7-.83L12 3.6z" />,
  heart: <Path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0112 6.2a4.5 4.5 0 017.5 3.8c0 5.4-7.5 10-7.5 10z" />,
  journal: (
    <>
      <Path d="M6.5 3.5h11a1 1 0 011 1v15a1 1 0 01-1 1h-11a2 2 0 01-2-2v-13a2 2 0 012-2z" />
      <Path d="M4.5 17.5h13" />
    </>
  ),
  spark: (
    <>
      <Path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8-4.8-1.7 4.8-1.7L12 3.5z" />
      <Path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" />
    </>
  ),
  bookmark: <Path d="M6 4h12v16.5l-6-4.5-6 4.5V4z" />,
} satisfies Record<string, ReactNode>;

export type NavIconName = keyof typeof PATHS;

export interface NavIconProps {
  name: NavIconName;
  size?: number;
  /** Defaults to the muted text colour from the theme. */
  color?: string;
}

export function NavIcon({ name, size = 24, color }: NavIconProps) {
  const { colors } = useTheme();
  return (
    <Decorative>
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color ?? colors.textMuted}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {PATHS[name]}
      </Svg>
    </Decorative>
  );
}

/** Hides the drawing from screen readers (on a View: react-native-svg passes these props to the DOM on web). */
function Decorative({ children }: { children: ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {children}
    </View>
  );
}

/** The World We Care mark (site-header-app.tsx `Logo`). */
export function LogoMark({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Decorative>
      <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <Circle cx="16" cy="16" r="14" fill={colors.brand} />
        <Path d="M10 20c1.2-2.8 3.4-4.5 6-4.5s4.8 1.7 6 4.5M13 12.5a3 3 0 116 0" stroke={colors.onHero} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </Decorative>
  );
}
