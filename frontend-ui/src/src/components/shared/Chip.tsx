import type { ReactNode, CSSProperties } from 'react';
import styles from './Chip.module.css';
import { tint } from '../../lib/colors';

interface ChipProps {
  children: ReactNode;
  color?: string;
  style?: CSSProperties;
}

/**
 * Percent of the hue in a chip's text, the rest --text-main. 30 keeps WCAG
 * 4.5:1 on the 13 percent tint over every surface and theme (Chip.test.tsx).
 */
const TEXT_HUE = 30;

export function Chip({ children, color, style }: ChipProps) {
  const inlineStyle: CSSProperties = color
    ? { color: tint(color, TEXT_HUE, 'var(--text-main)'), background: tint(color, 13), ...style }
    : style ?? {};

  return (
    <span
      className={styles.chip}
      style={inlineStyle}
    >
      {children}
    </span>
  );
}
