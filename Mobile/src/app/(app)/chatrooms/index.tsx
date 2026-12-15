/**
 * Chat rooms — GET /api/user/chatrooms (?countryId=).
 * "Your rooms" first, then every other room under "Find your people"
 * (sorted by category: categorySort, then name), each with a Join button.
 * The search button opens search + tier / country filters (on the device; the API has no other filters).
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { RoomCard, useChatRooms, useTierStyles } from "@/features/chat";
import { RowDivider } from "@/features/messages";
import { useCountryFilter } from "@/lib/country-filter";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, GroupHeading, IconButton, PageList, SearchField, SkeletonRow } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

type TierFilter = "" | M.ChatTier;
type Row = { kind: "heading"; key: string; label: string } | { kind: "room"; key: string; room: M.ChatRoomSummary; lastInGroup: boolean };

const TIERS: readonly M.ChatTier[] = ["PUBLIC", "SUPPORT", "CRISIS", "CAVALRY"];

function buildRows(rooms: M.ChatRoomSummary[], t: TFunction): Row[] {
  const rows: Row[] = [];
  const push = (label: string, key: string, list: M.ChatRoomSummary[]) => {
    if (!list.length) return;
    rows.push({ kind: "heading", key, label });
    list.forEach((r, i) => rows.push({ kind: "room", key: r.id, room: r, lastInGroup: i === list.length - 1 }));
  };
  push(t("mobile.chat.yourRooms", "Your rooms"), "h-mine", rooms.filter((r) => r.isMember));
  push(
    t("mobile.chat.findYourPeopleHeading", "Find your people"),
    "h-find",
    rooms.filter((r) => !r.isMember).sort((x, y) => x.categorySort - y.categorySort || (x.categoryName ?? "").localeCompare(y.categoryName ?? "") || x.name.localeCompare(y.name)),
  );
  return rows;
}

export default function ChatRooms() {
  const { spacing } = useTheme();
  const t = useT();
  const tiers = useTierStyles();
  const [countryId, setCountryId] = useCountryFilter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState<TierFilter>("");
  const list = useChatRooms(countryId);
  const rooms = useMemo(() => list.data ?? [], [list.data]);

  const counts = useMemo(() => {
    const c: Record<M.ChatTier, number> = { PUBLIC: 0, SUPPORT: 0, CRISIS: 0, CAVALRY: 0, GROUP: 0 };
    rooms.forEach((r) => (c[r.tier] += 1));
    return c;
  }, [rooms]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => (!tier || r.tier === tier) && (!q || r.name.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)));
  }, [rooms, search, tier]);
  const rows = useMemo(() => buildRows(filtered, t), [filtered, t]);
  const isFiltered = !!search.trim() || !!tier || !!countryId;

  const clear = () => {
    setSearch("");
    setTier("");
    setCountryId("");
  };

  // Filters stay open while one is set, so you can always see (and clear) it.
  const showFilters = searchOpen || isFiltered;
  const controls = showFilters ? (
    <View style={{ gap: spacing.md }}>
      <SearchField
        value={search}
        onChangeText={setSearch}
        label={t("mobile.chat.searchRooms", "Search rooms")}
        placeholder={t("mobile.chat.searchRoomsPlaceholder", "Search by name or topic")}
        returnKeyType="search"
        autoFocus={searchOpen && !search}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Chip label={t("mobile.chat.filterAll", "All")} active={!tier} count={rooms.length} onPress={() => setTier("")} />
        {TIERS.filter((k) => counts[k] > 0).map((k) => (
          <Chip key={k} label={tiers[k].label} active={tier === k} count={counts[k]} onPress={() => setTier(tier === k ? "" : k)} />
        ))}
        <CountryFilter value={countryId} onChange={setCountryId} />
      </View>
    </View>
  ) : undefined;

  return (
    <PageList<Row>
      area="chat"
      title={t("mobile.chat.title", "Chat rooms")}
      right={
        <IconButton
          icon={showFilters ? "close" : "search"}
          label={showFilters ? t("mobile.chat.closeSearch", "Close search and filters") : t("mobile.chat.searchRooms", "Search rooms")}
          tone="glass"
          selected={showFilters}
          onPress={() => {
            if (showFilters) {
              clear();
              setSearchOpen(false);
            } else setSearchOpen(true);
          }}
        />
      }
      controls={controls}
      data={list.isPending ? [] : rows}
      keyExtractor={(r) => r.key}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
      renderItem={({ item, index }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: index === 0 ? 0 : spacing.lg, paddingBottom: spacing.xxs }}>
            <GroupHeading label={item.label} />
          </View>
        ) : (
          <>
            <RoomCard room={item.room} onPress={() => router.push({ pathname: "/chatrooms/[slug]", params: { slug: item.room.slug } })} />
            {item.lastInGroup ? null : <RowDivider />}
          </>
        )
      }
      ListEmptyComponent={
        list.isPending ? (
          <View style={{ gap: spacing.sm }}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : isFiltered ? (
          <EmptyState
            emoji="🔎"
            title={search.trim() ? t("mobile.chat.nothingFor", "Nothing for “{query}”", { query: search.trim() }) : t("mobile.chat.noRoomsMatch", "No rooms match")}
            message={t("mobile.chat.noMatchHint", "Try another word or clear the filters.")}
            actionLabel={t("mobile.chat.clearFilters", "Clear filters")}
            onAction={clear}
          />
        ) : (
          <EmptyState
            emoji="💬"
            title={t("mobile.chat.noRoomsYet", "No rooms yet")}
            message={t("mobile.chat.noRoomsYetHint", "Rooms are opened by the World We Care team. Check back soon — or say hi in the community feed meanwhile.")}
          />
        )
      }
    />
  );
}
