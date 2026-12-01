import { useTabBarSpace } from "@/navigation/GlassTabBar";
import { ComingSoon, Screen } from "@/ui";

/** Placeholder until the Alerts page pass (Page 4). Spec: docs/features/account.md → Notifications */
export default function NotificationsScreen() {
  const tabSpace = useTabBarSpace();
  return (
    <Screen edges={[]} wash="tint" contentStyle={{ paddingBottom: tabSpace }}>
      <ComingSoon feature="Alerts" doc="account.md" />
    </Screen>
  );
}
