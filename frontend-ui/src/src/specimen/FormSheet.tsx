import s from './Specimen.module.css';
import { tokenNames, tokenValue, v } from './tokens';

export function FormSheet() {
  return (
    <div className={s.cols}>
      <section className={[s.block, s.span5].join(' ')} aria-label="Radius">
        <span className={s.label}>Radius</span>
        <div className={s.radii}>
          {tokenNames('--radius-').map(t => (
            <div key={t} className={s.radius} data-token={t}>
              <div className={s.radiusBox} style={{ borderRadius: v(t) }} />
              <span className={s.token}>{t}</span>
              <span className={s.token}>{tokenValue(t)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={[s.block, s.span7].join(' ')} aria-label="Elevation">
        <span className={s.label}>Elevation, each shadow on an elevated card</span>
        <div className={s.shadows}>
          {tokenNames('--shadow-').map(t => (
            <div key={t} className={s.shadowCard} style={{ boxShadow: v(t) }} data-token={t}>
              <span className={s.shadowName}>{t}</span>
              <span className={s.value}>{tokenValue(t)}</span>
            </div>
          ))}
        </div>
        <div className={s.scrimStage} data-token="--overlay-scrim">
          <p className={s.scrimText}>Team standup, 9:00 AM. The scrim sits over the page behind a dialog.</p>
          <div className={s.scrim} />
        </div>
        <span className={s.token}>--overlay-scrim {tokenValue('--overlay-scrim')}</span>
      </section>

      <section className={[s.block, s.span5].join(' ')} aria-label="Spacing">
        <span className={s.label}>Spacing</span>
        <div className={s.spaces}>
          {tokenNames('--space-').map(t => (
            <div key={t} className={s.space} data-token={t}>
              <span className={s.token}>{t} {tokenValue(t)}</span>
              <div className={s.spaceBar} style={{ width: v(t) }} />
            </div>
          ))}
        </div>
      </section>

      <section className={[s.block, s.span7].join(' ')} aria-label="Motion">
        <span className={s.label}>Motion, durations then eases</span>
        <table className={s.motion}>
          <tbody>
            {[...tokenNames('--motion-'), ...tokenNames('--ease-')].map(t => (
              <tr key={t} data-token={t}>
                <td className={s.token}>{t}</td>
                <td className={s.token}>{tokenValue(t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={[s.block, s.span5].join(' ')} aria-label="Control and row heights">
        <span className={s.label}>Control and row heights</span>
        <div className={s.sizes}>
          {[...tokenNames('--control-h-'), ...tokenNames('--row-h')].map(t => (
            <div key={t} className={s.size} data-token={t}>
              <div className={s.sizeBox} style={{ height: v(t) }} />
              <span className={s.token}>{t} {tokenValue(t)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
