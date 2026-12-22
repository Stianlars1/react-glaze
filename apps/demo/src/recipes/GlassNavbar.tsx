import { LiquidGlass } from "react-glaze";
import styles from "./GlassNavbar.module.css";

type Props = {
  label: string;
  items: readonly { href: string; label: string }[];
  /** The href of the current page. */
  current: string;
};

export function GlassNavbar({ label, items, current }: Props) {
  return (
    <nav aria-label={label} className={styles.nav}>
      <LiquidGlass
        preset="frosted"
        transmission={0.4}
        shape="pill"
        className={styles.pill}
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
