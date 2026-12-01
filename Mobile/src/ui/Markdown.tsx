/**
 * Article markdown, matching the website's grammar (src/lib/rich-text.tsx):
 * # headings (1–4), paragraphs, > quotes, - / 1. lists with [ ] tasks,
 * ``` code, --- rules, | tables |, @[embed](url), and inline **bold**,
 * *italic*, ~~strike~~, ==highlight==, `code`, [links](url), ![images](url).
 * Only http(s) and site-relative URLs are honoured; anything else stays text.
 */
import { Fragment, memo, type ReactNode } from "react";
import { Platform, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { mediaUrl } from "@/lib/utils/media";
import { safeUrl, toEmbed } from "@/lib/utils/embeds";
import { openWebPath } from "@/lib/utils/web-path";
import { getT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

type Inline = { kind: "text"; node: ReactNode } | { kind: "image"; src: string; alt: string };

const RULES: { re: RegExp; kind: "hl" | "code" | "img" | "link" | "bold" | "strike" | "em" }[] = [
  { re: /==([^=\n]+)==/, kind: "hl" },
  { re: /`([^`\n]+)`/, kind: "code" },
  { re: /!\[([^\]]*)\]\(([^)\s]+)\)/, kind: "img" },
  { re: /\[([^\]]+)\]\(([^)\s]+)\)/, kind: "link" },
  { re: /\*\*([^*]+)\*\*|__([^_]+)__/, kind: "bold" },
  { re: /~~([^~]+)~~/, kind: "strike" },
  { re: /\*([^*\n]+)\*|_([^_\n]+)_/, kind: "em" },
];

function openLink(href: string) {
  if (/^https?:\/\//i.test(href)) void WebBrowser.openBrowserAsync(href);
  else openWebPath(href);
}

interface Palette {
  text: string;
  muted: string;
  link: string;
  codeBg: string;
  hlBg: string;
}

function parseInline(text: string, key: string, p: Palette, out: Inline[] = []): Inline[] {
  let rest = text;
  let i = 0;
  let guard = 0;
  while (rest.length && guard++ < 5000) {
    let best: { start: number; kind: (typeof RULES)[number]["kind"]; m: RegExpExecArray } | null = null;
    for (const r of RULES) {
      const m = r.re.exec(rest);
      if (m && (best === null || m.index < best.start)) best = { start: m.index, kind: r.kind, m };
    }
    if (!best) {
      out.push({ kind: "text", node: rest });
      break;
    }
    if (best.start > 0) out.push({ kind: "text", node: rest.slice(0, best.start) });
    const k = `${key}-${i++}`;
    const { m } = best;
    const inner = (t: string) => flattenText(parseInline(t, k, p));
    switch (best.kind) {
      case "hl":
        out.push({ kind: "text", node: <AppText key={k} style={{ backgroundColor: p.hlBg }}>{inner(m[1] ?? "")}</AppText> });
        break;
      case "code":
        out.push({ kind: "text", node: <AppText key={k} style={{ fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", backgroundColor: p.codeBg, fontSize: 14 }}>{m[1]}</AppText> });
        break;
      case "img": {
        const src = safeUrl(m[2] ?? "");
        out.push(src ? { kind: "image", src, alt: m[1] ?? "" } : { kind: "text", node: m[0] });
        break;
      }
      case "link": {
        const href = safeUrl(m[2] ?? "");
        out.push({
          kind: "text",
          node: href ? (
            <AppText key={k} accessibilityRole="link" onPress={() => openLink(href)} style={{ color: p.link, fontWeight: "600", textDecorationLine: "underline" }}>
              {inner(m[1] ?? "")}
            </AppText>
          ) : (
            m[0]
          ),
        });
        break;
      }
      case "bold":
        out.push({ kind: "text", node: <AppText key={k} style={{ fontWeight: "700" }}>{inner(m[1] ?? m[2] ?? "")}</AppText> });
        break;
      case "strike":
        out.push({ kind: "text", node: <AppText key={k} style={{ textDecorationLine: "line-through", opacity: 0.8 }}>{inner(m[1] ?? "")}</AppText> });
        break;
      case "em":
        out.push({ kind: "text", node: <AppText key={k} style={{ fontStyle: "italic" }}>{inner(m[1] ?? m[2] ?? "")}</AppText> });
        break;
    }
    rest = rest.slice(best.start + m[0].length);
  }
  return out;
}

/** Images inside nested emphasis can't be blocks; show their alt text. */
function flattenText(parts: Inline[]): ReactNode[] {
  return parts.map((x, i) => (x.kind === "text" ? <Fragment key={i}>{x.node}</Fragment> : <Fragment key={i}>{x.alt}</Fragment>));
}

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}
const isSep = (line: string) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(line.trim());

const BLOCK_START = [/^```/, /^(#{1,4})\s+/, /^>\s?/, /^[-*+]\s+/, /^\d+\.\s+/, /^(-{3,}|\*{3,}|_{3,})$/, /^@\[embed\]\(/];

export interface MarkdownProps {
  text: string;
  /** Link / accent colour (the area colour). */
  color?: string;
}

export const Markdown = memo(function Markdown({ text, color }: MarkdownProps) {
  const { colors, spacing, radius } = useTheme();
  const p: Palette = { text: colors.text, muted: colors.textMuted, link: color ?? colors.brand, codeBg: colors.surfaceMuted, hlBg: alpha(color ?? colors.brand, "2E") };

  const para = (t: string, key: string, variant: "body" | "heading" | "section" | "page" | "label" = "body", extra?: object) => {
    const parts = parseInline(t, key, p);
    const blocks: ReactNode[] = [];
    let run: ReactNode[] = [];
    const flush = () => {
      if (run.length) blocks.push(<AppText key={`${key}-t${blocks.length}`} variant={variant} style={extra}>{run}</AppText>);
      run = [];
    };
    parts.forEach((x, i) => {
      if (x.kind === "text") run.push(<Fragment key={i}>{x.node}</Fragment>);
      else {
        flush();
        blocks.push(<Image key={`${key}-i${i}`} source={mediaUrl(x.src)} accessibilityLabel={x.alt || undefined} style={{ width: "100%", aspectRatio: 16 / 10, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }} contentFit="cover" />);
      }
    });
    flush();
    return blocks.length === 1 ? blocks[0] : <View key={key} style={{ gap: spacing.sm }}>{blocks}</View>;
  };

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const t = line.trim();
    const key = `b${i}`;
    if (!t) {
      i++;
      continue;
    }
    if (/^```/.test(t)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test((lines[i] ?? "").trim())) code.push(lines[i++] ?? "");
      i++;
      out.push(
        <ScrollView key={key} horizontal style={{ borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} contentContainerStyle={{ padding: spacing.md }}>
          <AppText selectable style={{ fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 13, lineHeight: 19 }}>{code.join("\n")}</AppText>
        </ScrollView>,
      );
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      out.push(<View key={key} style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing.sm }} />);
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(t);
    if (h) {
      const level = h[1]?.length ?? 2;
      out.push(<View key={key} accessibilityRole="header" style={{ marginTop: spacing.sm }}>{para(h[2] ?? "", key, level === 1 ? "page" : level === 2 ? "heading" : level === 3 ? "section" : "label")}</View>);
      i++;
      continue;
    }
    if (/^>\s?/.test(t)) {
      const q: string[] = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? "").trim())) q.push((lines[i++] ?? "").trim().replace(/^>\s?/, ""));
      out.push(
        <View key={key} style={{ borderLeftWidth: 4, borderLeftColor: p.link, paddingLeft: spacing.md, paddingVertical: spacing.xs, backgroundColor: alpha(p.link, "0F"), borderRadius: radius.sm }}>
          {para(q.join(" "), key, "body", { fontStyle: "italic", color: colors.textMuted })}
        </View>,
      );
      continue;
    }
    const embed = /^@\[embed\]\(([^)\s]+)\)$/.exec(t);
    if (embed) {
      const url = embed[1] ?? "";
      const info = toEmbed(url);
      const target = info?.src ?? safeUrl(url);
      out.push(
        <AppText key={key} accessibilityRole="link" onPress={() => target && openLink(target)} style={{ color: p.link, fontWeight: "600" }}>
          <Icon name="play-circle-outline" size={16} color={p.link} /> {info ? getT()("mobile.ui.playEmbed", "Play {title}", { title: info.title }) : url}
        </AppText>,
      );
      i++;
      continue;
    }
    if (t.includes("|") && isSep(lines[i + 1] ?? "")) {
      const head = splitRow(t);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|") && (lines[i] ?? "").trim()) rows.push(splitRow(lines[i++] ?? ""));
      out.push(
        <ScrollView key={key} horizontal>
          <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden" }}>
            {[head, ...rows].map((r, ri) => (
              <View key={ri} style={{ flexDirection: "row", backgroundColor: ri === 0 ? colors.surfaceMuted : "transparent", borderTopWidth: ri ? 1 : 0, borderTopColor: colors.border }}>
                {r.map((c, ci) => (
                  <View key={ci} style={{ width: 140, padding: spacing.sm }}>
                    {para(c, `${key}-${ri}-${ci}`, ri === 0 ? "label" : "body")}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>,
      );
      continue;
    }
    if (/^[-*+]\s+/.test(t) || /^\d+\.\s+/.test(t)) {
      const ordered = /^\d+\.\s+/.test(t);
      const re = ordered ? /^\d+\.\s+/ : /^[-*+]\s+/;
      const items: string[] = [];
      while (i < lines.length && re.test((lines[i] ?? "").trim())) items.push((lines[i++] ?? "").trim().replace(re, ""));
      out.push(
        <View key={key} style={{ gap: spacing.xs }}>
          {items.map((it, n) => {
            const task = /^\[( |x|X)\]\s+/.exec(it);
            const done = !!task && /x/i.test(task[1] ?? "");
            const body = task ? it.slice(task[0].length) : it;
            return (
              <View key={n} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                {task ? (
                  <Icon name={done ? "check-box" : "check-box-outline-blank"} size={20} color={done ? p.link : colors.textMuted} />
                ) : (
                  <AppText style={{ color: p.link, fontWeight: "700", minWidth: 18 }}>{ordered ? `${n + 1}.` : "•"}</AppText>
                )}
                <View style={{ flex: 1 }}>{para(body, `${key}-${n}`, "body", done ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined)}</View>
              </View>
            );
          })}
        </View>,
      );
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && (lines[i] ?? "").trim() && !BLOCK_START.some((r) => r.test((lines[i] ?? "").trim())) && !((lines[i] ?? "").includes("|") && isSep(lines[i + 1] ?? ""))) buf.push((lines[i++] ?? "").trim());
    if (!buf.length) {
      buf.push(t);
      i++;
    }
    out.push(<Fragment key={key}>{para(buf.join(" "), key)}</Fragment>);
  }

  return <View style={{ gap: spacing.md }}>{out}</View>;
});

/** Reading time the way the website estimates it (≈200 words a minute). */
export function readMinutes(body: string): number {
  const words = body.replace(/[#>*_~`-]/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

const COMPACT_RULES: { re: RegExp; style: object }[] = [
  { re: /\*\*([^*]+)\*\*|__([^_]+)__/, style: { fontWeight: "700" } },
  { re: /~~([^~]+)~~/, style: { textDecorationLine: "line-through", opacity: 0.8 } },
  { re: /\*([^*\n]+)\*|_([^_\n]+)_/, style: { fontStyle: "italic" } },
];

function compactInline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let i = 0;
  let guard = 0;
  while (rest.length && guard++ < 5000) {
    let best: { start: number; m: RegExpExecArray; style: object } | null = null;
    for (const r of COMPACT_RULES) {
      const m = r.re.exec(rest);
      if (m && (best === null || m.index < best.start)) best = { start: m.index, m, style: r.style };
    }
    if (!best) {
      out.push(rest);
      break;
    }
    if (best.start > 0) out.push(rest.slice(0, best.start));
    const k = `${key}-${i++}`;
    out.push(
      <AppText key={k} style={best.style}>
        {compactInline(best.m[1] ?? best.m[2] ?? "", k)}
      </AppText>,
    );
    rest = rest.slice(best.start + best.m[0].length);
  }
  return out;
}

export interface RichTextProps {
  text: string;
  numberOfLines?: number;
  selectable?: boolean;
}

/** Posts, comments and gratitude: **bold**, *italic*, ~~strike~~ and line breaks only (website RichText). */
export const RichText = memo(function RichText({ text, numberOfLines, selectable }: RichTextProps) {
  return (
    <AppText numberOfLines={numberOfLines} selectable={selectable}>
      {text.split("\n").map((line, n, all) => (
        <Fragment key={n}>
          {compactInline(line, `l${n}`)}
          {n < all.length - 1 ? "\n" : null}
        </Fragment>
      ))}
    </AppText>
  );
});
