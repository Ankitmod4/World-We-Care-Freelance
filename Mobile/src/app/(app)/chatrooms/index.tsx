/**
 * Chat rooms 💬 — GET /api/user/chatrooms (?countryId=).
 * "Your rooms" first, then every other room grouped by category (categorySort).
 * Search and tier chips filter on the device (the API has no other filters).
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { RoomCard, useChatRooms, useTierStyles } from "@/features/chat";
import { useCountryFilter } from "@/lib/country-filter";
import { useT, type TFunction } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, GroupHeading, LoadingView, PageList, SearchField } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type TierFilter = "" | M.ChatTier;
type Row = { kind: "heading"; key: string; label: string; count: number } | { kind: "room"; key: string; room: M.ChatRoomSummary };

const TIERS: readonly M.ChatTier[] = ["PUBLIC", "SUPPORT", "CRISIS", "CAVALRY"];

function buildRows(rooms: M.ChatRoomSummary[], t: TFunction): Row[] {
  const rows: Row[] = [];
  const mine = rooms.filter((r) => r.isMember);
  if (mine.length) {
    rows.push({ kind: "heading", key: "h-mine", label: t("mobile.chat.yourRooms", "Your rooms"), count: mine.length });
    mine.forEach((r) => rows.push({ kind: "room", key: r.id, room: r }));
  }
  const groups = new Map<string, { label: string; sort: number; rooms: M.ChatRoomSummary[] }>();
  rooms
    .filter((r) => !r.isMember)
    .forEach((r) => {
      const k = r.categoryId ?? "none";
      const g = groups.get(k) ?? { label: r.categoryName ?? (mine.length ? t("mobile.chat.moreRooms", "More rooms") : t("mobile.chat.allRooms", "All rooms")), sort: r.categorySort, rooms: [] };
      g.rooms.push(r);
      groups.set(k, g);
    });
  [...groups.entries()]
    .sort(([, x], [, y]) => x.sort - y.sort || x.label.localeCompare(y.label))
    .forEach(([k, g]) => {
      rows.push({ kind: "heading", key: `h-${k}`, label: g.label, count: g.rooms.length });
      g.rooms.forEach((r) => rows.push({ kind: "room", key: r.id, room: r }));
    });
  return rows;
}

export default function ChatRooms() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("chat");
  const tiers = useTierStyles();
  const [countryId, setCountryId] = useCountryFilter();
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState<TierFilter>("");
  const list = useChatRooms(countryId);
  const rooms = useMemo(() => list.data ?? [], [list.data]);

  const counts = useMemo(() => {
    const c: Record<M.ChatTier, number> = { PUBLIC: 0, SUPPORT: 0, CRISIS: 0, CAVALRY: 0 };
    rooms.forEach((r) => (c[r.tier] += 1));
    return c;
  }, [rooms]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => (!tier || r.tier === tier) && (!q || r.name.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)));
  }, [rooms, search, tier]);
  const rows = useMemo(() => buildRows(filtered, t), [filtered, t]);
  const joined = rooms.filter((r) => r.isMember).length;
  const unread = rooms.reduce((s, r) => s + (r.isMember ? r.unread : 0), 0);
  const isFiltered = !!search.trim() || !!tier;

  const clear = () => {
    setSearch("");
    setTier("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SearchField value={search} onChangeText={setSearch} label={t("mobile.chat.searchRooms", "Search rooms")} placeholder={t("mobile.chat.searchRoomsPlaceholder", "Search rooms by name or topic")} returnKeyType="search" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Chip label={t("mobile.chat.filterAll", "All")} emoji="✨" color={a.color} activeColor={a.strong} textColor={a.text} active={!tier} count={rooms.length} onPress={() => setTier("")} />
        {TIERS.filter((k) => counts[k] > 0).map((k) => (
          <Chip key={k} label={tiers[k].label} emoji={tiers[k].emoji} color={tiers[k].color} textColor={tiers[k].text} active={tier === k} count={counts[k]} onPress={() => setTier(tier === k ? "" : k)} />
        ))}
        <CountryFilter value={countryId} onChange={setCountryId} />
      </View>
    </View>
  );

  const subtitle = list.data
    ? joined
      ? unread
        ? t.plural("mobile.chat.youreInRoomsNew", joined, { one: "You're in {count} room · {unread} new", other: "You're in {count} rooms · {unread} new" }, { unread: t.number(unread) })
        : t.plural("mobile.chat.youreInRooms", joined, { one: "You're in {count} room", other: "You're in {count} rooms" })
      : t("mobile.chat.findYourPeople", "Find your people — talk it through together")
    : t("mobile.chat.talkItThrough", "Talk it through together");

  return (
    <PageList<Row>
      area="chat"
      title={t("mobile.chat.title", "Chat rooms 💬")}
      subtitle={subtitle}
      controls={controls}
      data={list.isPending ? [] : rows}
      keyExtractor={(r) => r.key}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.md }}>
            <GroupHeading label={item.label} count={item.count} color={a.text} />
          </View>
        ) : (
          <RoomCard room={item.room} onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: item.room.slug } })} />
        )
      }
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : isFiltered ? (
          <EmptyState
            emoji="🔎"
            title={search.trim() ? t("mobile.chat.nothingFor", "Nothing for “{query}”", { query: search.trim() }) : t("mobile.chat.noRoomsMatch", "No rooms match")}
            message={t("mobile.chat.noMatchHint", "Try another word or clear the filters.")}
            color={a.color}
            actionLabel={t("mobile.chat.clearFilters", "Clear filters")}
            onAction={clear}
          />
        ) : (
          <EmptyState
            emoji="💬"
            title={t("mobile.chat.noRoomsYet", "No rooms yet")}
            message={t("mobile.chat.noRoomsYetHint", "Rooms are opened by the World We Care team. Check back soon — or say hi in the community feed meanwhile.")}
            color={a.color}
          />
        )
      }
    />
  );
}
