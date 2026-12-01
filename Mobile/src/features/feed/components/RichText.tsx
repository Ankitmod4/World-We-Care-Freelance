import type { ReactNode } from "react";
import type { TextStyle } from "react-native";
import { AppText, type AppTextProps } from "@/ui";

/**
 * Post body markup: **bold** / __bold__, ~~strike~~, *italic* / _italic_.
 * The same rules, in the same precedence, as the web
 * (worldwecare.com/src/lib/rich-text.tsx BASE_INLINE_RULES), so a post reads
 * identically on both. Links render as plain text (docs: feed.md).
 */
const RULES: { re: RegExp; style: TextStyle }[] = [
  { re: /\*\*([^*]+)\*\*|__([^_]+)__/, style: { fontWeight: "700" } },
  { re: /~~([^~]+)~~/, style: { textDecorationLine: "line-through", opacity: 0.8 } },
  { re: /\*([^*\n]+)\*|_([^_\n]+)_/, style: { fontStyle: "italic" } },
];

function parse(text: string, key: string): ReactNode[] {
  // Earliest match wins; ties go to the rule listed first.
  let best: { m: RegExpMatchArray; rule: (typeof RULES)[number] } | null = null;
  for (const rule of RULES) {
    const m = text.match(rule.re);
    if (m && m.index !== undefined && (!best || m.index < best.m.index!)) best = { m, rule };
  }
  if (!best) return text ? [text] : [];
  const { m, rule } = best;
  const start = m.index!;
  const inner = m[1] ?? m[2] ?? "";
  return [
    ...(start > 0 ? [text.slice(0, start)] : []),
    <AppText key={`${key}-${start}`} style={rule.style}>
      {parse(inner, `${key}-${start}i`)}
    </AppText>,
    ...parse(text.slice(start + m[0].length), `${key}-${start}r`),
  ];
}

export function RichText({ text, ...rest }: { text: string } & AppTextProps) {
  return <AppText {...rest}>{parse(text, "rt")}</AppText>;
}
