import styles from './CalendarSidebar.module.css';
import { Button, Icons, Menu } from '../ui';

interface ImportShareMenuProps {
  onImportICS: () => void;
  onScanSyllabus: () => void;
  onAvailability: () => void;
}

/**
 * The calendar panel's footer: one "Import and share" row whose menu holds
 * the three occasional actions, so they no longer take three rows in two
 * button styles.
 */
export function ImportShareMenu({ onImportICS, onScanSyllabus, onAvailability }: ImportShareMenuProps) {
  return (
    <Menu
      side="top"
      align="start"
      width={240}
      trigger={({ open, toggle, ref, ...a }) => (
        <Button
          ref={ref}
          size="sm"
          variant="ghost"
          icon={Icons.upload}
          iconRight={open ? Icons.chevronDown : Icons.chevronUp}
          className={styles.footerBtn}
          onClick={toggle}
          {...a}
        >
          Import and share
        </Button>
      )}
      items={[
        { id: 'ics', label: 'Import an .ics file', icon: Icons.upload, onSelect: onImportICS },
        { id: 'syllabus', label: 'Scan a syllabus', icon: Icons.doc, onSelect: onScanSyllabus },
        { id: 'availability', label: 'Share availability', icon: Icons.mail, onSelect: onAvailability },
      ]}
    />
  );
}
