/**
 * C10 · TabBar data, pure – no React. Route names of src/app/(tabs) → TabId,
 * the visible items and their TalkBack labels.
 */
import { strings } from "@/strings";
import type { IconName, TabBarItem, TabId } from "@/types/components";

/** C10 order. `name` = Expo Router route name in src/app/(tabs). */
export const TAB_ROUTES = [
  { name: "index", id: "plan", title: "Plan", icon: "plan" },
  { name: "map", id: "map", title: "Mapa", icon: "map" },
  { name: "crew", id: "crew", title: "Ekipa", icon: "crew" },
  { name: "tent", id: "tent", title: "Namiot", icon: "tent" },
  { name: "return", id: "return", title: "Powrót", icon: "return" },
] as const satisfies readonly { name: string; id: TabId; title: string; icon: IconName }[];

export type TabRouteName = (typeof TAB_ROUTES)[number]["name"];

export function tabIdForRoute(routeName: string): TabId | null {
  return TAB_ROUTES.find((route) => route.name === routeName)?.id ?? null;
}

/**
 * The five tabs. Crew gets the dashed „queued” badge while messages wait.
 * TODO(#84/#85): tone "count" for unread crew messages once the unread counter exists.
 */
export function buildTabBarItems(queuedCount: number): readonly TabBarItem[] {
  return TAB_ROUTES.map(({ id, title, icon }) =>
    id === "crew" && queuedCount > 0
      ? { id, label: title, icon, badge: { value: queuedCount, tone: "queued" as const } }
      : { id, label: title, icon },
  );
}

/** „Ekipa, 3 z 5” or „Ekipa, 2 wiadomości w kolejce, 3 z 5”. `index` is 0-based. */
export function tabAccessibilityLabel(item: TabBarItem, index: number, total: number): string {
  const position = index + 1;
  const badge = item.badge;
  if (badge?.tone === "queued" && badge.value > 0) {
    return strings.tabs.queued(item.label, badge.value, position, total);
  }
  return strings.tabs.tab(item.label, position, total);
}
