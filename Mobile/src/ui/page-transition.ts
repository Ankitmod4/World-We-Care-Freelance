/**
 * How pages slide in and out. On Android a page normally takes the one beneath it
 * off the screen, so going back shows a black frame while that page is put back.
 * "transparentModal" keeps it in place; our pages paint their own full background.
 */
import { Platform } from "react-native";

const android = Platform.OS === "android";

/** Pages that open from the side. */
export const pageTransition = android ? ({ presentation: "transparentModal", animation: "ios_from_right" } as const) : {};

/** Forms that rise from the bottom. */
export const sheetTransition = android ? ({ presentation: "transparentModal", animation: "slide_from_bottom" } as const) : ({ presentation: "modal" } as const);

/** The menu comes in from the left, with the same smooth glide as pages (no black frame). */
export const menuTransition = android ? ({ presentation: "transparentModal", animation: "ios_from_left" } as const) : ({ animation: "slide_from_left" } as const);
