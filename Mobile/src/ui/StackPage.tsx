import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";

interface StackState {
  routes: readonly { key: string }[];
}

interface StackNavigation {
  addListener: (event: "state", run: (e: { data: { state: StackState } }) => void) => () => void;
}

/**
 * A page in a stack. Pages stay in place under the open one (see page-transition),
 * so those further down stop drawing. The first page never does: "close all" lands on it.
 */
export function StackPage({ navigation, routeKey, children }: { navigation: StackNavigation; routeKey: string; children: ReactNode }) {
  const [buried, setBuried] = useState(false);

  useEffect(
    () =>
      navigation.addListener("state", ({ data }) => {
        const { routes } = data.state;
        const i = routes.findIndex((r) => r.key === routeKey);
        setBuried(i > 0 && i < routes.length - 2);
      }),
    [navigation, routeKey],
  );

  return <View style={{ flex: 1, opacity: buried ? 0 : 1 }}>{children}</View>;
}
