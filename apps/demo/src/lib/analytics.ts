import { track, type BeforeSendEvent } from "@vercel/analytics";

export const analyticsEnabled =
  process.env.NEXT_PUBLIC_VERCEL_ENV === "production";

/** The page inside the two frames on /compare. */
const COMPARE_PANE = "/compare/pane";

export function redactAnalyticsUrl(event: BeforeSendEvent) {
  const url = new URL(event.url);
  // The two frames inside /compare are not visits.
  if (url.pathname === COMPARE_PANE) return null;
  url.searchParams.delete("config");
  url.hash = "";
  return { ...event, url: url.toString() };
}

export type GuideCopy = "line" | "look" | "agent" | "link" | "jsx";

type DemoEvent =
  | { name: "install_command_copied" }
  | { name: "playground_code_copied"; properties: { format: "jsx" | "json" } }
  | { name: "guide_copied"; properties: { format: GuideCopy } }
  | {
      name: "resource_link_clicked";
      properties: { destination: "github" | "documentation" | "npm" };
    };

export function trackDemoEvent(event: DemoEvent) {
  if (!analyticsEnabled) return;
  track(event.name, "properties" in event ? event.properties : undefined);
}
