// IN3 — "Adjust" opens the editor for an inbox item; the inbox must hear about
// the save so it can archive the item instead of leaving it to be scheduled a
// second time. openEventEditor's options carry an onSaved callback through to
// the modal props; the seed fields stay in `prefill`.

import { describe, it, expect, vi } from 'vitest';
import { useEffect } from 'react';
import { render, act } from '@testing-library/react';
import { ModalProvider, useModal } from '../contexts/ModalContext';

type ModalApi = ReturnType<typeof useModal>;

function renderModalApi(): () => ModalApi {
  let latest: ModalApi | null = null;
  function Probe({ onValue }: { onValue: (v: ModalApi) => void }) {
    const value = useModal();
    useEffect(() => { onValue(value); });
    return null;
  }
  render(<ModalProvider><Probe onValue={v => { latest = v; }} /></ModalProvider>);
  return () => latest!;
}

describe('openEventEditor options', () => {
  it('hands onSaved to the editor as its own prop and keeps the seed fields in prefill', () => {
    const modal = renderModalApi();
    const onSaved = vi.fn();

    act(() => {
      modal().openEventEditor(null, undefined, undefined, '2026-12-10T09:00:00', '2026-12-10T09:30:00', { title: 'Call Sam', onSaved });
    });

    expect(modal().modal.name).toBe('event-editor');
    expect(modal().modal.props.onSaved).toBe(onSaved);
    expect(modal().modal.props.prefill).toEqual({ title: 'Call Sam' });
    expect(modal().modal.props.startISO).toBe('2026-12-10T09:00:00');
  });

  it('opens with no callback when none is given', () => {
    const modal = renderModalApi();
    act(() => { modal().openEventEditor(); });
    expect(modal().modal.name).toBe('event-editor');
    expect(modal().modal.props.onSaved).toBeUndefined();
  });
});
