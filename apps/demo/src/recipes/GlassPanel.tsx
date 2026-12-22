import { useId, type ReactNode } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassPanel.module.css";

type Props = { title: string; children: ReactNode };

export function GlassPanel({ title, children }: Props) {
  const id = useId();
  return (
    <LiquidGlass
      as="section"
      preset="frosted"
      transmission={0.4}
      shape="rounded"
      radius={28}
      aria-labelledby={id}
      className={styles.panel}
    >
      <h3 id={id} className={styles.title}>
        {title}
      </h3>
      {children}
    </LiquidGlass>
  );
}
