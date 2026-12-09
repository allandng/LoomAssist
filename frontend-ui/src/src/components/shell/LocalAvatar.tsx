import { Icon, Icons } from '../shared/Icon';
import styles from './LocalAvatar.module.css';

/** Avatar circle for local mode: a person glyph, since there is no name to show. */
export function LocalAvatar({ size }: { size: number }) {
  return (
    <span className={styles.avatar} style={{ width: size, height: size }} aria-hidden="true">
      <Icon d={Icons.user} size={Math.round(size * 0.55)} />
    </span>
  );
}
