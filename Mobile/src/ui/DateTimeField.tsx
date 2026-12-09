import { useMemo, useState } from "react";
import { I18nManager, Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { alpha, hitSlopFor, tint, useReducedMotion, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { IconButton } from "./Bits";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { SegmentedControl } from "./SegmentedControl";
import { useFieldLook } from "./TextField";
import { dayKey, daysInMonth, fromWall, isValidTimeZone, toWall, wallKey, type WallTime } from "./date-wall";

export type DateTimeMode = "date" | "time" | "datetime";

export interface DateTimeFieldProps {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  mode?: DateTimeMode;
  minimumDate?: Date | null;
  maximumDate?: Date | null;
  hint?: string;
  error?: string;
  /** Show a ✕ in the field and a "Clear" button in the sheet. */
  clearable?: boolean;
  /** Show and edit the wall clock in this IANA zone (device local when missing or invalid). */
  timeZone?: string | null;
  /** Minute step for the time stepper (default 5). */
  minuteStep?: number;
  /** Force a 12h / 24h clock; defaults to the app language's convention. */
  hour12?: boolean;
  placeholder?: string;
  /** Fill for the selected day and the AM/PM switch (white text on it). Defaults to the brand colour. */
  color?: string;
  disabled?: boolean;
}

/* ── Locale helpers (Intl in the app language, safe on engines with partial Intl) ── */

function safeLocale(locale: string): string | undefined {
  try {
    new Intl.DateTimeFormat(locale);
    return locale;
  } catch {
    return undefined;
  }
}

function fmt(locale: string | undefined, d: Date, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(locale, opts).format(d);
  } catch {
    return new Intl.DateTimeFormat(undefined, opts).format(d);
  }
}

/** 0 = Sunday … 6 = Saturday. */
const SUNDAY_REGIONS = new Set(["US", "CA", "MX", "BR", "JP", "IN", "IL", "PH", "KR", "TW", "HK", "ZA", "SA", "PE", "CO", "VE", "GT", "PR"]);
function firstDayOfWeek(locale: string | undefined): number {
  try {
    const L = new (Intl as unknown as { Locale: new (tag: string) => { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } } }).Locale(locale ?? "en-US");
    const info = L.getWeekInfo?.() ?? L.weekInfo;
    if (info?.firstDay) return info.firstDay % 7;
  } catch {
    // no Intl.Locale / weekInfo on this engine
  }
  const [lang, region] = (locale ?? "en-US").split(/[-_]/);
  if (region) return SUNDAY_REGIONS.has(region.toUpperCase()) ? 0 : 1;
  return lang === "en" || lang === "ja" || lang === "he" || lang === "pt" ? 0 : 1;
}

function localeUses12h(locale: string | undefined): boolean {
  try {
    const hc = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hourCycle;
    if (hc) return hc === "h11" || hc === "h12";
    return !/13/.test(fmt(locale, new Date(Date.UTC(2020, 0, 1, 13)), { hour: "numeric", timeZone: "UTC" }));
  } catch {
    return false;
  }
}

function dayPeriods(locale: string | undefined): [string, string] {
  const get = (h: number, fallback: string) => {
    try {
      return (
        new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true, timeZone: "UTC" })
          .formatToParts(new Date(Date.UTC(2020, 0, 1, h)))
          .find((p) => p.type === "dayPeriod")?.value ?? fallback
      );
    } catch {
      return fallback;
    }
  };
  return [get(9, "AM"), get(21, "PM")];
}

/** A wall time as a UTC Date, for formatting with timeZone "UTC" (no zone maths). */
const asUtc = (w: WallTime) => new Date(Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi));
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Date / time picker field (Design.md §10: readable dates, real timestamps
 * with a time zone). Looks like `TextField`; tapping it opens a bottom sheet
 * with a month calendar and, for "time"/"datetime", hour and minute
 * steppers. Pure React Native, so it works on iOS, Android and web.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  mode = "datetime",
  minimumDate,
  maximumDate,
  hint,
  error,
  clearable,
  timeZone,
  minuteStep = 5,
  hour12: hour12Prop,
  placeholder: placeholderProp,
  color,
  disabled,
}: DateTimeFieldProps) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 640;
  const locale = safeLocale(t.locale);
  const zone = isValidTimeZone(timeZone) ? timeZone.trim() : undefined;
  const hour12 = hour12Prop ?? localeUses12h(locale);
  const step = Math.min(30, Math.max(1, Math.round(minuteStep)));
  const fill = color ?? colors.brand;
  const onFill = color ? colors.onHero : colors.onBrand;
  const showDate = mode !== "time";
  const showTime = mode !== "date";

  const placeholder =
    placeholderProp ??
    (mode === "date" ? t("mobile.ui.dtPickDate", "Pick a date") : mode === "time" ? t("mobile.ui.dtPickTime", "Pick a time") : t("mobile.ui.dtPickDateTime", "Pick a date and time"));

  const dateText = (w: WallTime) => fmt(locale, asUtc(w), { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const timeText = (w: WallTime) => fmt(locale, asUtc(w), { hour: "numeric", minute: "2-digit", hour12, timeZone: "UTC" });
  const describe = (w: WallTime) => (mode === "date" ? dateText(w) : mode === "time" ? timeText(w) : `${dateText(w)} · ${timeText(w)}`);

  const valid = value && !Number.isNaN(value.getTime()) ? value : null;
  const display = valid ? describe(toWall(valid, zone)) : null;

  const minW = minimumDate && !Number.isNaN(minimumDate.getTime()) ? toWall(minimumDate, zone) : null;
  const maxW = maximumDate && !Number.isNaN(maximumDate.getTime()) ? toWall(maximumDate, zone) : null;

  /* ── Sheet state ── */
  const [open, setOpen] = useState(false);
  const field = useFieldLook(open, !!error);
  const [draft, setDraft] = useState<WallTime>(() => toWall(new Date(), zone));
  const [view, setView] = useState({ y: draft.y, mo: draft.mo });

  const startDraft = (): WallTime => {
    if (valid) return toWall(valid, zone);
    const now = toWall(new Date(), zone);
    let w: WallTime = mode === "date" ? { ...now, h: 0, mi: 0 } : { ...now, mi: Math.ceil(now.mi / step) * step };
    if (w.mi >= 60) w = toWall(new Date(fromWall({ ...w, mi: 0 }, zone).getTime() + 3_600_000), zone);
    if (minW && wallKey(w) < wallKey(minW)) w = { ...minW, mi: Math.min(59, Math.ceil(minW.mi / step) * step) };
    if (maxW && wallKey(w) > wallKey(maxW)) w = { ...maxW, h: mode === "date" ? 0 : maxW.h, mi: mode === "date" ? 0 : Math.floor(maxW.mi / step) * step };
    return w;
  };

  const openSheet = () => {
    const w = startDraft();
    setDraft(w);
    setView({ y: w.y, mo: w.mo });
    setOpen(true);
  };
  const close = () => setOpen(false);

  const commit = (w: WallTime) => {
    onChange(fromWall(w, zone));
    setOpen(false);
  };

  // Range check of the draft, at the precision the mode edits.
  const draftKey = mode === "date" ? dayKey(draft.y, draft.mo, draft.d) : wallKey(draft);
  const minKey = minW ? (mode === "date" ? dayKey(minW.y, minW.mo, minW.d) : wallKey(minW)) : null;
  const maxKey = maxW ? (mode === "date" ? dayKey(maxW.y, maxW.mo, maxW.d) : wallKey(maxW)) : null;
  const tooEarly = minKey !== null && draftKey < minKey;
  const tooLate = maxKey !== null && draftKey > maxKey;
  const rangeError = tooEarly
    ? t("mobile.ui.dtTooEarly", "Pick something from {min} on.", { min: describe(minW!) })
    : tooLate
      ? t("mobile.ui.dtTooLate", "Pick something up to {max}.", { max: describe(maxW!) })
      : null;

  /* ── Calendar ── */
  const firstDay = useMemo(() => firstDayOfWeek(locale), [locale]);
  const weekdays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const dow = (firstDay + i) % 7;
        const d = new Date(Date.UTC(2024, 0, 7 + dow)); // 7 Jan 2024 was a Sunday
        return { key: dow, short: fmt(locale, d, { weekday: "narrow", timeZone: "UTC" }), long: fmt(locale, d, { weekday: "long", timeZone: "UTC" }) };
      }),
    [firstDay, locale],
  );
  const todayW = toWall(new Date(), zone);
  const todayKey = dayKey(todayW.y, todayW.mo, todayW.d);
  const minDay = minW ? dayKey(minW.y, minW.mo, minW.d) : null;
  const maxDay = maxW ? dayKey(maxW.y, maxW.mo, maxW.d) : null;
  const lead = (new Date(Date.UTC(view.y, view.mo - 1, 1)).getUTCDay() - firstDay + 7) % 7;
  const count = daysInMonth(view.y, view.mo);
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const monthTitle = fmt(locale, new Date(Date.UTC(view.y, view.mo - 1, 1)), { month: "long", year: "numeric", timeZone: "UTC" });
  const canPrev = minDay === null || dayKey(view.y, view.mo, 1) > minDay;
  const canNext = maxDay === null || dayKey(view.y, view.mo, count) < maxDay;
  const shiftMonth = (delta: number) =>
    setView((v) => {
      const m = v.mo - 1 + delta;
      return { y: v.y + Math.floor(m / 12), mo: (((m % 12) + 12) % 12) + 1 };
    });

  /* ── Time ── */
  const [am, pm] = useMemo(() => dayPeriods(locale), [locale]);
  const hourLabel = hour12 ? String(draft.h % 12 === 0 ? 12 : draft.h % 12) : pad(draft.h);
  const bumpHour = (delta: number) => setDraft((d) => ({ ...d, h: (d.h + delta + 24) % 24 }));
  const bumpMinute = (delta: number) =>
    setDraft((d) => {
      const next = delta > 0 ? (Math.floor(d.mi / step) + 1) * step : (Math.ceil(d.mi / step) - 1) * step;
      return { ...d, mi: ((next % 60) + 60) % 60 };
    });

  const prevIcon = I18nManager.isRTL ? "chevron-right" : "chevron-left";
  const nextIcon = I18nManager.isRTL ? "chevron-left" : "chevron-right";

  return (
    <View style={{ gap: spacing.xs + spacing.xxs }}>
      <View
        style={{
          minHeight: 56,
          flexDirection: "row",
          alignItems: "center",
          ...field,
          opacity: disabled ? 0.55 : 1,
        }}
      >
        <Pressable
          disabled={disabled}
          onPress={openSheet}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${display ?? placeholder}`}
          accessibilityHint={error ?? hint}
          accessibilityState={{ disabled: !!disabled, expanded: open }}
          style={{ flex: 1, minHeight: 54, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
        >
          <Icon name={mode === "time" ? "schedule" : "event"} size={20} color={colors.textMuted} />
          {/* The label sits inside the box, above the value, like TextField. */}
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText variant="fieldLabel" tone="muted" numberOfLines={1} style={{ letterSpacing: 0.3 }}>
              {label}
            </AppText>
            <AppText style={{ fontSize: 16, lineHeight: 22, fontWeight: display ? "600" : "400" }} tone={display ? "default" : "subtle"}>
              {display ?? placeholder}
            </AppText>
          </View>
          {!(clearable && valid) ? <Icon name="expand-more" size={20} color={colors.textMuted} /> : null}
        </Pressable>
        {clearable && valid && !disabled ? (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.ui.dtClearA11y", "Clear {label}", { label })}
            hitSlop={hitSlopFor(36)}
            style={{ width: 36, height: 36, marginEnd: spacing.sm, alignItems: "center", justifyContent: "center", borderRadius: radius.pill }}
          >
            <Icon name="close" size={20} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}

      <Modal visible={open} transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={close}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: wide ? "center" : "flex-end", alignItems: "center" }}
          onPress={close}
          accessible={false}
        >
          <Pressable
            onPress={() => undefined}
            accessible={false}
            style={{
              width: "100%",
              maxWidth: 480,
              maxHeight: "92%",
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xxl,
              borderTopRightRadius: radius.xxl,
              borderBottomLeftRadius: wide ? radius.xxl : 0,
              borderBottomRightRadius: wide ? radius.xxl : 0,
            }}
          >
            <ScrollView
              contentContainerStyle={{ padding: spacing.lg, paddingBottom: (wide ? 0 : insets.bottom) + spacing.lg, gap: spacing.md }}
              bounces={false}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="section" accessibilityRole="header">
                    {label}
                  </AppText>
                  {zone && showTime ? (
                    <AppText variant="caption" tone="muted">
                      {t("mobile.ui.dtInZone", "Times in {zone}", { zone: zone.replace(/_/g, " ") })}
                    </AppText>
                  ) : null}
                </View>
                <IconButton icon="close" label={t("mobile.ui.close", "Close")} onPress={close} />
              </View>

              {showDate ? (
                <View style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <IconButton icon={prevIcon} label={t("mobile.ui.dtPrevMonth", "Previous month")} onPress={() => shiftMonth(-1)} disabled={!canPrev} />
                    <AppText variant="cardTitle" align="center" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                      {monthTitle}
                    </AppText>
                    <IconButton icon={nextIcon} label={t("mobile.ui.dtNextMonth", "Next month")} onPress={() => shiftMonth(1)} disabled={!canNext} />
                  </View>
                  <View style={{ flexDirection: "row" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    {weekdays.map((w) => (
                      <AppText key={w.key} variant="micro" tone="muted" align="center" style={{ flex: 1, paddingVertical: spacing.xs }}>
                        {w.short}
                      </AppText>
                    ))}
                  </View>
                  {weeks.map((week, wi) => (
                    <View key={wi} style={{ flexDirection: "row" }}>
                      {week.map((d, di) => {
                        if (d === null) return <View key={`e${di}`} style={{ flex: 1, height: 44 }} />;
                        const k = dayKey(view.y, view.mo, d);
                        const selected = draft.y === view.y && draft.mo === view.mo && draft.d === d;
                        const isToday = k === todayKey;
                        const off = (minDay !== null && k < minDay) || (maxDay !== null && k > maxDay);
                        const full = fmt(locale, new Date(Date.UTC(view.y, view.mo - 1, d)), { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
                        return (
                          <Pressable
                            key={d}
                            disabled={off}
                            onPress={() => {
                              const next = { ...draft, y: view.y, mo: view.mo, d };
                              if (mode === "date") commit(next);
                              else setDraft(next);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={isToday ? t("mobile.ui.dtTodayA11y", "{date}, today", { date: full }) : full}
                            accessibilityState={{ selected, disabled: off }}
                            style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}
                          >
                            <View
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: radius.pill,
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: selected ? fill : "transparent",
                                borderWidth: isToday && !selected ? 1.5 : 0,
                                borderColor: fill,
                              }}
                            >
                              <AppText
                                style={{
                                  fontWeight: selected || isToday ? "700" : "400",
                                  color: selected ? onFill : off ? colors.textSubtle : colors.text,
                                  opacity: off ? 0.5 : 1,
                                  fontVariant: ["tabular-nums"],
                                }}
                              >
                                {t.number(d)}
                              </AppText>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              ) : null}

              {showTime ? (
                <View style={{ gap: spacing.sm }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: radius.card,
                      backgroundColor: alpha(fill, tint.wash),
                    }}
                  >
                    <Stepper
                      label={t("mobile.ui.dtHour", "Hour")}
                      value={hourLabel}
                      onUp={() => bumpHour(1)}
                      onDown={() => bumpHour(-1)}
                      upLabel={t("mobile.ui.dtHourUp", "Later hour")}
                      downLabel={t("mobile.ui.dtHourDown", "Earlier hour")}
                    />
                    <AppText variant="title" accessibilityElementsHidden importantForAccessibility="no">
                      :
                    </AppText>
                    <Stepper
                      label={t("mobile.ui.dtMinute", "Minute")}
                      value={pad(draft.mi)}
                      onUp={() => bumpMinute(1)}
                      onDown={() => bumpMinute(-1)}
                      upLabel={t("mobile.ui.dtMinuteUp", "Later minute")}
                      downLabel={t("mobile.ui.dtMinuteDown", "Earlier minute")}
                    />
                  </View>
                  {hour12 ? (
                    <SegmentedControl<"am" | "pm">
                      options={[
                        { value: "am", label: am },
                        { value: "pm", label: pm },
                      ]}
                      value={draft.h < 12 ? "am" : "pm"}
                      onChange={(p) => setDraft((d) => ({ ...d, h: p === "am" ? d.h % 12 : (d.h % 12) + 12 }))}
                      color={fill}
                      accessibilityLabel={t("mobile.ui.dtDayPeriod", "AM or PM")}
                    />
                  ) : null}
                </View>
              ) : null}

              {rangeError ? (
                <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                  {rangeError}
                </AppText>
              ) : mode !== "date" ? (
                <AppText variant="caption" tone="muted" align="center">
                  {describe(draft)}
                </AppText>
              ) : null}

              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                {clearable ? (
                  <Button
                    title={t("mobile.ui.dtClear", "Clear")}
                    variant="ghost"
                    onPress={() => {
                      onChange(null);
                      close();
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button title={t("mobile.common.cancel", "Cancel")} variant="secondary" onPress={close} style={{ flex: 1 }} />
                {mode !== "date" ? (
                  <Button title={t("mobile.ui.dtDone", "Done")} variant="primary" color={color} disabled={!!rangeError} onPress={() => commit(draft)} style={{ flex: 1 }} />
                ) : null}
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Up / value / down column; the value is "adjustable" for screen readers (swipe up/down). */
function Stepper({ label, value, onUp, onDown, upLabel, downLabel }: { label: string; value: string; onUp: () => void; onDown: () => void; upLabel: string; downLabel: string }) {
  const { colors, radius } = useTheme();
  const btn = (icon: "expand-less" | "expand-more", a11y: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => ({
        width: 56,
        height: 44,
        borderRadius: radius.lg,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? colors.surfaceHover : "transparent",
      })}
    >
      <Icon name={icon} size={28} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={{ alignItems: "center" }}>
      {btn("expand-less", upLabel, onUp)}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => (e.nativeEvent.actionName === "increment" ? onUp() : onDown())}
        style={{ minWidth: 64, alignItems: "center", paddingVertical: 2 }}
      >
        <AppText variant="title" style={{ fontVariant: ["tabular-nums"] }}>
          {value}
        </AppText>
      </View>
      {btn("expand-more", downLabel, onDown)}
    </View>
  );
}
