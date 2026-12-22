import type { Report } from "./report";
import type { Backdrop, Position, Side } from "./state";

export type ToPane =
  | { type: "show"; side: Side; backdrop: Backdrop; position: Position }
  | { type: "lose" };
export type FromPane =
  | { type: "hello" }
  | { type: "move"; position: Position }
  /** Steps from the arrow keys. The parent adds them, so fast ones all count. */
  | { type: "nudge"; by: Position }
  | { type: "report"; report: Report };

/** Both frames are this site's own pages. Everything else is ignored. */
export function listen<T>(
  source: () => Window | null | undefined,
  handle: (message: T) => void,
) {
  const receive = (event: MessageEvent) => {
    if (event.origin === location.origin && event.source === source())
      handle(event.data as T);
  };
  addEventListener("message", receive);
  return () => removeEventListener("message", receive);
}
