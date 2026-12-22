"use client";
import { LiquidGlass } from "react-glaze";
import styles from "./GlassSwitch.module.css";
import { LOOKS, type Look } from "./looks";

type Props = {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  look?: Look;
};

export function GlassSwitch({
  label,
  checked,
  onCheckedChange,
  disabled,
  look = LOOKS.daylight,
}: Props) {
  return (
    <label className={styles.row} style={look.colors}>
      {label}
      <span className={styles.switch}>
        {/* The native checkbox is the track. It owns keyboard and form behavior. */}
        <input
          type="checkbox"
          role="switch"
          className={styles.input}
          checked={checked}
          disabled={disabled}
          onChange={(event) => onCheckedChange(event.target.checked)}
        />
        <LiquidGlass
          as="span"
          preset="slider-study"
          enabled={look.glass.enabled}
          className={styles.thumb}
          aria-hidden="true"
        >
          <span className={styles.cover} />
        </LiquidGlass>
      </span>
    </label>
  );
}
