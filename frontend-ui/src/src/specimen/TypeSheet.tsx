import type { ReactNode } from 'react';
import { Kbd, SectionLabel } from '../components/ui';
import { modKey } from '../lib/platform';
import s from './Specimen.module.css';
import { BODY_STEP, STEP_UP, TEXT_STEPS, tokenNames, tokenValue, v } from './tokens';

/**
 * The weight and leading the kit pairs most often with each step, counted
 * over every CSS module. A step not listed here is set like body text.
 */
const STEP_SET: Record<string, { weight: number; leading: string }> = {
  '--text-2xs': { weight: 600, leading: '--leading-body' },
  '--text-md': { weight: 600, leading: '--leading-body' },
  '--text-lg': { weight: 600, leading: '--leading-snug' },
  '--text-xl': { weight: 600, leading: '--leading-tight' },
  '--text-2xl': { weight: 650, leading: '--leading-tight' },
  '--text-3xl': { weight: 700, leading: '--leading-tight' },
  '--text-display': { weight: 600, leading: '--leading-tight' },
};
const BODY_SET = { weight: 400, leading: '--leading-body' };

/** Every font-weight value the CSS modules use. */
const WEIGHTS = [400, 500, 600, 650, 700];

/** Short enough to show whole at the largest step in the scale column. */
const SAMPLE = 'Thursday, 10:30 AM';

const TIMES = ['9:00 AM', '10:30 AM', '1:05 PM', '12:40 PM'];
const DATES = ['Dec 1', 'Dec 9', 'Dec 18', 'Jan 20'];
const COUNTS = ['1', '11', '108', '1,204'];

/** Clock times, a duration, a percentage and a count. */
const NUMERALS = ['09:00', '13:15', '1h 45m', '62%', '1,204'];

/** About 60 words, with Latin Extended names so a face without those glyphs shows its fallback. */
const READING =
  'Study group moved to Thursday at 4:30 PM in library room 2.14. Łukasz brings the problem set, Zoë has ' +
  "Tuesday's lab notes, and Río booked the whiteboard. If Río's train from Győr runs late, start without her " +
  "and keep the last twenty minutes for review. Bring last week's quiz so everyone can check their answers " +
  'together before Friday.';

/**
 * Faces a candidate may add as tokens. Each row falls back to today's face,
 * so it renders now and changes when tokens.css defines the role.
 */
const ROLES = {
  display: { name: 'Display', expression: 'var(--font-display, var(--font-sans))', className: s.roleDisplay },
  numeric: { name: 'Numeric', expression: 'var(--font-numeric, var(--font-mono))', className: s.roleNumeric },
  reading: { name: 'Reading', expression: 'var(--font-reading, var(--font-sans))', className: s.roleReading },
};

function Role({ role, children }: { role: keyof typeof ROLES; children: ReactNode }) {
  const { name, expression } = ROLES[role];
  return (
    <div className={s.role} data-role={role}>
      <div className={s.roleHead}>
        <span className={s.roleName}>{name}</span>
        <span className={s.token}>{expression}</span>
      </div>
      {children}
    </div>
  );
}

function px(n: number): string {
  return Number.isFinite(n) ? `${Math.round(n * 10) / 10}px` : '';
}

function Figures({ caption, tabular }: { caption: string; tabular?: boolean }) {
  return (
    <table className={[s.figureTable, tabular ? 'tabular' : ''].join(' ')}>
      <caption className={s.label}>{caption}</caption>
      <thead><tr><th>Time</th><th>Date</th><th>Count</th></tr></thead>
      <tbody>
        {TIMES.map((t, i) => (
          <tr key={t}><td>{t}</td><td>{DATES[i]}</td><td>{COUNTS[i]}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

export function TypeSheet() {
  return (
    <div className={s.cols}>
      <section className={[s.block, s.span8].join(' ')} aria-label="Scale">
        <span className={s.label}>Scale, set in the sans face with the weight and leading the kit pairs with each step</span>
        <div>
          {TEXT_STEPS.map(step => {
            const set = STEP_SET[step] ?? BODY_SET;
            const size = tokenValue(step);
            const lineHeight = px(parseFloat(size) * parseFloat(tokenValue(set.leading)));
            return (
              <div key={step} className={s.step} data-token={step}>
                <div className={s.meta}>
                  <span className={s.token}>{step}</span>
                  <span className={s.token}>{[size, lineHeight, set.weight].filter(Boolean).join(' / ')}</span>
                </div>
                <span className={s.sample} style={{ fontSize: v(step), fontWeight: set.weight, lineHeight: v(set.leading) }}>
                  {SAMPLE}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className={[s.stack, s.span4].join(' ')}>
        <section className={s.block} aria-label="Weights">
          <span className={s.label}>Weights in use</span>
          {WEIGHTS.map(w => (
            <div key={w} className={s.weightRow}>
              <span className={s.token}>{w}</span>
              <span className={s.weightSample} style={{ fontWeight: w }}>Wednesday, December 9</span>
            </div>
          ))}
        </section>

        <section className={s.block} aria-label="Leading">
          <span className={s.label}>Leading</span>
          {tokenNames('--leading-').map(l => (
            <div key={l} className={s.leadingRow} data-token={l}>
              <span className={s.token}>{l} {tokenValue(l)}</span>
              <p className={s.leadingSample} style={{ lineHeight: v(l) }}>
                Problem set 4 is due Friday at 11:59 PM. Its study block moved to Thursday.
              </p>
            </div>
          ))}
        </section>

        <section className={s.block} aria-label="Mono">
          <span className={s.label}>Mono face, for times and key hints</span>
          <span className={s.mono} style={{ fontSize: v('--text-sm') }}>09:00 to 10:15 · Wed, Dec 9 · {modKey}+K</span>
          <span className={s.mono} style={{ fontSize: v('--text-base') }}>Focus 25:00 · Break 05:00</span>
        </section>
      </div>

      <section className={[s.block, s.span6].join(' ')} aria-label="Figures">
        <span className={s.label}>Figures, body default then .tabular</span>
        <div className={s.figures}>
          <Figures caption="Default" />
          <Figures caption=".tabular" tabular />
        </div>
      </section>

      <section className={[s.block, s.span6].join(' ')} aria-label="Caps label and key hints">
        <span className={s.label}>Caps label and key hints</span>
        <SectionLabel right={<span className={s.token}>3</span>}>This week</SectionLabel>
        <div className={s.row}>
          <Kbd>{modKey}</Kbd><Kbd>K</Kbd>
          <Kbd>N</Kbd>
          <Kbd small>G</Kbd>
          <Kbd>Esc</Kbd>
        </div>
      </section>

      <section className={[s.block, s.span12].join(' ')} aria-label="Font roles">
        <span className={s.label}>Font roles. Each row uses today's face until tokens.css defines its role token</span>
        <Role role="display">
          {TEXT_STEPS.slice(-3).map(step => (
            <div key={step} className={s.roleLine} data-token={step}>
              <span className={s.token}>{step}</span>
              <div className={s.roleSamples} style={{ fontSize: v(step), fontWeight: (STEP_SET[step] ?? BODY_SET).weight }}>
                <span className={ROLES.display.className}>Wednesday, December 9</span>
                <span className={ROLES.display.className}>Courses</span>
              </div>
            </div>
          ))}
        </Role>
        <Role role="numeric">
          {[BODY_STEP, TEXT_STEPS[TEXT_STEPS.length - 1]].map(step => (
            <div key={step} className={s.roleLine} data-token={step}>
              <span className={s.token}>{step}</span>
              <div className={s.roleSamples} style={{ fontSize: v(step) }}>
                {NUMERALS.map(n => <span key={n} className={ROLES.numeric.className}>{n}</span>)}
              </div>
            </div>
          ))}
        </Role>
        <Role role="reading">
          <div className={s.readings}>
            {[BODY_STEP, STEP_UP].map(step => (
              <div key={step} className={s.stack} data-token={step}>
                <span className={s.token}>{step}</span>
                <p className={ROLES.reading.className} style={{ fontSize: v(step) }}>{READING}</p>
              </div>
            ))}
          </div>
        </Role>
      </section>
    </div>
  );
}
