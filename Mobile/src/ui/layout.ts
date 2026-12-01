import { useWindowDimensions } from "react-native";
import { CONTENT_MAX_WIDTH } from "./Page";

/**
 * Side margin for a centred column: the designed margin (`min`) on phones,
 * growing on wider screens so the column never exceeds `max` (by default the
 * app-wide CONTENT_MAX_WIDTH from Page, so glass screens line up with the rest).
 */
export function useGutter(min: number, max: number = CONTENT_MAX_WIDTH) {
  const { width } = useWindowDimensions();
  return Math.max(min, Math.round((width - max) / 2));
}
