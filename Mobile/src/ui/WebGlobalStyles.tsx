import { useEffect } from "react";
import { Platform } from "react-native";
import { useTheme } from "@/theme";

const STYLE_ID = "wwc-web-globals";

/**
 * Web only. Browser defaults that fight the design system:
 *  - Chrome/Safari autofill paints inputs light blue/white with dark text.
 *  - Inputs get the browser focus outline (our TextField draws its own focus border).
 * Renders nothing; keeps a <style> tag in <head> in sync with the theme.
 */
export function WebGlobalStyles() {
  const { colors } = useTheme();

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    let tag = document.getElementById(STYLE_ID);
    if (!tag) {
      tag = document.createElement("style");
      tag.id = STYLE_ID;
      document.head.appendChild(tag);
    }
    tag.textContent = `
      input, textarea { outline: none !important; background-color: transparent; }
      input:-webkit-autofill,
      input:-webkit-autofill:hover,
      input:-webkit-autofill:focus,
      textarea:-webkit-autofill {
        -webkit-box-shadow: 0 0 0 1000px ${colors.surfaceMuted} inset !important;
        box-shadow: 0 0 0 1000px ${colors.surfaceMuted} inset !important;
        -webkit-text-fill-color: ${colors.text} !important;
        caret-color: ${colors.text};
        transition: background-color 9999s ease-out 0s;
      }
      input::placeholder, textarea::placeholder { color: ${colors.textSubtle}; opacity: 1; }
      html, body { background-color: ${colors.ground}; }
    `;
  }, [colors]);

  return null;
}
