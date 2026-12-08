import {
  BottomTabBar,
  Tabs,
  type BottomTabBarProps,
} from "expo-router/js-tabs";
import { View } from "react-native";

import { ConnectionBar } from "@/components/ConnectionBar";
import { useConnectionBar, useLineupLoader } from "@/hooks/useConnectionBar";
import { strings } from "@/strings";
import { useTheme } from "@/theme/ThemeProvider";

/** C10 order; label „Ekipa, 3 z 5” – TalkBack adds the role word (role „tab”). */
const TABS = [
  { name: "index", title: "Plan" },
  { name: "map", title: "Mapa" },
  { name: "crew", title: "Ekipa" },
  { name: "tent", title: "Namiot" },
  { name: "return", title: "Powrót" },
] as const;

function TabBarWithConnection(props: BottomTabBarProps) {
  const { theme } = useTheme();
  const bar = useConnectionBar();
  return (
    <View style={{ backgroundColor: theme.colors.background }}>
      <ConnectionBar {...bar} />
      {/* C10: the tabs (role „tab” + selected from React Navigation) sit in a „Główna nawigacja” tablist. */}
      <View accessibilityRole="tablist" accessibilityLabel={strings.tabs.navigation}>
        <BottomTabBar {...props} />
      </View>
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
      {TABS.map((tab, index) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.title, tabBarAccessibilityLabel: strings.tabs.tab(tab.title, index + 1, TABS.length) }}
        />
      ))}
    </Tabs>
  );
}
