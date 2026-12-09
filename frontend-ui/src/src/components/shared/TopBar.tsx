import type { ReactNode, ChangeEvent, KeyboardEvent, Ref } from 'react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import styles from './TopBar.module.css';
import { Icon, Icons } from './Icon';
import { Kbd } from './Kbd';
import { Button, IconButton, Menu, Segmented } from '../ui';
import { SearchDropdown } from '../topbar/SearchDropdown';
import type { Destination } from '../shell/Sidebar';

export type TopBarKind = Destination | 'sync-review';
export type CalendarView = 'Month' | 'Week' | 'Day' | 'Agenda' | 'Year';

const VIEW_OPTIONS: { value: CalendarView; label: string; kbd: string }[] = [
  { value: 'Month',  label: 'Month',  kbd: '1' },
  { value: 'Week',   label: 'Week',   kbd: '2' },
  { value: 'Day',    label: 'Day',    kbd: '3' },
  { value: 'Year',   label: 'Year',   kbd: '4' },
  { value: 'Agenda', label: 'Agenda', kbd: '5' },
];

/** Complete: every route the Shell can render has a title here. */
const PAGE_TITLES: Record<TopBarKind, string> = {
  home:          'Home',
  calendar:      'Calendar',
  tasks:         'Tasks',
  focus:         'Focus',
  inbox:         'Inbox',
  courses:       'Courses',
  journal:       'Journal',
  settings:      'Settings',
  'sync-review': 'Sync review',
};

/** At or below this bar width the segmented view switcher becomes a menu. */
const VIEW_MENU_MAX = 900;

/** Content-box width of the element, or null until measured. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(entries => setWidth(entries[0]?.contentRect.width ?? null));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

const MIC_HINT = 'Ask AI by voice, for example "lunch Friday at 1pm"';

export interface TopBarProps {
  kind?: TopBarKind;
  dateLabel?: string;
  view?: CalendarView;
  onView?: (v: CalendarView) => void;
  onPrev?: () => void;
  onToday?: () => void;
  onNext?: () => void;
  /** Clicking the big date title (calendar only) — opens Jump to date. */
  onDateClick?: () => void;
  unread?: number;
  onBell?: () => void;
  /** The bell button element, so the notification popover can anchor to it. */
  bellRef?: Ref<HTMLButtonElement>;
  notifOpen?: boolean;
  onMic?: () => void;
  /** Voice capture in progress. */
  micActive?: boolean;
  semanticEnabled?: boolean;
  onSemanticToggle?: () => void;
  /** Rightmost cluster (SyncCenter, AccountAvatar). */
  right?: ReactNode;
}

/**
 * App top bar (DESIGN.md §4). Calendar route: big date title + Today +
 * chevrons + segmented view switcher. Every other route: page title. The
 * right cluster is the same everywhere.
 *
 * As the bar narrows (the 1280 and 960 windows) the segmented key hints go
 * first, then search folds to an icon that opens in place (both CSS container
 * queries), then the view switcher becomes a "Week" menu (measured here, so
 * only one switcher is ever in the DOM). The date title keeps a floor and
 * gives way last.
 */
export function TopBar({
  kind = 'calendar',
  dateLabel = '',
  view = 'Month',
  onView,
  onPrev,
  onToday,
  onNext,
  onDateClick,
  unread = 0,
  onBell,
  bellRef,
  notifOpen = false,
  onMic,
  micActive = false,
  semanticEnabled = false,
  onSemanticToggle,
  right,
}: TopBarProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const barWidth = useWidth(barRef);
  const viewAsMenu = barWidth !== null && barWidth <= VIEW_MENU_MAX;
  const [query, setQuery] = useState('');

  function handleSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { setQuery(''); searchRef.current?.blur(); }
  }

  function handleSearchChange(e: ChangeEvent<HTMLInputElement>) {
    setQuery(e.target.value);
  }

  const closeSearch = useCallback(() => { setQuery(''); searchRef.current?.blur(); }, []);

  const isCalendar = kind === 'calendar';

  return (
    <header ref={barRef} className={styles.bar}>
      {isCalendar ? (
        <div className={styles.calendarNav}>
          <button
            type="button"
            className={styles.dateTitle}
            onClick={onDateClick}
            aria-label={dateLabel ? `${dateLabel} — jump to date` : 'Jump to date'}
            title="Jump to date (G)"
          >
            <h1 className={styles.dateText}>{dateLabel || 'Calendar'}</h1>
            <Icon d={Icons.chevronDown} size={14} className={styles.dateChevron} />
          </button>

          <div className={styles.dateControls}>
            <Button variant="ghost" size="sm" onClick={onToday} title="Go to today (T)">Today</Button>
            <div className={styles.chevrons}>
              <IconButton icon={Icons.chevronLeft} label="Previous period" size="sm" onClick={onPrev} />
              <IconButton icon={Icons.chevronRight} label="Next period" size="sm" onClick={onNext} />
            </div>
          </div>

          {!viewAsMenu ? (
            <div className={styles.viewSwitcher}>
              <Segmented
                value={view}
                options={VIEW_OPTIONS}
                onChange={v => onView?.(v)}
                size="sm"
                aria-label="Calendar view"
              />
            </div>
          ) : (
            <Menu
              width={168}
              items={VIEW_OPTIONS.map(o => ({
                id: o.value,
                label: o.label,
                kbd: o.kbd,
                checked: o.value === view,
                onSelect: () => onView?.(o.value),
              }))}
              trigger={({ toggle, ref, ...a }) => (
                <Button ref={ref} variant="ghost" size="sm" iconRight={Icons.chevronDown} onClick={toggle} aria-label={`Calendar view: ${view}`} {...a}>
                  {view}
                </Button>
              )}
            />
          )}
        </div>
      ) : (
        <h1 className={styles.pageTitle}>{PAGE_TITLES[kind] ?? 'LoomAssist'}</h1>
      )}

      <div className={styles.spacer} />

      {/* Search */}
      <label className={`${styles.searchWrap} loom-search-wrap`}>
        <Icon d={Icons.search} size={14} className={styles.searchIcon} />
        <input
          ref={searchRef}
          type="search"
          className={`${styles.searchInput} loom-search`}
          placeholder={semanticEnabled ? 'Semantic search…' : 'Search events, timelines…'}
          value={query}
          onChange={handleSearchChange}
          onKeyDown={handleSearchKey}
          aria-label="Search"
          autoComplete="off"
          spellCheck={false}
        />
        {!query && <span className={styles.searchKbd}><Kbd small>/</Kbd></span>}
        {query.trim().length >= 2 && (
          <SearchDropdown query={query} semantic={semanticEnabled} onClose={closeSearch} />
        )}
      </label>

      {onSemanticToggle && (
        <IconButton
          icon={Icons.sparkles}
          label={semanticEnabled ? 'Semantic search on' : 'Semantic search'}
          active={semanticEnabled}
          onClick={onSemanticToggle}
        />
      )}

      {/* AI by voice: a microphone, since that is what it starts. */}
      {onMic && (
        <IconButton
          icon={micActive ? Icons.stop : Icons.mic}
          label={micActive ? 'Stop listening' : 'Ask AI by voice'}
          title={micActive ? 'Stop listening' : MIC_HINT}
          active={micActive}
          className={micActive ? styles.micActive : undefined}
          onClick={onMic}
        />
      )}

      {/* Bell */}
      <div className={styles.bellWrap}>
        <IconButton
          ref={bellRef}
          icon={Icons.bell}
          label="Notifications"
          active={notifOpen}
          onClick={onBell}
          aria-haspopup="dialog"
          aria-expanded={notifOpen}
        />
        {unread > 0 && (
          <span className={styles.badge} aria-label={`${unread} unread`}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </div>

      {right && <div className={styles.right}>{right}</div>}
    </header>
  );
}
