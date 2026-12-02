import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, geographyAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg, type Vars } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  LoadingView,
  Pager,
  PageList,
  SearchField,
  SegmentedControl,
  SelectField,
  StatTile,
  StatusPill,
  TextField,
} from "@/ui";
import type { AdminContent as AC } from "@/types/api-types";

type Level = "regions" | "subRegions" | "countries" | "states";
type Active = AC.AdminGeoActiveFilter;

/** One row shape for all four levels (list + edit form). */
interface GeoRow {
  id: string;
  name: string;
  code: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  /** Second line: plain API text, or a message translated at render time (the rows live in the query cache). */
  sub: string | { m: Msg; vars: Vars };
  parentId: string;
  extra: Record<string, string>;
}

type FieldKind = "text" | "number" | "parent";
interface FieldDef {
  key: string;
  label: Msg;
  kind: FieldKind;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
}

const F_NAME = msg("mobile.admin.geographyFieldName", "Name");
const F_CODE = msg("mobile.admin.geographyFieldCode", "Code");
/** Optional everywhere: blank = made from the name (and left alone on edit). */
const F_SLUG: FieldDef = { key: "slug", label: msg("mobile.admin.geographyFieldSlug", "Slug"), kind: "text", placeholder: "auto" };

const FIELDS: Record<Level, FieldDef[]> = {
  regions: [
    { key: "name", label: F_NAME, kind: "text", required: true },
    { key: "code", label: F_CODE, kind: "text", required: true, placeholder: "150" },
    F_SLUG,
  ],
  subRegions: [
    { key: "parentId", label: msg("mobile.admin.geographyFieldRegion", "Region"), kind: "parent", required: true },
    { key: "name", label: F_NAME, kind: "text", required: true },
    { key: "code", label: F_CODE, kind: "text", required: true, placeholder: "154" },
    F_SLUG,
  ],
  countries: [
    { key: "parentId", label: msg("mobile.admin.geographyFieldSubRegion", "Sub-region"), kind: "parent", required: true },
    { key: "name", label: F_NAME, kind: "text", required: true },
    { key: "code", label: msg("mobile.admin.geographyFieldIso2", "ISO-2 code"), kind: "text", required: true, placeholder: "GB", maxLength: 2 },
    { key: "code3", label: msg("mobile.admin.geographyFieldIso3", "ISO-3 code"), kind: "text", placeholder: "GBR", maxLength: 3 },
    { key: "numericCode", label: msg("mobile.admin.geographyFieldNumericCode", "Numeric code"), kind: "text", placeholder: "826", maxLength: 3 },
    F_SLUG,
    { key: "emojiFlag", label: msg("mobile.admin.geographyFieldFlagEmoji", "Flag emoji"), kind: "text", placeholder: "🇬🇧" },
    { key: "flagUrl", label: msg("mobile.admin.geographyFieldFlagUrl", "Flag image URL"), kind: "text" },
    { key: "phoneCode", label: msg("mobile.admin.geographyFieldPhoneCode", "Phone code"), kind: "text", placeholder: "+44" },
    { key: "currency", label: msg("mobile.admin.geographyFieldCurrency", "Currency"), kind: "text", placeholder: "GBP" },
    { key: "language", label: msg("mobile.admin.geographyFieldLanguage", "Language"), kind: "text", placeholder: "English" },
  ],
  states: [
    { key: "name", label: F_NAME, kind: "text", required: true },
    { key: "code", label: msg("mobile.admin.geographyFieldUspsCode", "USPS code"), kind: "text", required: true, placeholder: "CA", maxLength: 2 },
    { key: "capital", label: msg("mobile.admin.geographyFieldCapital", "Capital"), kind: "text" },
    F_SLUG,
  ],
};

const LEVELS: readonly { value: Level; label: Msg; search: Msg; edit: Msg; create: Msg }[] = [
  {
    value: "regions",
    label: msg("mobile.admin.geographyRegions", "Regions"),
    search: msg("mobile.admin.geographySearchRegions", "Search regions"),
    edit: msg("mobile.admin.geographyEditRegion", "Edit region"),
    create: msg("mobile.admin.geographyNewRegion", "New region"),
  },
  {
    value: "subRegions",
    label: msg("mobile.admin.geographySubRegions", "Sub-regions"),
    search: msg("mobile.admin.geographySearchSubRegions", "Search sub-regions"),
    edit: msg("mobile.admin.geographyEditSubRegion", "Edit sub-region"),
    create: msg("mobile.admin.geographyNewSubRegion", "New sub-region"),
  },
  {
    value: "countries",
    label: msg("mobile.admin.geographyCountries", "Countries"),
    search: msg("mobile.admin.geographySearchCountries", "Search countries"),
    edit: msg("mobile.admin.geographyEditCountry", "Edit country"),
    create: msg("mobile.admin.geographyNewCountry", "New country"),
  },
  {
    value: "states",
    label: msg("mobile.admin.geographyUsStates", "US states"),
    search: msg("mobile.admin.geographySearchStates", "Search US states"),
    edit: msg("mobile.admin.geographyEditState", "Edit US state"),
    create: msg("mobile.admin.geographyNewState", "New US state"),
  },
];

const SUB_REGION_ROW = msg("mobile.admin.geographyRegionRowSub", "{subRegions} sub-regions · {countries} countries");
const SUB_SUBREGION_ROW = msg("mobile.admin.geographySubRegionRowSub", "{region} · {countries} countries");
const SUB_COUNTRY_ROW = msg("mobile.admin.geographyCountryRowSub", "{region} › {subRegion} · {states} states");
const SUB_STATE_ROW = msg("mobile.admin.geographyStateRowSub", "{country} · capital {capital}");

interface Editing {
  id: string | null;
  values: Record<string, string>;
  sortOrder: string;
  isActive: boolean;
}

export default function GeographyScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("search");
  const [level, setLevel] = useState<Level>("regions");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Active>("all");
  const [regionId, setRegionId] = useState("");
  const [subRegionId, setSubRegionId] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Editing | null>(null);

  const stats = useAdminQuery(adminKey("geo", "stats"), geographyAdmin.stats);
  const regionOpts = useAdminQuery(adminKey("geo", "opt", "regions"), () => geographyAdmin.options("regions"));
  const subOpts = useAdminQuery(adminKey("geo", "opt", "sub", regionId), () => geographyAdmin.options("sub-regions", regionId || undefined));

  const query = q.trim() || undefined;
  const list = useAdminQuery<{ rows: GeoRow[]; page?: number; pageCount?: number; total?: number }>(
    adminKey("geo", level, query, active, regionId, subRegionId, page),
    async () => {
      if (level === "regions") {
        const r = await geographyAdmin.regions(query);
        return {
          rows: r.items
            .filter((x) => active === "all" || (active === "active") === x.isActive)
            .map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: { m: SUB_REGION_ROW, vars: { subRegions: x.subRegionCount, countries: x.countryCount } }, parentId: "", extra: {} })),
        };
      }
      if (level === "subRegions") {
        const r = await geographyAdmin.subRegions({ q: query, regionId: regionId || undefined });
        return {
          rows: r.items
            .filter((x) => active === "all" || (active === "active") === x.isActive)
            .map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: { m: SUB_SUBREGION_ROW, vars: { region: x.regionName, countries: x.countryCount } }, parentId: x.regionId, extra: {} })),
        };
      }
      if (level === "countries") {
        const r = await geographyAdmin.countries({ q: query, regionId: regionId || undefined, subRegionId: subRegionId || undefined, status: active, page, perPage: 30 });
        return {
          page: r.page,
          pageCount: r.totalPages,
          total: r.total,
          rows: r.items.map((x) => ({
            id: x.id,
            name: `${x.emojiFlag ?? ""} ${x.name}`.trim(),
            code: x.code3 ? `${x.code} / ${x.code3}` : x.code,
            slug: x.slug,
            sortOrder: x.sortOrder,
            isActive: x.isActive,
            sub: x.stateCount
              ? { m: SUB_COUNTRY_ROW, vars: { region: x.regionName, subRegion: x.subRegionName, states: x.stateCount } }
              : `${x.regionName} › ${x.subRegionName}`,
            parentId: x.subRegionId,
            extra: {
              name: x.name,
              code: x.code,
              code3: x.code3 ?? "",
              numericCode: x.numericCode ?? "",
              emojiFlag: x.emojiFlag ?? "",
              flagUrl: x.flagUrl ?? "",
              phoneCode: x.phoneCode ?? "",
              currency: x.currency ?? "",
              language: x.language ?? "",
            },
          })),
        };
      }
      const r = await geographyAdmin.states({ q: query, status: active });
      return {
        rows: r.items.map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: x.capital ? { m: SUB_STATE_ROW, vars: { country: x.countryName, capital: x.capital } } : x.countryName, parentId: x.countryId, extra: { capital: x.capital ?? "" } })),
      };
    },
  );

  const invalidate = [["admin", "geo"]];
  const save = useAdminMutation(
    async (e: Editing) => {
      const v = e.values;
      const common = { name: (v.name ?? "").trim(), code: (v.code ?? "").trim(), sortOrder: Number(e.sortOrder) || 0, isActive: e.isActive };
      // Create: blank optional fields are left out. Edit: "" clears them (the API's rule).
      const opt = (k: string) => ((v[k] ?? "").trim() ? (v[k] ?? "").trim() : e.id ? "" : undefined);
      // A blank slug is never sent: on create the server makes one, on edit "" would be refused.
      const slug = (v.slug ?? "").trim() || undefined;
      switch (level) {
        case "regions": {
          const b = { ...common, slug };
          return e.id ? geographyAdmin.updateRegion(e.id, b) : geographyAdmin.createRegion(b);
        }
        case "subRegions": {
          const b = { ...common, slug, regionId: v.parentId ?? "" };
          return e.id ? geographyAdmin.updateSubRegion(e.id, b) : geographyAdmin.createSubRegion(b);
        }
        case "countries": {
          const b = {
            ...common,
            slug,
            subRegionId: v.parentId ?? "",
            code3: opt("code3"),
            numericCode: opt("numericCode"),
            emojiFlag: opt("emojiFlag"),
            flagUrl: opt("flagUrl"),
            phoneCode: opt("phoneCode"),
            currency: opt("currency"),
            language: opt("language"),
          };
          return e.id ? geographyAdmin.updateCountry(e.id, b) : geographyAdmin.createCountry(b);
        }
        case "states": {
          const b = { ...common, slug, capital: opt("capital") };
          return e.id ? geographyAdmin.updateState(e.id, b) : geographyAdmin.createState(b);
        }
      }
    },
    { success: t("mobile.admin.geographySaved", "Saved ✨"), invalidate, onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation(
    (r: GeoRow) => {
      const b = { isActive: !r.isActive };
      if (level === "regions") return geographyAdmin.updateRegion(r.id, b);
      if (level === "subRegions") return geographyAdmin.updateSubRegion(r.id, b);
      if (level === "countries") return geographyAdmin.updateCountry(r.id, b);
      return geographyAdmin.updateState(r.id, b);
    },
    { success: t("mobile.admin.geographyUpdated", "Updated."), invalidate },
  );
  const remove = useAdminMutation(
    (id: string) =>
      level === "regions"
        ? geographyAdmin.removeRegion(id)
        : level === "subRegions"
          ? geographyAdmin.removeSubRegion(id)
          : level === "countries"
            ? geographyAdmin.removeCountry(id)
            : geographyAdmin.removeState(id),
    { success: t("mobile.admin.geographyDeleted", "Deleted."), invalidate },
  );

  const startEdit = (r: GeoRow | null) =>
    setEditing({
      id: r?.id ?? null,
      values: r ? { name: r.extra.name ?? r.name, code: r.code, slug: r.slug, parentId: r.parentId, ...r.extra } : { parentId: level === "subRegions" ? regionId : level === "countries" ? subRegionId : "" },
      sortOrder: String(r?.sortOrder ?? 0),
      isActive: r?.isActive ?? true,
    });

  const del = async (r: GeoRow) => {
    const ok = await confirmAction({
      title: t("mobile.admin.geographyDeleteConfirmTitle", "Delete {name}?", { name: r.name }),
      message: t("mobile.admin.geographyDeleteConfirmMessage", "Places, members or content that point at it may lose their location. Deactivating is usually safer."),
      confirmText: t("mobile.admin.geographyDelete", "Delete"),
      destructive: true,
    });
    if (ok) remove.mutate(r.id);
  };

  const s = stats.data;
  const fields = FIELDS[level];
  const levelMeta = LEVELS.find((l) => l.value === level);
  const missing = editing ? fields.find((f) => f.required && !(editing.values[f.key] ?? "").trim()) : undefined;
  const parentOptions = (level === "subRegions" ? regionOpts.data?.items : subOpts.data?.items) ?? [];

  return (
    <>
      <PageList
        area="search"
        title={t("mobile.admin.geographyTitle", "Geography 🌍")}
        subtitle={t("mobile.admin.geographySubtitle", "Region → Sub-region → Country → State")}
        action={{ label: t("mobile.admin.geographyNew", "New"), icon: "add", onPress: () => startEdit(null) }}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SegmentedControl<Level>
              options={LEVELS.map((l) => ({ value: l.value, label: t.msg(l.label) }))}
              value={level}
              onChange={(l) => {
                setLevel(l);
                setPage(1);
                setQ("");
              }}
              color={a.strong}
            />
            <SearchField
              value={q}
              onChangeText={(v) => {
                setQ(v);
                setPage(1);
              }}
              label={levelMeta ? t.msg(levelMeta.search) : ""}
              placeholder={t("mobile.admin.geographySearchPlaceholder", "Search by name or code")}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["all", "active", "inactive"] as const).map((v) => (
                <Chip key={v} label={
                    v === "all"
                      ? t("mobile.admin.geographyFilterAll", "All")
                      : v === "active"
                        ? t("mobile.admin.geographyActive", "Active")
                        : t("mobile.admin.geographyInactive", "Inactive")
                  } color={a.color} activeColor={a.strong} textColor={a.text} active={active === v} onPress={() => setActive(v)} />
              ))}
            </View>
            {level === "subRegions" || level === "countries" ? (
              <SelectField
                label={t.msg(FIELDS.subRegions[0]?.label ?? F_NAME)}
                value={regionId}
                options={(regionOpts.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
                onChange={(v) => {
                  setRegionId(v);
                  setSubRegionId("");
                  setPage(1);
                }}
                onClear={() => {
                  setRegionId("");
                  setSubRegionId("");
                  setPage(1);
                }}
                clearLabel={t("mobile.admin.geographyAllRegions", "All regions")}
                placeholder={t("mobile.admin.geographyAllRegions", "All regions")}
              />
            ) : null}
            {level === "countries" ? (
              <SelectField
                label={t.msg(FIELDS.countries[0]?.label ?? F_NAME)}
                value={subRegionId}
                options={(subOpts.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
                onChange={(v) => {
                  setSubRegionId(v);
                  setPage(1);
                }}
                onClear={() => {
                  setSubRegionId("");
                  setPage(1);
                }}
                clearLabel={t("mobile.admin.geographyAllSubRegions", "All sub-regions")}
                placeholder={t("mobile.admin.geographyAllSubRegions", "All sub-regions")}
                searchable
              />
            ) : null}
          </View>
        }
        intro={
          s ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🗺️" value={`${s.regions.active}/${s.regions.total}`} label={t("mobile.admin.geographyStatRegions", "Regions active")} color={a.color} />
              <StatTile emoji="🧭" value={`${s.subRegions.active}/${s.subRegions.total}`} label={t.msg(LEVELS[1]?.label ?? F_NAME)} color={a.color} />
              <StatTile emoji="🏳️" value={`${s.countries.active}/${s.countries.total}`} label={t.msg(LEVELS[2]?.label ?? F_NAME)} color={a.color} />
              <StatTile emoji="🏙️" value={`${s.states.active}/${s.states.total}`} label={t.msg(LEVELS[3]?.label ?? F_NAME)} color={a.color} />
            </View>
          ) : null
        }
        data={list.data?.rows ?? []}
        keyExtractor={(r) => r.id}
        renderItem={({ item: r }) => (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="cardTitle">
                  {r.name} <AppText variant="caption" tone="muted">{r.code}</AppText>
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.geographyRowSubOrderSlug", "{sub} · order {n} · /{slug}", { sub: typeof r.sub === "string" ? r.sub : t.msg(r.sub.m, r.sub.vars), n: r.sortOrder, slug: r.slug })}
                </AppText>
              </View>
              <StatusPill label={r.isActive ? t("mobile.admin.geographyActive", "Active") : t("mobile.admin.geographyInactive", "Inactive")} color={r.isActive ? statusColors.success : statusColors.neutral} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title={t("mobile.admin.geographyEdit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => startEdit(r)} />
              <Button
                title={r.isActive ? t("mobile.admin.geographyDeactivate", "Deactivate") : t("mobile.admin.geographyActivate", "Activate")} icon={r.isActive ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={toggle.isPending} onPress={() => toggle.mutate(r)} />
              <Button title={t("mobile.admin.geographyDelete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void del(r)} />
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <EmptyState
              emoji="🌍"
              title={t("mobile.admin.geographyEmptyTitle", "Nothing matches")}
              message={t("mobile.admin.geographyEmptyMessage", "Try another search or filter.")}
              color={a.color}
              actionLabel={t("mobile.admin.geographyClearFilters", "Clear filters")}
              onAction={() => {
                setQ("");
                setActive("all");
                setRegionId("");
                setSubRegionId("");
              }}
            />
          )
        }
        ListFooterComponent={list.data?.pageCount ? <Pager page={list.data.page ?? 1} pageCount={list.data.pageCount} total={list.data.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => {
          void list.refetch();
          void stats.refetch();
        }}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setEditing(null)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.ui.close", "Close")}
        >
          <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {editing ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {levelMeta ? t.msg(editing.id ? levelMeta.edit : levelMeta.create) : ""}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.geographyClose", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                {fields.map((fd) =>
                  fd.kind === "parent" ? (
                    <SelectField
                      key={fd.key}
                      label={t.msg(fd.label)}
                      value={editing.values[fd.key] ?? ""}
                      options={parentOptions.map((o) => ({ value: o.id, label: o.name }))}
                      onChange={(v) => setEditing({ ...editing, values: { ...editing.values, [fd.key]: v } })}
                      searchable
                      hint={level === "countries" && !regionId ? t("mobile.admin.geographyPickRegionHint", "Pick a region filter first to narrow the list.") : undefined}
                    />
                  ) : (
                    <TextField
                      key={fd.key}
                      label={fd.required ? t.msg(fd.label) : t("mobile.admin.geographyOptionalField", "{label} (optional)", { label: t.msg(fd.label) })}
                      value={editing.values[fd.key] ?? ""}
                      placeholder={fd.placeholder}
                      maxLength={fd.maxLength}
                      autoCapitalize={fd.key.toLowerCase().includes("code") ? "characters" : fd.key === "slug" || fd.key === "flagUrl" ? "none" : "sentences"}
                      onChangeText={(v) => setEditing({ ...editing, values: { ...editing.values, [fd.key]: v } })}
                    />
                  ),
                )}
                {level === "states" && !editing.id ? (
                  <AppText variant="caption" tone="muted">
                    {t("mobile.admin.geographyStatesUsOnly", "States are only supported for the United States.")}
                  </AppText>
                ) : null}
                <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
                  <View style={{ width: 120 }}>
                    <TextField
                      label={t("mobile.admin.geographyOrder", "Order")}
                      value={editing.sortOrder}
                      onChangeText={(v) => setEditing({ ...editing, sortOrder: v.replace(/[^\d-]/g, "") })} keyboardType="number-pad" />
                  </View>
                  <View style={{ flex: 1, paddingTop: spacing.lg }}>
                    <Checkbox checked={editing.isActive} onChange={(c) => setEditing({ ...editing, isActive: c })} label={t("mobile.admin.geographyActive", "Active")} />
                  </View>
                </View>
                {missing ? (
                  <AppText variant="caption" tone="danger">
                    {t("mobile.admin.geographyFieldRequired", "{label} is required.", { label: t.msg(missing.label) })}
                  </AppText>
                ) : null}
                <GradientButton
                  title={t("mobile.admin.geographySave", "Save")}
                  loadingTitle={t("mobile.admin.geographySaving", "Saving…")} loading={save.isPending} disabled={!!missing} gradient={[a.strong, a.deep]} onPress={() => save.mutate(editing)} />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
