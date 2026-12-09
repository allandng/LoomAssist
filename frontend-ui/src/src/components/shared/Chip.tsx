import type { ReactNode, CSSProperties } from 'react';
import styles from './Chip.module.css';
import { tint } from '../../lib/colors';

interface ChipProps {
  children: ReactNode;
  color?: string;
  style?: CSSProperties;
}

/**
 * Percent of the hue in a colored chip's text; the rest is --text-main. The
 * hue alone fails 4.5:1 on its own tint in light mode. At 30 the text keeps
 * 4.5:1 on the 13 percent tint over every surface, in every theme, for any
 * picked color, not only the presets (Chip.test.tsx).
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
