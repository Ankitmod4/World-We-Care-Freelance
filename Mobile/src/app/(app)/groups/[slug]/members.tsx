/**
 * A group's members: owner and moderators first, then by join date. Search
 * by name; tap a member to open their profile.
 *
 * The owner (and moderators, for plain members) can remove someone. That
 * takes them out of the group and its chat, takes out every petition they
 * posted in it (backed ones too), and keeps them from rejoining until let
 * back in from the "Removed" list (server: lib/groups.ts, rule 7).
 */
import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "@/features/auth";
import { useGroup, useGroupMembers, useManageMember } from "@/features/groups";
import { InboxRow, RowDivider } from "@/features/messages";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { Button, EmptyState, ErrorView, GroupHeading, PageList, SearchField, SkeletonRow } from "@/ui";
import type { Groups as G } from "@/types/api-types";

type Row =
  | { kind: "heading"; key: string; label: string; count?: number }
  | { kind: "member"; key: string; m: G.Member; last: boolean }
  | { kind: "removed"; key: string; r: G.RemovedMember; last: boolean };

export default function GroupMembersScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing } = useTheme();
  const t = useT();
  const me = useSession((s) => s.user);
  const group = useGroup(slug);
  const list = useGroupMembers(slug);
  const { remove, restore } = useManageMember(slug);
  const [q, setQ] = useState("");

  const roleLine = (m: G.Member) =>
    m.role === "OWNER"
      ? t("mobile.groups.roleOwner", "Started the group")
      : m.role === "MODERATOR"
        ? t("mobile.groups.roleModerator", "Moderator")
        : t("mobile.groups.joinedOn", "Joined {date}", { date: t.date(m.joinedAt, { day: "numeric", month: "short", year: "numeric" }) });

  const rows = useMemo<Row[]>(() => {
    const needle = q.trim().toLowerCase();
    const match = (name: string) => !needle || name.toLowerCase().includes(needle);
    const members = (list.data?.members ?? []).filter((m) => match(m.name));
    const removed = (list.data?.removed ?? []).filter((r) => match(r.name));
    const out: Row[] = [];
    if (members.length) {
      out.push({ kind: "heading", key: "h-mem", label: t.plural("mobile.groups.memberCount", group.data?.memberCount ?? members.length, { one: "{count} member", other: "{count} members" }) });
      members.forEach((m, i) => out.push({ kind: "member", key: m.id, m, last: i === members.length - 1 }));
    }
    if (removed.length) {
      out.push({ kind: "heading", key: "h-rem", label: t("mobile.groups.removedHeading", "Removed"), count: removed.length });
      removed.forEach((r, i) => out.push({ kind: "removed", key: `rm-${r.id}`, r, last: i === removed.length - 1 }));
    }
    return out;
  }, [list.data, q, t, group.data?.memberCount]);

  const askRemove = async (m: G.Member) => {
    const ok = await confirmAction({
      title: t("mobile.groups.removeTitle", "Remove {name}?", { name: m.name }),
      message: t(
        "mobile.groups.removeMessage",
        "They leave the group and its chat. Every petition they posted here is taken out too, including ones the group supports. They can't join again unless you let them back in.",
      ),
      confirmText: t("mobile.groups.remove", "Remove"),
      destructive: true,
    });
    if (ok) remove.mutate({ id: m.id, name: m.name });
  };

  const askRestore = async (r: G.RemovedMember) => {
    const ok = await confirmAction({
      title: t("mobile.groups.letBackTitle", "Let {name} back in?", { name: r.name }),
      message: t("mobile.groups.letBackMessage", "They'll be able to join the group again. The petitions taken out with them stay out."),
      confirmText: t("mobile.groups.letBack", "Let back in"),
    });
    if (ok) restore.mutate({ id: r.id, name: r.name });
  };

  return (
    <PageList<Row>
      area="groups"
      title={t("mobile.groups.membersTitle", "Members")}
      subtitle={group.data?.name}
      intro={
        (list.data?.members.length ?? 0) > 8 ? (
          <SearchField value={q} onChangeText={setQ} label={t("mobile.groups.searchMembers", "Search members")} placeholder={t("mobile.groups.searchMembers", "Search members")} />
        ) : null
      }
      data={rows}
      keyExtractor={(x) => x.key}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.xxs }}>
            <GroupHeading label={item.label} count={item.count} />
          </View>
        ) : item.kind === "member" ? (
          <View>
            <InboxRow
              avatarName={item.m.name}
              avatarUri={item.m.avatar}
              title={item.m.id === me?.id ? t("mobile.groups.nameYou", "{name} (you)", { name: item.m.name }) : item.m.name}
              subtitle={roleLine(item.m)}
              onPress={() => router.push({ pathname: "/u/[id]", params: { id: item.m.id } })}
              accessibilityLabel={`${item.m.name}. ${roleLine(item.m)}`}
              accessibilityHint={t("mobile.groups.openProfile", "Opens their profile")}
              right={
                item.m.canRemove ? (
                  <Button
                    title={t("mobile.groups.remove", "Remove")}
                    size="sm"
                    variant="secondary"
                    disabled={remove.isPending}
                    accessibilityLabel={t("mobile.groups.removeA11y", "Remove {name} from the group", { name: item.m.name })}
                    onPress={() => void askRemove(item.m)}
                  />
                ) : undefined
              }
            />
            {item.last ? null : <RowDivider />}
          </View>
        ) : (
          <View>
            <InboxRow
              avatarName={item.r.name}
              avatarUri={null}
              title={item.r.name}
              subtitle={t("mobile.groups.removedOn", "Removed {date}", { date: t.date(item.r.removedAt, { day: "numeric", month: "short", year: "numeric" }) })}
              accessibilityLabel={`${item.r.name}. ${t("mobile.groups.removedHeading", "Removed")}`}
              right={
                <Button
                  title={t("mobile.groups.letBack", "Let back in")}
                  size="sm"
                  variant="secondary"
                  disabled={restore.isPending}
                  accessibilityLabel={t("mobile.groups.letBackA11y", "Let {name} join the group again", { name: item.r.name })}
                  onPress={() => void askRestore(item.r)}
                />
              }
            />
            {item.last ? null : <RowDivider />}
          </View>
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
        ) : (
          <EmptyState emoji="👥" title={q ? t("mobile.groups.noMemberMatch", "Nobody by that name") : t("mobile.groups.noMembers", "No members yet")} />
        )
      }
    />
  );
}
