import type { ReactNode } from "react";
import styles from "./GlassScene.module.css";

type Props = {
  /** A photo or other artwork, such as <img alt="" src="..." />. */
  backdrop: ReactNode;
  children: ReactNode;
};

export function GlassScene({ backdrop, children }: Props) {
  return (
    <div className={styles.scene}>
      <div className={styles.backdrop}>{backdrop}</div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
