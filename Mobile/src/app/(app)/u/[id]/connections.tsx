/** Inspired (followers) / inspirers (following) of a member (yours or someone else's), with a name search. */
import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useCompact, usePublicProfile } from "@/features/profile";
import { useFollow, useFollowers, useFollowing } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, ErrorView, LoadingView, PageList, SearchField, SegmentedControl, toast } from "@/ui";
import type { Account } from "@/types/api-types";

type Tab = "followers" | "following";

/** One person: avatar, name, a muted line, and Follow (Aurora) / Following (glass). */
const PersonLine = memo(function PersonLine({ user, followsYou }: { user: Account.AccountFollowListUser; followsYou: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  const follow = useFollow();
  const [on, setOn] = useState(user.isFollowing);
  useEffect(() => setOn(user.isFollowing), [user.isFollowing]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    follow.mutate(
      { userId: user.id, follow: next },
      {
        onError: (e) => {
          setOn(!next);
          toast(errorMessage(e), "error");
        },
      },
    );
  };

  const line = [user.bio?.split("\n")[0], followsYou ? t("mobile.social.followsYouLower", "inspired by you") : null].filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md - 1 }}>
      <Pressable
        onPress={() => router.push({ pathname: "/u/[id]", params: { id: user.id } })}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.social.profileA11y", "{name}'s profile", { name: user.displayName })}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={user.avatarUrl} name={user.displayName} size={42} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700" }}>{user.displayName}</AppText>
          {line ? (
            <AppText tone="muted" numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 18 }}>
              {line}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {user.isSelf ? null : (
        <Button
          title={on ? t("mobile.social.following", "Inspired") : t("mobile.social.follow", "Get inspired")}
          variant={on ? "secondary" : "aurora"}
          size="sm"
          disabled={follow.isPending}
          onPress={toggle}
          accessibilityLabel={on ? t("mobile.social.unfollowA11y", "Inspired by {name}. Tap to stop", { name: user.displayName }) : t("mobile.social.followA11y", "Get inspired by {name}", { name: user.displayName })}
          style={{ minWidth: 86 }}
        />
      )}
    </View>
  );
});

export default function ConnectionsScreen() {
  const { colors, scheme } = useTheme();
  const t = useT();
  const compact = useCompact();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = params.id ?? "";
  const [tab, setTab] = useState<Tab>(params.tab === "following" ? "following" : "followers");
  const [q, setQ] = useState("");
  const profile = usePublicProfile(id);
  const followers = useFollowers(id);
  const following = useFollowing(id);
  const list = tab === "followers" ? followers : following;
  const isSelf = profile.data?.isSelf ?? false;

  const p = profile.data?.profile;
  const needle = q.trim().toLowerCase();
  const data = useMemo(() => (list.data ?? []).filter((u) => !needle || u.displayName.toLowerCase().includes(needle)), [list.data, needle]);

  return (
    <PageList
      area="social"
      title={p?.displayName ?? t("mobile.social.people", "People")}
      back
      controls={
        <View style={{ gap: 14 }}>
          <SegmentedControl<Tab>
            options={[
              { value: "followers", label: p ? `${t("mobile.social.followers", "Inspired")} ${compact(p.followerCount)}` : t("mobile.social.followers", "Inspired") },
              { value: "following", label: p ? `${t("mobile.social.inspirersTab", "Inspirers")} ${compact(p.followingCount)}` : t("mobile.social.inspirersTab", "Inspirers") },
            ]}
            value={tab}
            onChange={setTab}
            color={colors.brand}
            accessibilityLabel={t("mobile.social.followersOrFollowing", "Inspired or inspirers")}
          />
          <SearchField
            value={q}
            onChangeText={setQ}
            label={tab === "followers" ? t("mobile.social.searchFollowers", "Search inspired") : t("mobile.social.searchFollowing", "Search inspirers")}
            placeholder={tab === "followers" ? t("mobile.social.searchFollowers", "Search inspired") : t("mobile.social.searchFollowing", "Search inspirers")}
          />
        </View>
      }
      data={data}
      keyExtractor={(u) => u.id}
      renderItem={({ item }) => <PersonLine user={item} followsYou={isSelf && tab === "followers"} />}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : needle ? (
          <EmptyState emoji="🔎" title={t("mobile.social.noMatchTitle", "Nobody by that name")} message={t("mobile.social.noMatchMessage", "Check the spelling, or clear the search.")} actionLabel={t("mobile.social.clearSearch", "Clear search")} onAction={() => setQ("")} />
        ) : (
          <EmptyState
            emoji={tab === "followers" ? "🌱" : "👣"}
            title={tab === "followers" ? t("mobile.social.noFollowers", "No one inspired yet") : t("mobile.social.noFollowing", "No inspirers yet")}
            message={tab === "followers" ? t("mobile.social.noFollowersMessage", "When people get inspired, they'll show up here.") : t("mobile.social.noFollowingMessage", "Find people in the members directory.")}
            actionLabel={isSelf ? t("mobile.social.findPeople", "Find people") : undefined}
            onAction={isSelf ? () => router.push("/members") : undefined}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
