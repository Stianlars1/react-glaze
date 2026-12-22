import { GlassNavbar } from "../GlassNavbar";
import type { Look } from "../looks";

const items = [
  { href: "/", label: "Home" },
  { href: "/guides", label: "Guides" },
  { href: "/components", label: "Studio" },
];

export function NavbarExample({ look }: { look?: Look }) {
  return (
    <GlassNavbar look={look} label="Example" items={items} current="/guides" />
  );
}
