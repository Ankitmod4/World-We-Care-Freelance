import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, geographyAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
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
  sub: string;
  parentId: string;
  extra: Record<string, string>;
}

type FieldKind = "text" | "number" | "parent";
interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  placeholder?: string;
}

const FIELDS: Record<Level, FieldDef[]> = {
  regions: [
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "code", label: "Code", kind: "text", required: true, placeholder: "EU" },
  ],
  subRegions: [
    { key: "parentId", label: "Region", kind: "parent", required: true },
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "code", label: "Code", kind: "text", required: true },
  ],
  countries: [
    { key: "parentId", label: "Sub-region", kind: "parent", required: true },
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "code", label: "ISO-2 code", kind: "text", required: true, placeholder: "GB" },
    { key: "code3", label: "ISO-3 code", kind: "text", placeholder: "GBR" },
    { key: "numericCode", label: "Numeric code", kind: "text", placeholder: "826" },
    { key: "emojiFlag", label: "Flag emoji", kind: "text", placeholder: "🇬🇧" },
    { key: "flagUrl", label: "Flag image URL", kind: "text" },
    { key: "phoneCode", label: "Phone code", kind: "text", placeholder: "+44" },
    { key: "currency", label: "Currency", kind: "text", placeholder: "GBP" },
    { key: "language", label: "Language", kind: "text", placeholder: "English" },
  ],
  states: [
    { key: "name", label: "Name", kind: "text", required: true },
    { key: "code", label: "Code", kind: "text", required: true, placeholder: "CA" },
    { key: "capital", label: "Capital", kind: "text" },
  ],
};

const LEVELS: readonly { value: Level; label: string }[] = [
  { value: "regions", label: "Regions" },
  { value: "subRegions", label: "Sub-regions" },
  { value: "countries", label: "Countries" },
  { value: "states", label: "US states" },
];

interface Editing {
  id: string | null;
  values: Record<string, string>;
  sortOrder: string;
  isActive: boolean;
}

export default function GeographyScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const a = useArea("search");
  const [level, setLevel] = useState<Level>("regions");
  const [q, setQ] = useState("");
  const [active, setActive] = useState<Active>("all");
  const [regionId, setRegionId] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Editing | null>(null);

  const stats = useAdminQuery(adminKey("geo", "stats"), geographyAdmin.stats);
  const regionOpts = useAdminQuery(adminKey("geo", "opt", "regions"), () => geographyAdmin.options("regions"));
  const subOpts = useAdminQuery(adminKey("geo", "opt", "sub", regionId), () => geographyAdmin.options("sub-regions", regionId || undefined));

  const query = q.trim() || undefined;
  const list = useAdminQuery<{ rows: GeoRow[]; page?: number; pageCount?: number; total?: number }>(
    adminKey("geo", level, query, active, regionId, page),
    async () => {
      if (level === "regions") {
        const r = await geographyAdmin.regions(query);
        return {
          rows: r.items
            .filter((x) => active === "all" || (active === "active") === x.isActive)
            .map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: `${x.subRegionCount} sub-regions · ${x.countryCount} countries`, parentId: "", extra: {} })),
        };
      }
      if (level === "subRegions") {
        const r = await geographyAdmin.subRegions({ q: query, regionId: regionId || undefined });
        return {
          rows: r.items
            .filter((x) => active === "all" || (active === "active") === x.isActive)
            .map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: `${x.regionName} · ${x.countryCount} countries`, parentId: x.regionId, extra: {} })),
        };
      }
      if (level === "countries") {
        const r = await geographyAdmin.countries({ q: query, regionId: regionId || undefined, status: active, page, perPage: 30 });
        return {
          page: r.page,
          pageCount: r.totalPages,
          total: r.total,
          rows: r.items.map((x) => ({
            id: x.id,
            name: `${x.emojiFlag ?? ""} ${x.name}`.trim(),
            code: x.code,
            slug: x.slug,
            sortOrder: x.sortOrder,
            isActive: x.isActive,
            sub: `${x.regionName} › ${x.subRegionName}${x.stateCount ? ` · ${x.stateCount} states` : ""}`,
            parentId: x.subRegionId,
            extra: {
              name: x.name,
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
        rows: r.items.map((x) => ({ id: x.id, name: x.name, code: x.code, slug: x.slug, sortOrder: x.sortOrder, isActive: x.isActive, sub: `${x.countryName}${x.capital ? ` · capital ${x.capital}` : ""}`, parentId: x.countryId, extra: { capital: x.capital ?? "" } })),
      };
    },
  );

  const invalidate = [["admin", "geo"]];
  const save = useAdminMutation(
    async (e: Editing) => {
      const v = e.values;
      const common = { name: (v.name ?? "").trim(), code: (v.code ?? "").trim(), sortOrder: Number(e.sortOrder) || 0, isActive: e.isActive };
      const opt = (k: string) => ((v[k] ?? "").trim() ? (v[k] ?? "").trim() : undefined);
      switch (level) {
        case "regions":
          return e.id ? geographyAdmin.updateRegion(e.id, common) : geographyAdmin.createRegion(common);
        case "subRegions": {
          const b = { ...common, regionId: v.parentId ?? "" };
          return e.id ? geographyAdmin.updateSubRegion(e.id, b) : geographyAdmin.createSubRegion(b);
        }
        case "countries": {
          const b = {
            ...common,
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
          const b = { ...common, capital: opt("capital") };
          return e.id ? geographyAdmin.updateState(e.id, b) : geographyAdmin.createState(b);
        }
      }
    },
    { success: "Saved ✨", invalidate, onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation(
    (r: GeoRow) => {
      const b = { isActive: !r.isActive };
      if (level === "regions") return geographyAdmin.updateRegion(r.id, b);
      if (level === "subRegions") return geographyAdmin.updateSubRegion(r.id, b);
      if (level === "countries") return geographyAdmin.updateCountry(r.id, b);
      return geographyAdmin.updateState(r.id, b);
    },
    { success: "Updated.", invalidate },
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
    { success: "Deleted.", invalidate },
  );

  const startEdit = (r: GeoRow | null) =>
    setEditing({
      id: r?.id ?? null,
      values: r ? { name: r.extra.name ?? r.name, code: r.code, parentId: r.parentId, ...r.extra } : { parentId: level === "subRegions" ? regionId : "" },
      sortOrder: String(r?.sortOrder ?? 0),
      isActive: r?.isActive ?? true,
    });

  const del = async (r: GeoRow) => {
    const ok = await confirmAction({
      title: `Delete ${r.name}?`,
      message: "Places, members or content that point at it may lose their location. Deactivating is usually safer.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok) remove.mutate(r.id);
  };

  const s = stats.data;
  const fields = FIELDS[level];
  const missing = editing ? fields.find((f) => f.required && !(editing.values[f.key] ?? "").trim()) : undefined;
  const parentOptions = (level === "subRegions" ? regionOpts.data?.items : subOpts.data?.items) ?? [];

  return (
    <>
      <PageList
        area="search"
        title="Geography 🌍"
        subtitle="Region → Sub-region → Country → State"
        action={{ label: "New", icon: "add", onPress: () => startEdit(null) }}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SegmentedControl<Level>
              options={LEVELS}
              value={level}
              onChange={(l) => {
                setLevel(l);
                setPage(1);
                setQ("");
              }}
              color={a.strong}
            />
            <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label={`Search ${level}`} placeholder="Search by name or code" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["all", "active", "inactive"] as const).map((v) => (
                <Chip key={v} label={v === "all" ? "All" : v === "active" ? "Active" : "Inactive"} color={a.color} activeColor={a.strong} textColor={a.text} active={active === v} onPress={() => setActive(v)} />
              ))}
            </View>
            {level === "subRegions" || level === "countries" ? (
              <SelectField
                label="Region"
                value={regionId}
                options={(regionOpts.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
                onChange={(v) => { setRegionId(v); setPage(1); }}
                onClear={() => setRegionId("")}
                clearLabel="All regions"
                placeholder="All regions"
              />
            ) : null}
          </View>
        }
        intro={
          s ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <StatTile emoji="🗺️" value={`${s.regions.active}/${s.regions.total}`} label="Regions active" color={a.color} />
              <StatTile emoji="🧭" value={`${s.subRegions.active}/${s.subRegions.total}`} label="Sub-regions" color={a.color} />
              <StatTile emoji="🏳️" value={`${s.countries.active}/${s.countries.total}`} label="Countries" color={a.color} />
              <StatTile emoji="🏙️" value={`${s.states.active}/${s.states.total}`} label="US states" color={a.color} />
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
                  {r.sub} · order {r.sortOrder}
                </AppText>
              </View>
              <StatusPill label={r.isActive ? "Active" : "Inactive"} color={r.isActive ? statusColors.success : statusColors.neutral} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title="Edit" icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => startEdit(r)} />
              <Button title={r.isActive ? "Deactivate" : "Activate"} icon={r.isActive ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={toggle.isPending} onPress={() => toggle.mutate(r)} />
              <Button title="Delete" icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void del(r)} />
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
            <EmptyState emoji="🌍" title="Nothing matches" message="Try another search or filter." color={a.color} actionLabel="Clear filters" onAction={() => { setQ(""); setActive("all"); setRegionId(""); }} />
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
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={() => setEditing(null)}>
          <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {editing ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing.id ? "Edit" : "New"} {LEVELS.find((l) => l.value === level)?.label.replace(/s$/, "").toLowerCase()}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                {fields.map((fd) =>
                  fd.kind === "parent" ? (
                    <SelectField
                      key={fd.key}
                      label={fd.label}
                      value={editing.values[fd.key] ?? ""}
                      options={parentOptions.map((o) => ({ value: o.id, label: o.name }))}
                      onChange={(v) => setEditing({ ...editing, values: { ...editing.values, [fd.key]: v } })}
                      searchable
                      hint={level === "countries" && !regionId ? "Pick a region filter first to narrow the list." : undefined}
                    />
                  ) : (
                    <TextField
                      key={fd.key}
                      label={fd.required ? fd.label : `${fd.label} (optional)`}
                      value={editing.values[fd.key] ?? ""}
                      placeholder={fd.placeholder}
                      autoCapitalize={fd.key.toLowerCase().includes("code") ? "characters" : "sentences"}
                      onChangeText={(t) => setEditing({ ...editing, values: { ...editing.values, [fd.key]: t } })}
                    />
                  ),
                )}
                {level === "states" && !editing.id ? (
                  <AppText variant="caption" tone="muted">
                    States are only supported for the United States.
                  </AppText>
                ) : null}
                <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
                  <View style={{ width: 120 }}>
                    <TextField label="Order" value={editing.sortOrder} onChangeText={(t) => setEditing({ ...editing, sortOrder: t.replace(/[^\d-]/g, "") })} keyboardType="number-pad" />
                  </View>
                  <View style={{ flex: 1, paddingTop: spacing.lg }}>
                    <Checkbox checked={editing.isActive} onChange={(c) => setEditing({ ...editing, isActive: c })} label="Active" />
                  </View>
                </View>
                {missing ? (
                  <AppText variant="caption" tone="danger">
                    {missing.label} is required.
                  </AppText>
                ) : null}
                <GradientButton title="Save" loadingTitle="Saving…" loading={save.isPending} disabled={!!missing} gradient={[a.strong, a.deep]} onPress={() => save.mutate(editing)} />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
