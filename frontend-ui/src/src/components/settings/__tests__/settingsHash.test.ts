// A settings deep link (/settings#data) scrolls the page's own scroll
// container. scrollIntoView also scrolled the window, which pushed the top bar
// out of view.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { scrollToSettingsHash, settingsSectionId } from '../settingsHash';

function rect(top: number): DOMRect {
  return { top, bottom: top + 10, left: 0, right: 0, width: 0, height: 10, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

afterEach(() => {
  document.body.innerHTML = '';
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

describe('scrollToSettingsHash', () => {
  it('scrolls the nearest scroll container to the section, never the window', () => {
    const intoView = vi.fn();
    Element.prototype.scrollIntoView = intoView;
    const windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    const section = document.createElement('section');
    section.id = settingsSectionId('data');
    scroller.appendChild(section);
    document.body.appendChild(scroller);

    scroller.scrollTop = 100;
    scroller.getBoundingClientRect = () => rect(52);
    section.getBoundingClientRect = () => rect(652);
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;

    scrollToSettingsHash('#backup');

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 700 - 24 });
    expect(intoView).not.toHaveBeenCalled();
    expect(windowScroll).not.toHaveBeenCalled();
    windowScroll.mockRestore();
  });

  it('does nothing for an unknown hash', () => {
    const intoView = vi.fn();
    Element.prototype.scrollIntoView = intoView;
    expect(() => scrollToSettingsHash('#nope')).not.toThrow();
    expect(intoView).not.toHaveBeenCalled();
  });
});
