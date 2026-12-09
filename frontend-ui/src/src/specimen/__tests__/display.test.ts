import { afterEach, describe, expect, it } from 'vitest';
import { applyDisplay } from '../display';

const classes = () => [...document.body.classList].sort();

afterEach(() => {
  document.body.className = '';
  localStorage.clear();
});

describe('specimen theme and font from the URL', () => {
  it('?theme= sets the theme without writing storage', () => {
    localStorage.setItem('loom-theme', 'light');
    applyDisplay('?sheet=color&theme=high-contrast');
    expect(classes()).toEqual(['high-contrast']);
    expect(localStorage.getItem('loom-theme')).toBe('light');
  });

  it('?theme=dark clears a stored light theme for this page only', () => {
    localStorage.setItem('loom-theme', 'light');
    applyDisplay('?theme=dark');
    expect(classes()).toEqual([]);
    expect(localStorage.getItem('loom-theme')).toBe('light');
  });

  it('?dyslexic=1 sets the dyslexia font without writing storage', () => {
    applyDisplay('?theme=light&dyslexic=1');
    expect(classes()).toEqual(['font-dyslexic', 'light-mode']);
    expect(localStorage.getItem('loom_font_dyslexic')).toBeNull();
    expect(localStorage.getItem('loom-theme')).toBeNull();
  });

  it('reads storage under the app keys when there is no parameter', () => {
    localStorage.setItem('loom-theme', 'light');
    localStorage.setItem('loom_font_dyslexic', 'true');
    applyDisplay('?sheet=type');
    expect(classes()).toEqual(['font-dyslexic', 'light-mode']);
  });

  it('ignores a value it does not know', () => {
    localStorage.setItem('loom-theme', 'high-contrast');
    applyDisplay('?theme=sepia&dyslexic=yes');
    expect(classes()).toEqual(['high-contrast']);
  });
});
