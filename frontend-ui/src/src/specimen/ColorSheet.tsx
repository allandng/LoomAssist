import { Chip } from '../components/ui';
import { DEFAULT_TIMELINE_COLOR, TIMELINE_PALETTE } from '../lib/colors';
import { PALETTE_NAMES } from '../components/courses/courseUtils';
import s from './Specimen.module.css';
import { tokenNames, tokenValue, v } from './tokens';

const INKS = ['--text-main', '--text-muted', '--text-dim', '--accent-text'];
/** White in every theme; the switch thumb, never a surface for text. */
const THUMB = '--bg-knob';
const ACCENT_FILLS = ['--accent', '--accent-hover', '--accent-strong'];
const ACCENT_TINTS = ['--accent-soft', '--accent-softer'];
const SEMANTIC = [
  { token: '--success', text: 'Synced' },
  { token: '--warning', text: 'Due tomorrow' },
  { token: '--error', text: 'Sync failed' },
  { token: '--info', text: '3 new events' },
];
/** What a planner names a timeline in each hue. */
const HUE_LABELS = ['Physics 201', 'CS107', 'Linear algebra', 'Gym', 'Family dinner', 'Errands', 'Exam week'];
const RING_SURFACES = ['--bg-main', '--bg-panel', '--bg-elevated'];

function Caption({ token }: { token: string }) {
  const value = tokenValue(token);
  return (
    <>
      <span className={s.token}>{token}</span>
      <span className={s.value}>{value}</span>
    </>
  );
}

/** A surface drawn over `--bg-main`, so a translucent fill composites the way it does in the app. */
function Surface({ token }: { token: string }) {
  return (
    <div className={s.swatch} data-surface={token}>
      <div className={s.swatchFill} style={{ background: v(token) }}>
        {token === THUMB ? (
          <span className={s.note}>Switch thumb, not a text surface</span>
        ) : INKS.map(ink => (
          <span key={ink} className={s.ink} style={{ color: v(ink) }} data-ink={ink}>{ink}</span>
        ))}
      </div>
      <div className={s.swatchCaption}><Caption token={token} /></div>
    </div>
  );
}

export function ColorSheet() {
  return (
    <div className={s.cols}>
      <div className={[s.stack, s.span7].join(' ')}>
        <section className={s.block} aria-label="Surfaces">
          <span className={s.label}>Surfaces, each with the four inks</span>
          <div className={s.swatches}>
            {tokenNames('--bg-').map(t => <Surface key={t} token={t} />)}
          </div>
        </section>

        <section className={s.block} aria-label="Timeline hues">
          <span className={s.label}>Timeline hues, the palette the timeline editor and course form offer. {PALETTE_NAMES[TIMELINE_PALETTE.indexOf(DEFAULT_TIMELINE_COLOR)]} is the default</span>
          <div className={s.hues}>
            {TIMELINE_PALETTE.map((hex, i) => (
              <div key={hex} className={s.hue} data-hue={hex}>
                <div className={s.hueBox} style={{ background: hex }} />
                <span className={s.token}>{PALETTE_NAMES[i]}</span>
                <span className={s.token}>{hex}</span>
              </div>
            ))}
          </div>
          <div className={s.row}>
            {TIMELINE_PALETTE.map((hex, i) => <Chip key={hex} color={hex}>{HUE_LABELS[i] ?? PALETTE_NAMES[i]}</Chip>)}
          </div>
        </section>
      </div>

      <div className={[s.stack, s.span5].join(' ')}>
        <section className={s.block} aria-label="Borders">
          <span className={s.label}>Borders</span>
          {tokenNames('--border').map(t => (
            <div key={t} className={s.rule} data-token={t}>
              <div className={s.ruleLine} style={{ borderColor: v(t) }} />
              <span className={s.token}>{t} {tokenValue(t)}</span>
            </div>
          ))}
        </section>

        <section className={s.block} aria-label="Accent">
          <span className={s.label}>Accent fills with --text-on-accent, then tints with --accent-text</span>
          <div className={s.fills}>
            {ACCENT_FILLS.map(t => (
              <div key={t} className={s.fill}>
                <div className={s.fillBox} style={{ background: v(t), color: v('--text-on-accent') }} data-ink="--text-on-accent">New event</div>
                <Caption token={t} />
              </div>
            ))}
            {ACCENT_TINTS.map(t => (
              <div key={t} className={s.fill}>
                <div className={s.fillBox} style={{ background: v(t), color: v('--accent-text') }} data-ink="--accent-text">Selected</div>
                <Caption token={t} />
              </div>
            ))}
          </div>
        </section>

        <section className={s.block} aria-label="Semantic">
          <span className={s.label}>Semantic colors and their soft tints</span>
          <div className={s.semantic}>
            {SEMANTIC.map(({ token, text }) => (
              <div key={token} className={s.semanticRow}>
                <div className={s.chipSwatch} style={{ background: v(token) }} />
                <span className={s.token}>{token} {tokenValue(token)}</span>
                <span><span className={s.softBox} style={{ background: v(`${token}-soft`), color: v(token) }}>{text}</span></span>
              </div>
            ))}
          </div>
        </section>

        <section className={s.block} aria-label="Focus ring">
          <span className={s.label}>Focus ring on main, panel and elevated</span>
          <div className={s.rings}>
            {RING_SURFACES.map(t => (
              <div key={t} className={s.ringStage} style={{ background: v(t) }}>
                <span className={s.ringTarget}>{t.replace('--bg-', '')}</span>
              </div>
            ))}
          </div>
          <span className={s.token}>--focus-ring {tokenValue('--focus-ring')}</span>
        </section>
      </div>
    </div>
  );
}
