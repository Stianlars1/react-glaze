import { LiquidGlass } from "react-glaze";
import styles from "./GlassNavbar.module.css";
import { LOOKS, type Look } from "./looks";

type Props = {
  label: string;
  items: readonly { href: string; label: string }[];
  /** The href of the current page. */
  current: string;
  look?: Look;
};

export function GlassNavbar({
  label,
  items,
  current,
  look = LOOKS.daylight,
}: Props) {
  return (
    <nav aria-label={label} className={styles.nav}>
      <LiquidGlass
        {...look.glass}
        shape="pill"
        className={styles.pill}
        style={look.colors}
      >
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.href === current ? "page" : undefined}
            className={styles.item}
          >
            {item.label}
          </a>
        ))}
      </LiquidGlass>
    </nav>
  );
}
