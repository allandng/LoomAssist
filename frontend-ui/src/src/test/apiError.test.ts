// API failures reject with ApiError so callers can branch on the HTTP status
// and the backend's error code. The message keeps its old text, so existing
// catch blocks that show e.message read the same.

import { describe, it, expect, vi, afterEach } from 'vitest';
import * as api from '../api';
import { ApiError } from '../api';

function respondWith(status: number, body: string) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('ApiError', () => {
  it('carries status and the code from an HTTPException body', async () => {
    respondWith(404, JSON.stringify({ detail: { error: { code: 'calendar_not_found' } } }));
    const err = await api.createEvent({ title: 'x' } as never).catch(e => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err).toMatchObject({ status: 404, code: 'calendar_not_found', message: 'POST /events/ → 404' });
  });

  it('carries the code from the top-level error envelope', async () => {
    respondWith(500, JSON.stringify({ error: { code: 'internal_error', detail: 'An unexpected error occurred.' } }));
    const err = await api.listCalendars().catch(e => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 500, code: 'internal_error', message: 'GET /calendars/ → 500' });
  });

  it('has a null code for validation errors and bodies that are not JSON', async () => {
    respondWith(422, JSON.stringify({ detail: [{ loc: ['body', 'title'], msg: 'Field required' }] }));
    expect(await api.listTasks().catch(e => e)).toMatchObject({ status: 422, code: null });
    respondWith(502, 'Bad Gateway');
    expect(await api.listTasks().catch(e => e)).toMatchObject({ status: 502, code: null, message: 'GET /tasks/ → 502' });
  });

  it('is thrown by the multipart and hand-rolled fetch helpers too', async () => {
    respondWith(400, JSON.stringify({ detail: { error: { code: 'bad_ics' } } }));
    const ics = await api.importICS(new File(['x'], 'a.ics'), 1).catch(e => e);
    expect(ics).toBeInstanceOf(ApiError);
    expect(ics).toMatchObject({ status: 400, code: 'bad_ics', message: 'import-ics → 400' });

    respondWith(500, JSON.stringify({ error: { code: 'internal_error' } }));
    expect(await api.getMe().catch(e => e)).toMatchObject({ status: 500, code: 'internal_error', message: 'GET /auth/me → 500' });

    respondWith(400, JSON.stringify({ detail: { error: { code: 'bad_passphrase', detail: 'Wrong passphrase' } } }));
    const restore = await api.importBackup(new File(['x'], 'b.loombackup'), 'pw').catch(e => e);
    expect(restore).toBeInstanceOf(ApiError);
    expect(restore).toMatchObject({ status: 400, code: 'bad_passphrase' });
  });
});
