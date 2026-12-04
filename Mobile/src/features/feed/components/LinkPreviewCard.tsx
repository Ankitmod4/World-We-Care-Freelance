/**
 * Open Graph card for the first link in a post (feed.md → Utilities → Link preview).
 * Results are cached on the device for an hour; nothing shows when the server has no preview.
 */
import { memo } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { useT } from "@/lib/i18n";
import { alpha, useTheme, useTintedFill } from "@/theme";
import { AppText, Icon } from "@/ui";
import { utilsApi } from "../api/feed-api";

const HOUR = 60 * 60 * 1000;

/** The preview image may be relative to the page it came from. */
function absoluteImage(image: string | undefined, pageUrl: string): string | undefined {
  if (!image) return undefined;
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith("//")) return `https:${image}`;
  const origin = pageUrl.match(/^https?:\/\/[^/]+/i)?.[0];
  if (!origin) return undefined;
  return image.startsWith("/") ? `${origin}${image}` : `${origin}/${image}`;
}

export const LinkPreviewCard = memo(function LinkPreviewCard({ url, color }: { url: string; color: string }) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const q = useQuery({
    queryKey: ["linkPreview", url],
    queryFn: async () => (await utilsApi.linkPreview(url)).preview,
    staleTime: HOUR,
    gcTime: HOUR,
    retry: false,
  });
  const p = q.data;
  if (!p || (!p.title && !p.description)) return null;
  const image = absoluteImage(p.image, p.url);
  const site = p.siteName ?? url.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0];

  return (
    <Pressable
      onPress={() => void WebBrowser.openBrowserAsync(p.url || url)}
      accessibilityRole="link"
      accessibilityLabel={t("mobile.feed.openLink", "Open link: {title}", { title: p.title ?? site ?? "" })}
      style={({ pressed }) => ({
        flexDirection: "row",
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: pressed ? alpha(color, "AA") : alpha(color, "40"),
        backgroundColor: tinted(color, "0D"),
        overflow: "hidden",
        minHeight: 72,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      {image ? (
        <Image source={image} style={{ width: 88, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={{ width: 64, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "1F") }}>
          <Icon name="link" size={26} color={color} />
        </View>
      )}
      <View style={{ flex: 1, padding: spacing.md, gap: spacing.xxs }}>
        <AppText variant="micro" style={{ color, textTransform: "uppercase" }}>
          {site}
        </AppText>
        {p.title ? (
          <AppText variant="label">
            {p.title}
          </AppText>
        ) : null}
        {p.description ? (
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {p.description}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
});
