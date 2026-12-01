import { useWindowDimensions } from "react-native";

/**
 * Widest a reading column gets. Phones (≈320–430dp) never reach it, so they
 * keep the designed edge margins; tablets centre a column this wide instead
 * of stretching cards edge to edge.
 */
export const CONTENT_MAX_WIDTH = 600;

/**
 * Side margin for a centred column: the designed margin (`min`) on phones,
 * growing on wider screens so the column never exceeds `max`.
 */
export function useGutter(min: number, max: number = CONTENT_MAX_WIDTH) {
  const { width } = useWindowDimensions();
  return Math.max(min, Math.round((width - max) / 2));
}
