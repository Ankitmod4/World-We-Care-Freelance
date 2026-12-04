import { router, type Href } from "expo-router";

const TABS: ReadonlySet<string> = new Set(["/", "/discover", "/messages", "/notifications", "/profile"]);

/** Go to a tab from anywhere: close whatever is stacked over the tabs, then switch. */
export function goToTab(href: Href & string) {
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href);
}

/** Pick a place in the menu: tabs are switched to, anything else takes the menu's place. */
export function goFromMenu(href: Href & string) {
  if (TABS.has(href)) goToTab(href);
  else router.replace(href);
}
