import { useTabBarSpace } from "@/navigation/GlassTabBar";
import { ComingSoon, Screen } from "@/ui";

/** Placeholder until the Messages page pass (Page 3). Spec: docs/features/messaging-live.md */
export default function MessagesScreen() {
  const tabSpace = useTabBarSpace();
  return (
    <Screen edges={[]} wash="brand" contentStyle={{ paddingBottom: tabSpace }}>
      <ComingSoon feature="Messages" doc="messaging-live.md" />
    </Screen>
  );
}
