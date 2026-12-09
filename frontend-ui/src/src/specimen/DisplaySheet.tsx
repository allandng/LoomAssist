import { useState } from 'react';
import {
  Avatar, Badge, Button, Card, CardBody, CardFooter, CardHeader, Chip, EmptyState, Icon, IconButton, Icons,
  PageHeader, ProgressBar, ProgressRing, Row, Section, Segmented, Select, Skeleton, Spinner, StatTile, Switch,
  Tabs, TLDot, Toolbar, ToolbarDivider, ToolbarSpacer, Tooltip, type BadgeTone,
} from '../components/ui';
import { TIMELINE_PALETTE } from '../lib/colors';
import s from './Specimen.module.css';

const [PHYSICS, CS107, ALGEBRA, HEALTH] = TIMELINE_PALETTE;

const AGENDA = [
  { title: 'Team standup', time: '09:00', color: CS107 },
  { title: 'Physics 201 lecture', time: '10:30', color: PHYSICS },
  { title: 'Linear algebra office hours', time: '13:15', color: ALGEBRA },
  { title: 'Gym', time: '17:45', color: HEALTH },
];

const TONES: { tone: BadgeTone; text: string }[] = [
  { tone: 'neutral', text: 'Draft' },
  { tone: 'accent', text: 'Lecture' },
  { tone: 'success', text: 'Graded' },
  { tone: 'warning', text: 'Due tomorrow' },
  { tone: 'error', text: 'Past due' },
  { tone: 'info', text: 'Synced' },
];

const GLYPHS = [Icons.calendar, Icons.tasks, Icons.focus, Icons.inbox, Icons.book, Icons.journal, Icons.bell, Icons.sync, Icons.clock, Icons.mapPin];

type View = 'month' | 'week' | 'day';
type Board = 'list' | 'board';
type Due = 'upcoming' | 'overdue' | 'graded';

export function DisplaySheet() {
  const [view, setView] = useState<View>('week');
  const [board, setBoard] = useState<Board>('list');
  const [due, setDue] = useState<Due>('upcoming');
  const [weekNumbers, setWeekNumbers] = useState(true);

  return (
    <div className={s.cols}>
      <section className={[s.block, s.span12].join(' ')} aria-label="PageHeader">
        <span className={s.label}>PageHeader with eyebrow, actions and tabs</span>
        <div className={s.stage}>
          <PageHeader
            eyebrow="Learn"
            title="Courses"
            description="Fall term, week 14 of 15. Four courses, nine assignments left."
            actions={<>
              <Button variant="ghost" icon={Icons.upload}>Import syllabus</Button>
              <Button variant="primary" icon={Icons.plus} kbd="N">New course</Button>
            </>}
          >
            <Tabs<Due>
              aria-label="Assignments"
              value={due}
              onChange={setDue}
              items={[
                { value: 'upcoming', label: 'Upcoming', count: 6 },
                { value: 'overdue', label: 'Overdue', count: 2 },
                { value: 'graded', label: 'Graded', count: 14 },
              ]}
            />
          </PageHeader>
        </div>
      </section>

      <section className={[s.block, s.span4].join(' ')} aria-label="Card">
        <span className={s.label}>Card with header, body and footer</span>
        <Card>
          <CardHeader
            title="This week"
            description="Dec 7 to Dec 13"
            icon={<Icon d={Icons.calendar} />}
            actions={<Button size="sm" variant="ghost">Open calendar</Button>}
          />
          <CardBody>
            <p className={s.cardText}>18 events, 6 h 40 m of focus, and two deadlines on Friday.</p>
          </CardBody>
          <CardFooter>
            <Button size="sm" variant="subtle">Dismiss</Button>
            <Button size="sm" variant="secondary">Plan the week</Button>
          </CardFooter>
        </Card>
      </section>

      <section className={[s.block, s.span4].join(' ')} aria-label="Card flush">
        <span className={s.label}>Card flush, a list edge to edge</span>
        <Card flush>
          <CardHeader title="Today" description="Wednesday, December 9" compact />
          <CardBody>
            {AGENDA.map(e => (
              <div key={e.title} className={s.listRow}>
                <TLDot color={e.color} />
                <span className={s.listTitle}>{e.title}</span>
                <span className={s.listTime}>{e.time}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </section>

      <section className={[s.block, s.span4].join(' ')} aria-label="Card elevated">
        <span className={s.label}>Card elevated</span>
        <Card elevated>
          <CardHeader title="Weekly review" description="Ready for Dec 1 to Dec 7" compact actions={<Badge tone="accent" size="sm">New</Badge>} />
          <CardBody>
            <p className={s.cardText}>You kept 11 of 12 planned focus blocks. Mornings went best.</p>
          </CardBody>
        </Card>
      </section>

      <section className={[s.block, s.span12].join(' ')} aria-label="StatTile">
        <span className={s.label}>StatTile</span>
        <div className={s.stats}>
          <StatTile label="Events this week" value="18" sub="5 more than last week" icon={Icons.calendar} />
          <StatTile label="Focus time" value="6h 40m" sub="4 sessions" tone="accent" icon={Icons.timer} />
          <StatTile label="Overdue" value="2" sub="Problem set 4, lab report" tone="warning" icon={Icons.flag} />
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Toolbar">
        <span className={s.label}>Toolbar with Segmented, divider and spacer</span>
        <Toolbar>
          <Segmented<View>
            aria-label="Calendar view"
            value={view}
            onChange={setView}
            options={[
              { value: 'month', label: 'Month', kbd: 'M' },
              { value: 'week', label: 'Week', kbd: 'W' },
              { value: 'day', label: 'Day', kbd: 'D' },
            ]}
          />
          <ToolbarDivider />
          <IconButton icon={Icons.chevronLeft} label="Previous week" size="sm" />
          <Button size="sm">Today</Button>
          <IconButton icon={Icons.chevronRight} label="Next week" size="sm" />
          <ToolbarSpacer />
          <Segmented<Board>
            aria-label="Task layout"
            size="sm"
            value={board}
            onChange={setBoard}
            options={[
              { value: 'list', label: 'List', icon: Icons.list, iconOnly: true },
              { value: 'board', label: 'Board', icon: Icons.kanban, iconOnly: true },
            ]}
          />
        </Toolbar>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Row">
        <span className={s.label}>Row, the settings row</span>
        <div>
          <Row label="Show week numbers" description="Adds the ISO week to the month and week views." icon={Icons.hash}>
            <Switch checked={weekNumbers} onChange={setWeekNumbers} label={weekNumbers ? 'On' : 'Off'} />
          </Row>
          <Row label="Default view" description="The calendar opens on this view." icon={Icons.calendar} divider={false}>
            <Select size="sm" aria-label="Default view" defaultValue="week">
              <option value="month">Month</option>
              <option value="week">Week</option>
              <option value="day">Day</option>
            </Select>
          </Row>
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Section">
        <span className={s.label}>Section, then Section small</span>
        <Section title="Assignments" description="Due in the next 7 days" actions={<Button size="sm" variant="subtle">See all</Button>}>
          <div className={s.row}>
            <Badge tone="warning" dot>Problem set 4, Friday</Badge>
            <Badge tone="neutral" dot>Lab report, Monday</Badge>
          </div>
        </Section>
        <Section small title="Timelines">
          <div className={s.row}>
            <TLDot color={PHYSICS} /><span className={s.cardText}>Physics 201</span>
            <TLDot color={CS107} size={10} /><span className={s.cardText}>CS107</span>
          </div>
        </Section>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="EmptyState">
        <span className={s.label}>EmptyState, then compact</span>
        <div className={s.cols}>
          <div className={[s.stage, s.span7].join(' ')}>
            <EmptyState
              icon={Icons.tasks}
              title="No tasks yet"
              description="Add a task, or turn an inbox item into one."
              action={{ label: 'New task', onClick: () => {}, icon: Icons.plus, kbd: 'T' }}
              secondary={{ label: 'Open inbox', onClick: () => {} }}
            />
          </div>
          <div className={[s.stage, s.span5].join(' ')}>
            <EmptyState compact icon={Icons.inbox} title="Inbox is clear" description="Captured notes land here." action={{ label: 'Capture', onClick: () => {} }} actionVariant="secondary" />
          </div>
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Badge">
        <span className={s.label}>Badge in every tone, dot, outline, color, sm and icon</span>
        <div className={s.row}>
          {TONES.map(({ tone, text }) => <Badge key={tone} tone={tone}>{text}</Badge>)}
        </div>
        <div className={s.row}>
          {TONES.map(({ tone, text }) => <Badge key={tone} tone={tone} dot outline>{text}</Badge>)}
        </div>
        <div className={s.row}>
          <Badge color={HEALTH}>Health</Badge>
          <Badge color={ALGEBRA} outline>Linear algebra</Badge>
          <Badge size="sm">Today</Badge>
          <Badge tone="accent" icon={Icons.sparkles}>Suggested</Badge>
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Avatar, Chip, TLDot and Icon">
        <span className={s.label}>Avatar, Chip, TLDot, Icon and Tooltip</span>
        <div className={s.row}>
          <Avatar name="Maya Chen" size={20} />
          <Avatar name="Sam Ortiz" />
          <Avatar name="Priya Nair" size={36} />
          <Avatar />
          <Chip>Midterm</Chip>
          <Chip color={CS107}>CS107</Chip>
          <TLDot color={PHYSICS} />
          <TLDot color={HEALTH} size={12} />
          <Tooltip content="Snooze to tomorrow, 9:00 AM">
            <IconButton icon={Icons.alarm} label="Snooze" variant="ghost" />
          </Tooltip>
        </div>
        <div className={s.glyphs}>
          {GLYPHS.map((d, i) => <Icon key={i} d={d} size={i % 2 ? 18 : 16} />)}
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Progress and loading">
        <span className={s.label}>ProgressRing, ProgressBar, Spinner and Skeleton</span>
        <div className={s.row}>
          <ProgressRing value={0.62} size={72} stroke={6} aria-label="Focus goal">
            <span className={s.ringValue}>62%</span>
          </ProgressRing>
          <ProgressRing value={0.25} size={40} stroke={4} color="var(--success)" aria-label="Reading">
            <Icon d={Icons.book} size={14} />
          </ProgressRing>
          <Spinner />
          <Spinner size={24} />
        </div>
        <ProgressBar value={0.4} aria-label="Problem set 4" />
        <ProgressBar value={0.85} color="var(--success)" height={4} aria-label="Reading list" />
        <div className={s.stack}>
          <Skeleton width="70%" />
          <Skeleton width="45%" height={10} />
          <Skeleton width={120} height={28} />
        </div>
      </section>
    </div>
  );
}
