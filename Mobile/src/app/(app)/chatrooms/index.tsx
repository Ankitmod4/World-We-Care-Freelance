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
import { useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, GroupHeading, LoadingView, PageList, SearchField } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type TierFilter = "" | M.ChatTier;
type Row = { kind: "heading"; key: string; label: string; count: number } | { kind: "room"; key: string; room: M.ChatRoomSummary };

const TIERS: readonly M.ChatTier[] = ["PUBLIC", "SUPPORT", "CRISIS", "CAVALRY"];

function buildRows(rooms: M.ChatRoomSummary[]): Row[] {
  const rows: Row[] = [];
  const mine = rooms.filter((r) => r.isMember);
  if (mine.length) {
    rows.push({ kind: "heading", key: "h-mine", label: "Your rooms", count: mine.length });
    mine.forEach((r) => rows.push({ kind: "room", key: r.id, room: r }));
  }
  const groups = new Map<string, { label: string; sort: number; rooms: M.ChatRoomSummary[] }>();
  rooms
    .filter((r) => !r.isMember)
    .forEach((r) => {
      const k = r.categoryId ?? "none";
      const g = groups.get(k) ?? { label: r.categoryName ?? (mine.length ? "More rooms" : "All rooms"), sort: r.categorySort, rooms: [] };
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
  const a = useArea("chat");
  const tiers = useTierStyles();
  const [countryId, setCountryId] = useState("");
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
  const rows = useMemo(() => buildRows(filtered), [filtered]);
  const joined = rooms.filter((r) => r.isMember).length;
  const unread = rooms.reduce((s, r) => s + (r.isMember ? r.unread : 0), 0);
  const isFiltered = !!search.trim() || !!tier;

  const clear = () => {
    setSearch("");
    setTier("");
  };

  const controls = (
    <View style={{ gap: spacing.md }}>
      <SearchField value={search} onChangeText={setSearch} label="Search rooms" placeholder="Search rooms by name or topic" returnKeyType="search" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Chip label="All" emoji="✨" color={a.color} activeColor={a.strong} textColor={a.text} active={!tier} count={rooms.length} onPress={() => setTier("")} />
        {TIERS.filter((t) => counts[t] > 0).map((t) => (
          <Chip key={t} label={tiers[t].label} emoji={tiers[t].emoji} color={tiers[t].color} active={tier === t} count={counts[t]} onPress={() => setTier(tier === t ? "" : t)} />
        ))}
        <CountryFilter value={countryId} onChange={setCountryId} />
      </View>
    </View>
  );

  const subtitle = list.data
    ? joined
      ? `You're in ${joined} room${joined === 1 ? "" : "s"}${unread ? ` · ${unread} new` : ""}`
      : "Find your people — talk it through together"
    : "Talk it through together";

  return (
    <PageList<Row>
      area="chat"
      title="Chat rooms 💬"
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
          <EmptyState emoji="🔎" title={search.trim() ? `Nothing for “${search.trim()}”` : "No rooms match"} message="Try another word or clear the filters." color={a.color} actionLabel="Clear filters" onAction={clear} />
        ) : (
          <EmptyState emoji="💬" title="No rooms yet" message="Rooms are opened by the World We Care team. Check back soon — or say hi in the community feed meanwhile." color={a.color} />
        )
      }
    />
  );
}
