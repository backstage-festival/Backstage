import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";
import { useMemo } from "react";
import { View } from "react-native";

import { ConnectionBar } from "@/components/ConnectionBar";
import { TabBar } from "@/components/TabBar";
import { buildTabBarItems, TAB_ROUTES, tabIdForRoute } from "@/components/tabBarItems";
import { useConnectionBar, useLineupLoader } from "@/hooks/useConnectionBar";
import { selectQueuedCount, useMessageStore } from "@/store";
import { useTheme } from "@/theme/ThemeProvider";
import type { TabId } from "@/types/components";

/** Adapter: React Navigation tab state → C10 TabBar, with ConnectionBar (C03) right above it. */
function TabBarWithConnection({ state, navigation }: BottomTabBarProps) {
  const { theme } = useTheme();
  const bar = useConnectionBar();
  // Queued + stale; the count does not depend on the clock, so no `now` tick here.
  const queuedCount = useMessageStore((s) => selectQueuedCount(s));
  const items = useMemo(() => buildTabBarItems(queuedCount), [queuedCount]);

  const focusedRoute = state.routes[state.index];
  // Every (tabs) route is in TAB_ROUTES; „plan” only guards a route added without a tab.
  const active: TabId = (focusedRoute && tabIdForRoute(focusedRoute.name)) ?? "plan";

  const onSelect = (id: TabId) => {
    const route = state.routes.find((r) => tabIdForRoute(r.name) === id);
    if (!route) return;
    const focused = route.key === focusedRoute?.key;
    // tabPress stays: the tent stack pops back to its list on a second tap.
    const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      navigation.navigate(route.name, route.params);
    }
  };

  return (
    <View style={{ backgroundColor: theme.colors.background }}>
      <ConnectionBar {...bar} />
      <TabBar items={items} active={active} onSelect={onSelect} />
    </View>
  );
}

export default function TabsLayout() {
  useLineupLoader();
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <TabBarWithConnection {...props} />}
      screenOptions={{ headerShown: false, animation: "none" }}
    >
      {TAB_ROUTES.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
