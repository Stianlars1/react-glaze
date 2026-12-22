import { GlassNavbar } from "../GlassNavbar";

const items = [
  { href: "/guides", label: "Guides" },
  { href: "/components", label: "Studio" },
  { href: "/showcase", label: "Showcase" },
];

export function NavbarExample() {
  return <GlassNavbar label="Example" items={items} current="/guides" />;
}
