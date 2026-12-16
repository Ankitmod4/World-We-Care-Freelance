/**
 * When you're free (verified teachers): GET/PUT /api/user/education/availability.
 *
 * The weekly times you can take one-to-one classes, Monday to Sunday, each
 * day with any number of ranges (from–to, 5-minute steps; an end of 00:00
 * is midnight). They're on your own clock: the teacher profile's time zone,
 * or this device's when the profile has none. Students see the free times
 * in their own zone, from 12 hours ahead to four weeks out, minus your
 * scheduled classes and the requests already waiting. Saving replaces the
 * whole week.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, usePreventRemove, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import { deviceTimeZone, eduRoutes, useAvailability, useSaveAvailability } from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, DateTimeField, EmptyState, ErrorView, Page, SkeletonRow, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education/teach" as Href));
/** Monday first; 0 = Sunday on the server. */
const ORDER = [1, 2, 3, 4, 5, 6, 0];

type Row = { id: number; weekday: number; start: number; end: number };
let nextId = 1;

/** Minutes after midnight as a device-local Date (any day): the picker only reads the clock. */
const asDate = (min: number) => new Date(2024, 0, 1, Math.floor(min / 60) % 24, min % 60);
const fromDate = (d: Date, isEnd: boolean) => {
  const m = d.getHours() * 60 + d.getMinutes();
  return isEnd && m === 0 ? 1440 : m;
};

export default function AvailabilityScreen() {
  const t = useT();
  const q = useAvailability();
  const title = t("mobile.edu.avail.title", "When you're free");

  if (!q.data) {
    const notTeacher = isApiError(q.error) && q.error.status === 403;
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {notTeacher ? (
          <EmptyState
            emoji="🎓"
            title={t("mobile.edu.notTeacherTitle", "Only verified teachers can run courses")}
            message={t("mobile.edu.notTeacherMessage", "Apply as a teacher under Settings → Verification. Once the team approves you, you can create courses here.")}
            actionLabel={t("mobile.edu.back", "Go back")}
            onAction={goBack}
          />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <View style={{ gap: 8 }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        )}
      </Page>
    );
  }
  return <Editor data={q.data} />;
}

function Editor({ data }: { data: Ed.AvailabilityResponse }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const save = useSaveAvailability();
  const [rows, setRows] = useState<Row[]>(() => data.ranges.map((r) => ({ id: nextId++, weekday: r.weekday, start: r.startMinute, end: r.endMinute })));
  const [dirty, setDirty] = useState(false);
  const zone = data.profileTimezone ?? deviceTimeZone;
  const minLen = data.limits.rangeMinMinutes;

  const disablePrevention = usePreventRemove(dirty && !save.isPending, ({ repeat }) => {
    void confirmAction({
      title: t("mobile.edu.avail.discardTitle", "Discard your changes?"),
      message: t("mobile.edu.avail.discardMessage", "Your availability won't change."),
      confirmText: t("mobile.edu.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const rowError = (r: Row): string | null => {
    if (r.end - r.start < minLen) return t("mobile.edu.avail.tooShort", "End at least {n} minutes after the start.", { n: t.number(minLen) });
    const clash = rows.some((o) => o.id !== r.id && o.weekday === r.weekday && o.start < r.end && r.start < o.end);
    return clash ? t("mobile.edu.avail.overlap", "Overlaps another time on this day.") : null;
  };
  const valid = rows.every((r) => !rowError(r));

  const change = (next: Row[]) => {
    setRows(next);
    setDirty(true);
  };
  const add = (weekday: number) => {
    const same = rows.filter((r) => r.weekday === weekday);
    const start = same.length ? Math.min(Math.max(...same.map((r) => r.end)) + 60, 1380) : 540;
    change([...rows, { id: nextId++, weekday, start, end: Math.min(start + 180, 1440) }]);
  };

  const dayName = (d: number) => {
    try {
      return new Intl.DateTimeFormat(t.locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + d)));
    } catch {
      return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d];
    }
  };

  const submit = (list: Row[]) => {
    const tt = getT();
    save.mutate(
      { ranges: list.map((r) => ({ weekday: r.weekday, startMinute: r.start, endMinute: r.end })), timezone: deviceTimeZone },
      {
        onSuccess: () => {
          setDirty(false);
          disablePrevention();
          toast(tt("mobile.edu.avail.saved", "Your availability is saved."), "success");
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };
  const clearAll = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.avail.clearTitle", "Clear your availability?"),
      message: t("mobile.edu.avail.clearMessage", "Students can't ask for new times until you add some. Classes already booked stay."),
      confirmText: t("mobile.edu.avail.clear", "Clear all"),
      destructive: true,
    });
    if (ok) submit([]);
  };

  return (
    <Page area="library" title={t("mobile.edu.avail.title", "When you're free")} back onBack={goBack}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
        {t("mobile.edu.avail.intro", "The times each week you can take one-to-one classes, on your own clock ({zone}). Students see them in their own time zone, from 12 hours ahead to four weeks out, minus your scheduled classes.", {
          zone: zone.replace(/_/g, " "),
        })}
      </AppText>
      {!data.profileTimezone ? (
        <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.avail.noZoneTitle", "Using this device's time zone")}>
          {t("mobile.edu.avail.noZone", "Your teacher profile has no time zone. Set one so your times stay put wherever you are.")}
        </CavalryNotice>
      ) : null}
      {data.timezone && data.timezone !== zone ? (
        <CavalryNotice tone="warning" icon="info-outline" title={t("mobile.edu.avail.zoneChangeTitle", "Time zone changed")}>
          {t("mobile.edu.avail.zoneChange", "These times were saved in {old}. Saving again puts them on {new} time.", { old: data.timezone.replace(/_/g, " "), new: zone.replace(/_/g, " ") })}
        </CavalryNotice>
      ) : null}
      {!data.profileTimezone ? (
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.edu.avail.setZone", "Set it in your teacher profile")} variant="secondary" size="sm" icon="public" onPress={eduRoutes.profile} />
        </View>
      ) : null}

      {ORDER.map((d) => {
        const mine = rows.filter((r) => r.weekday === d);
        return (
          <View key={d} style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
              <AppText accessibilityRole="header" style={{ flex: 1, minWidth: 120, fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
                {dayName(d)}
              </AppText>
              <Button
                title={t("mobile.edu.avail.add", "Add a time")}
                icon="add"
                variant="ghost"
                size="xs"
                disabled={rows.length >= data.limits.rangesMax}
                onPress={() => add(d)}
              />
            </View>
            {mine.length === 0 ? (
              <AppText tone="subtle" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {t("mobile.edu.avail.notFree", "Not available")}
              </AppText>
            ) : (
              mine.map((r) => {
                const err = rowError(r);
                return (
                  <View key={r.id} style={{ gap: spacing.xs }}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: spacing.sm }}>
                      <View style={{ flexGrow: 1, flexBasis: 120 }}>
                        <DateTimeField
                          label={t("mobile.edu.avail.from", "From")}
                          mode="time"
                          value={asDate(r.start)}
                          onChange={(v) => v && change(rows.map((x) => (x.id === r.id ? { ...x, start: fromDate(v, false) } : x)))}
                        />
                      </View>
                      <View style={{ flexGrow: 1, flexBasis: 120 }}>
                        <DateTimeField
                          label={t("mobile.edu.avail.to", "To")}
                          mode="time"
                          value={asDate(r.end)}
                          error={err ?? undefined}
                          onChange={(v) => v && change(rows.map((x) => (x.id === r.id ? { ...x, end: fromDate(v, true) } : x)))}
                        />
                      </View>
                      <Button
                        title={t("mobile.edu.avail.remove", "Remove")}
                        icon="delete-outline"
                        variant="ghost"
                        size="sm"
                        onPress={() => change(rows.filter((x) => x.id !== r.id))}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </View>
        );
      })}

      <Button
        title={t("mobile.edu.avail.save", "Save availability")}
        loading={save.isPending}
        loadingTitle={t("mobile.edu.saving", "Saving…")}
        disabled={!dirty || !valid}
        onPress={() => submit(rows)}
      />
      {rows.length ? <Button title={t("mobile.edu.avail.clear", "Clear all")} variant="ghost" size="sm" disabled={save.isPending} onPress={() => void clearAll()} /> : null}
    </Page>
  );
}
