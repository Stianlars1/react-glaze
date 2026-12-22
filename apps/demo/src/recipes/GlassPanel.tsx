import { useId, type ReactNode } from "react";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassPanel.module.css";
import { LOOKS, type Look } from "./looks";

type Props = { title: string; children: ReactNode; look?: Look };

export function GlassPanel({ title, children, look = LOOKS.daylight }: Props) {
  const id = useId();
  return (
    <LiquidGlass
      as="section"
      {...look.glass}
      shape="rounded"
      radius={28}
      aria-labelledby={id}
      className={styles.panel}
      style={look.colors}
    >
      <h3 id={id} className={styles.title}>
        {title}
      </h3>
      {children}
    </LiquidGlass>
  );
}
