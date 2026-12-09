import { useLayoutEffect, useRef, useState } from 'react';
import { Button, Checkbox, Icons, Menu, Popover, confirm, prompt, type MenuEntry } from '../components/ui';
import { TIMELINE_PALETTE } from '../lib/colors';
import { modKey } from '../lib/platform';
import s from './Specimen.module.css';
import type { OpenSurface } from './sheets';

const EVENT_ACTIONS: MenuEntry[] = [
  { heading: 'Physics 201 lecture' },
  { id: 'edit', label: 'Edit event', icon: Icons.pencil, kbd: 'E' },
  { id: 'duplicate', label: 'Duplicate', icon: Icons.copy, kbd: `${modKey}+D` },
  { id: 'snooze', label: 'Snooze to tomorrow', icon: Icons.alarm },
  { id: 'remind', label: 'Remind me 15 minutes before', icon: Icons.bell, checked: true },
  { id: 'task', label: 'Add to task board', icon: Icons.tasks, disabled: true },
  { separator: true },
  { id: 'delete', label: 'Delete event', icon: Icons.trash, kbd: 'Del', danger: true },
];

const FILTERS = [
  { name: 'Physics 201', color: TIMELINE_PALETTE[0], on: true },
  { name: 'CS107', color: TIMELINE_PALETTE[1], on: true },
  { name: 'Linear algebra', color: TIMELINE_PALETTE[2], on: false },
  { name: 'Gym', color: TIMELINE_PALETTE[3], on: true },
];

export function OverlaysSheet({ open }: { open: OpenSurface | null }) {
  const menuWrap = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(open === 'popover');

  // Menu keeps its open state inside, so open it the way a user does, once;
  // the ref keeps StrictMode's second run from closing it again. Menu closes
  // on any resize, and headless Chrome resizes the viewport just before it
  // takes a screenshot, after timers stop. So while the menu is open, a
  // capture listener holds the resize back from Menu's own listener.
  const autoOpened = useRef(false);
  useLayoutEffect(() => {
    if (open !== 'menu') return;
    const trigger = () => menuWrap.current?.querySelector('button');
    if (!autoOpened.current) {
      autoOpened.current = true;
      trigger()?.click();
    }
    const keepOpen = (e: Event) => {
      if (trigger()?.getAttribute('aria-expanded') === 'true') e.stopImmediatePropagation();
    };
    window.addEventListener('resize', keepOpen, true);
    return () => window.removeEventListener('resize', keepOpen, true);
  }, [open]);

  return (
    <div className={s.cols}>
      <section className={[s.block, s.span4].join(' ')} aria-label="Menu">
        <span className={s.label}>Menu with a heading, icons, key hints, a check, a disabled item, a separator and a danger item</span>
        <div ref={menuWrap} className={s.row}>
          <Menu
            items={EVENT_ACTIONS}
            width={260}
            trigger={({ toggle, ref, 'aria-haspopup': haspopup, 'aria-expanded': expanded }) => (
              <Button ref={ref} onClick={toggle} iconRight={Icons.chevronDown} aria-haspopup={haspopup} aria-expanded={expanded}>
                Event actions
              </Button>
            )}
          />
        </div>
      </section>

      <section className={[s.block, s.span4].join(' ')} aria-label="Popover">
        <span className={s.label}>Popover, an anchored panel</span>
        <div className={s.row}>
          <Button ref={setAnchor} icon={Icons.filter} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(o => !o)}>Filter timelines</Button>
        </div>
        <Popover open={filtersOpen} onClose={() => setFiltersOpen(false)} anchor={anchor} width={280} label="Filter timelines">
          <div className={s.popoverBody}>
            <span className={s.label}>Show events from</span>
            {FILTERS.map(f => <Checkbox key={f.name} color={f.color} label={f.name} defaultChecked={f.on} />)}
            <div className={s.popoverFoot}>
              <Button size="sm" variant="subtle" onClick={() => setFiltersOpen(false)}>Reset</Button>
              <Button size="sm" variant="primary" onClick={() => setFiltersOpen(false)}>Apply</Button>
            </div>
          </div>
        </Popover>
      </section>

      <section className={[s.block, s.span4].join(' ')} aria-label="Dialogs">
        <span className={s.label}>confirm() and prompt(), drawn by the real DialogHost</span>
        <div className={s.row}>
          <Button
            variant="danger"
            icon={Icons.trash}
            onClick={() => void confirm({
              title: 'Delete the Physics 201 timeline?',
              description: 'Its 24 events leave the calendar. Tasks linked to them stay on the task board.',
              destructive: true,
              confirmLabel: 'Delete timeline',
            })}
          >
            Delete timeline
          </Button>
          <Button
            onClick={() => void confirm({
              title: 'Clear 14 completed tasks?',
              description: 'They leave the task board. Your calendar does not change.',
              icon: Icons.archive,
              confirmLabel: 'Clear tasks',
            })}
          >
            Clear completed
          </Button>
          <Button
            variant="ghost"
            icon={Icons.pencil}
            onClick={() => void prompt({
              title: 'Rename timeline',
              label: 'Name',
              defaultValue: 'Physics 201',
              confirmLabel: 'Rename',
              validate: value => (value.trim() ? null : 'Give the timeline a name.'),
            })}
          >
            Rename timeline
          </Button>
        </div>
      </section>
    </div>
  );
}
