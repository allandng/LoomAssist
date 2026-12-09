import type { ReactElement } from 'react';
import { DialogHost, Page } from '../components/ui';
import s from './Specimen.module.css';
import { SHEETS, readOpen, readSheet, type OpenSurface, type SheetName } from './sheets';
import { TypeSheet } from './TypeSheet';
import { ColorSheet } from './ColorSheet';
import { FormSheet } from './FormSheet';
import { ControlsSheet } from './ControlsSheet';
import { DisplaySheet } from './DisplaySheet';
import { OverlaysSheet } from './OverlaysSheet';

const VIEWS: Record<SheetName, (props: { open: OpenSurface | null }) => ReactElement> = {
  type: TypeSheet,
  color: ColorSheet,
  form: FormSheet,
  controls: ControlsSheet,
  display: DisplaySheet,
  overlays: OverlaysSheet,
};

/** The design system specimen: `?sheet=<name>` picks a sheet, no parameter shows the index. */
export function SpecimenApp() {
  const sheet = readSheet(window.location.search);
  const View = sheet ? VIEWS[sheet] : null;
  return (
    <>
      <Page>
        <header className={s.head}>
          <h1 className={s.title}>{sheet ? SHEETS.find(x => x.name === sheet)!.title : 'Design system specimen'}</h1>
          <nav className={s.nav} aria-label="Specimen sheets">
            <a className={s.navLink} href="?" aria-current={sheet ? undefined : 'page'}>Index</a>
            {SHEETS.map(x => (
              <a key={x.name} className={s.navLink} href={`?sheet=${x.name}`} aria-current={x.name === sheet ? 'page' : undefined}>
                {x.title}
              </a>
            ))}
          </nav>
        </header>
        {View ? <View open={readOpen(window.location.search)} /> : (
          <div className={s.index}>
            {SHEETS.map(x => (
              <a key={x.name} className={s.indexLink} href={`?sheet=${x.name}`}>
                <span className={s.indexName}>{x.title}</span>
                <span className={s.indexSummary}>{x.summary}</span>
              </a>
            ))}
          </div>
        )}
      </Page>
      <DialogHost />
    </>
  );
}
