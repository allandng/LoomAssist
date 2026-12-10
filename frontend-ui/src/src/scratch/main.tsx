import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../styles/global.css';
import cal from '../pages/CalendarPage.module.css';
import ed from '../components/modals/EventEditorModal.module.css';
import { Sidebar } from '../components/shell/Sidebar';
import { Card, CardHeader, Button, Icons } from '../components/ui';

const params = new URLSearchParams(location.search);
const theme = params.get('theme');
if (theme === 'light') document.body.classList.add('light-mode');
if (theme === 'hc') document.body.classList.add('high-contrast');
const part = params.get('part') ?? 'visual';

const TITLES = ['Retrospective', 'Sprint Retrospective', 'Quarterly planning retrospective with the team'];

function Pill({ title, width, height }: { title: string; width: number; height: number }) {
  return (
    <div className="fc-timegrid-event" data-w={width} data-h={height} style={{ width, height, position: 'relative', display: 'inline-block', margin: 4, verticalAlign: 'top' }}>
      <div className={cal.pill} style={{ '--tl': '#4f8a6c' } as React.CSSProperties}>
        <span className={cal.pillTime}>12:30pm</span>
        <span className={cal.pillTitle}>{title}</span>
        <span className={cal.pillChips} />
      </div>
    </div>
  );
}

function midWordBreaks(el: HTMLElement): string[] {
  const node = el.firstChild as Text;
  const text = node.data;
  const tops: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 1);
    const rects = r.getClientRects();
    tops.push(rects.length ? rects[0].top : NaN);
  }
  const out: string[] = [];
  for (let i = 1; i < text.length; i++) {
    if (/\S/.test(text[i - 1]) && /\S/.test(text[i]) && Math.abs(tops[i] - tops[i - 1]) > 2) out.push(`${text.slice(0, i)}|${text.slice(i)}`);
  }
  return out;
}

function Report() {
  useEffect(() => {
    void document.fonts.ready.then(() => requestAnimationFrame(() => {
      const pills = [...document.querySelectorAll<HTMLElement>('.fc-timegrid-event')].map(box => {
        const t = box.querySelector<HTMLElement>(`.${cal.pillTitle}`)!;
        return { w: box.dataset.w, h: box.dataset.h, title: t.textContent, midWord: midWordBreaks(t), overflowX: t.scrollWidth > t.clientWidth };
      });
      const broken = pills.filter(p => p.midWord.length);
      const desc = [...document.querySelectorAll<HTMLElement>('[data-desc] p')].map(p => {
        const clone = p.cloneNode(true) as HTMLElement;
        clone.style.cssText = 'position:absolute;white-space:nowrap;visibility:hidden';
        p.parentElement!.appendChild(clone);
        const w = clone.getBoundingClientRect().width;
        clone.remove();
        return { text: p.textContent, naturalWidth: Math.round(w * 10) / 10 };
      });
      const font = getComputedStyle(document.querySelector<HTMLElement>(`.${cal.pillTitle}`)!).fontFamily;
      document.getElementById('out')!.textContent = JSON.stringify({ font, pills: pills.length, broken, overflowX: pills.filter(p => p.overflowX).map(p => `${p.w}x${p.h} ${p.title}`), desc }, null, 1);
    }));
  }, []);
  return <pre id="out">pending</pre>;
}

function Grid() {
  const widths: number[] = [];
  for (let w = 40; w <= 170; w += 2) widths.push(w);
  return (
    <div>
      {[47, 71, 95].flatMap(h => TITLES.flatMap(t => widths.map(w => <Pill key={`${h}-${t}-${w}`} title={t} width={w} height={h} />)))}
      <div data-desc>
        <CardHeader title="Grades" description="Current standing per course" />
        <CardHeader title="Grades" description="Standing per course" />
      </div>
      <Report />
    </div>
  );
}

function Visual() {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const on = new Set([0, 2, 4]);
  return (
    <div style={{ display: 'flex', gap: 24, padding: 16, background: 'var(--bg-main)', minHeight: '100vh', alignItems: 'flex-start' }}>
      <div style={{ height: 600, display: 'flex' }}>
        <Sidebar active="calendar" onNavigate={() => {}} inboxCount={5} collapsed />
        <Sidebar active="home" onNavigate={() => {}} inboxCount={5} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ width: 300, background: 'var(--bg-panel)', padding: 16, border: '1px solid var(--border)' }}>
          <div className={ed.dowRow}>
            {days.map((d, i) => <button key={i} type="button" className={[ed.dow, on.has(i) ? ed.dowOn : ''].join(' ')} aria-pressed={on.has(i)}>{d}</button>)}
          </div>
        </div>
        <div style={{ width: 360 }}>
          <Card>
            <CardHeader title="Grades" description="Standing per course" actions={<Button size="sm" variant="subtle" iconRight={Icons.arrowRight}>View courses</Button>} />
          </Card>
        </div>
        <div>
          {[47, 71].flatMap(h => [64, 76, 88, 100].flatMap(w => TITLES.map(t => <Pill key={`${h}-${w}-${t}`} title={t} width={w} height={h} />)))}
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MemoryRouter>{part === 'grid' ? <Grid /> : <Visual />}</MemoryRouter>
  </StrictMode>,
);
