import type { Metadata } from "next";
import { Pane } from "@/components/compare/Pane";

/** One side of /compare, shown in a frame there. Not a page of its own. */
export const metadata: Metadata = {
  title: "One side of the comparison",
  robots: { index: false, follow: false },
};

export default function ComparePanePage() {
  return <Pane />;
}
