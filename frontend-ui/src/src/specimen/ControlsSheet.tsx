import { useState } from 'react';
import { Button, Checkbox, Field, IconButton, Icons, Input, Select, Switch, Textarea, type ButtonVariant } from '../components/ui';
import { TIMELINE_PALETTE } from '../lib/colors';
import s from './Specimen.module.css';

const VARIANTS: { variant: ButtonVariant; label: string }[] = [
  { variant: 'primary', label: 'New event' },
  { variant: 'secondary', label: 'Save draft' },
  { variant: 'ghost', label: 'Cancel' },
  { variant: 'subtle', label: 'Skip date' },
  { variant: 'danger', label: 'Delete' },
];
const SIZES = ['sm', 'md', 'lg'] as const;

const TIMELINES = (
  <>
    <option value="physics">Physics 201</option>
    <option value="cs107">CS107</option>
    <option value="personal">Personal</option>
  </>
);

export function ControlsSheet() {
  const [sync, setSync] = useState(true);
  const [weekNumbers, setWeekNumbers] = useState(false);
  const [reminders, setReminders] = useState(true);
  const [compact, setCompact] = useState(true);

  return (
    <div className={s.cols}>
      <div className={[s.stack, s.span5].join(' ')}>
        <section className={s.block} aria-label="Button variants and sizes">
          <span className={s.label}>Button, every variant at sm, md and lg</span>
          <div className={s.buttons}>
            {VARIANTS.flatMap(({ variant, label }) => [
              <span key={variant} className={s.token}>{variant}</span>,
              ...SIZES.map(size => <Button key={`${variant}-${size}`} variant={variant} size={size}>{label}</Button>),
            ])}
          </div>
        </section>

        <section className={s.block} aria-label="Button options">
          <span className={s.label}>Button with icon, iconRight, kbd, loading, disabled and block</span>
          <div className={s.row}>
            <Button variant="primary" icon={Icons.plus} kbd="N">New event</Button>
            <Button iconRight={Icons.chevronRight}>Next week</Button>
            <Button variant="ghost" icon={Icons.download}>Export</Button>
          </div>
          <div className={s.row}>
            <Button variant="primary" loading>Saving</Button>
            <Button disabled>Sync now</Button>
            <Button variant="primary" disabled>Create event</Button>
          </div>
          <div className={s.narrow}>
            <Button variant="secondary" block icon={Icons.sparkles}>Find a free slot</Button>
          </div>
        </section>

        <section className={s.block} aria-label="IconButton">
          <span className={s.label}>IconButton at sm, md and lg, active, ghost and disabled</span>
          <div className={s.row}>
            <IconButton icon={Icons.chevronLeft} label="Previous week" size="sm" />
            <IconButton icon={Icons.chevronRight} label="Next week" />
            <IconButton icon={Icons.more} label="More actions" size="lg" />
            <IconButton icon={Icons.filter} label="Filter events" active />
            <IconButton icon={Icons.sidebar} label="Hide panel" variant="ghost" />
            <IconButton icon={Icons.trash} label="Delete event" disabled />
          </div>
        </section>
      </div>

      <div className={[s.stack, s.span4].join(' ')}>
        <section className={s.block} aria-label="Input">
          <span className={s.label}>Input: rest, with icon, sm, error and disabled</span>
          <Input placeholder="Event title" aria-label="Event title" />
          <Input icon={Icons.search} placeholder="Search events" aria-label="Search events" />
          <Input size="sm" defaultValue="Room 104, Hewlett" aria-label="Location" />
          <Input invalid defaultValue="25:00" aria-label="Start time" />
          <Input disabled defaultValue="Synced from Google Calendar" aria-label="Source" />
        </section>

        <section className={s.block} aria-label="Textarea and Select">
          <span className={s.label}>Textarea and Select at md and sm</span>
          <Textarea rows={2} aria-label="Notes" defaultValue="Bring the lab notebook. Chapter 7 problems 1 to 12." />
          <Select aria-label="Timeline" defaultValue="physics">{TIMELINES}</Select>
          <Select size="sm" aria-label="Timeline, small" defaultValue="cs107">{TIMELINES}</Select>
        </section>

        <section className={s.block} aria-label="Field">
          <span className={s.label}>Field with label and hint, with error, and inline</span>
          <Field label="Title" hint="Shown on the calendar and in reminders." htmlFor="spec-title">
            <Input id="spec-title" defaultValue="Office hours" />
          </Field>
          <Field label="End time" error="End time must be after 10:00 AM." htmlFor="spec-end">
            <Input id="spec-end" invalid defaultValue="9:30 AM" />
          </Field>
          <Field label="Week starts on" inline htmlFor="spec-week">
            <Select id="spec-week" size="sm" defaultValue="sun">
              <option value="sun">Sunday</option>
              <option value="mon">Monday</option>
            </Select>
          </Field>
        </section>
      </div>

      <div className={[s.stack, s.span3].join(' ')}>
        <section className={s.block} aria-label="Switch">
          <span className={s.label}>Switch: on, off, sm, with description, disabled</span>
          <Switch checked={reminders} onChange={setReminders} label="Reminders" />
          <Switch checked={weekNumbers} onChange={setWeekNumbers} label="Week numbers" />
          <Switch checked={compact} onChange={setCompact} size="sm" label="Compact rows" />
          <Switch checked={sync} onChange={setSync} label="Sync with Google Calendar" description="Pulls and pushes events every 5 minutes." />
          <Switch checked={false} onChange={() => {}} disabled label="Read my calendar aloud" description="Needs a voice on this computer." />
          <Switch checked onChange={() => {}} disabled label="Local mode" />
        </section>

        <section className={s.block} aria-label="Checkbox">
          <span className={s.label}>Checkbox: square, round, color, checked and not</span>
          <Checkbox label="Bring lab notebook" />
          <Checkbox label="Read chapter 7" defaultChecked />
          <Checkbox round label="Problem set 4" />
          <Checkbox round label="Email the TA" defaultChecked />
          <Checkbox color={TIMELINE_PALETTE[1]} label="CS107" defaultChecked />
          <Checkbox color={TIMELINE_PALETTE[2]} label="Linear algebra" />
          <Checkbox label="Archived timelines" disabled />
        </section>
      </div>
    </div>
  );
}
