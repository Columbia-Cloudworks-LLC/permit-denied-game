// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdateCheck } from './update';

const local = { version: '2.0.7', commit: 'installed' };
const latest = { version: '2.0.8', commit: 'latest' };
const reload = vi.fn();
const request = vi.fn<typeof fetch>();
const fresh = () => createUpdateCheck(local, reload);
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

beforeEach(() => {
  sessionStorage.clear();
  reload.mockReset();
  request.mockReset().mockImplementation(async () => Response.json(latest));
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('automatic game updates', () => {
  it('checks the network on the title and reloads just once for the new build', async () => {
    const updates = fresh();
    updates.setTitle(true);
    await updates.check();
    await settle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('/build.json?latest', expect.objectContaining({ cache: 'no-store' }));
    expect(reload).toHaveBeenCalledTimes(1);
    await updates.check();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('keeps a run safe even if the player left the title while fetching', async () => {
    const updates = fresh();
    await updates.check();
    expect(request).not.toHaveBeenCalled();
    updates.setTitle(true);
    updates.setTitle(false);
    await settle();
    expect(reload).not.toHaveBeenCalled();
    updates.setTitle(true);
    await settle();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('checks on return to the foreground and accepts a new commit with the same version', async () => {
    const updates = fresh();
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    updates.setTitle(true);
    expect(request).not.toHaveBeenCalled();
    hidden.mockRestore();
    request.mockResolvedValueOnce(Response.json({ ...local, commit: 'hotfix' }));
    await updates.check();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not reload on stale HTML twice or if the running release matches', async () => {
    fresh().setTitle(true);
    await settle();
    fresh().setTitle(true);
    await settle();
    createUpdateCheck(latest, reload).setTitle(true);
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('pd.auto-update')).toBeNull();
  });

  it('stays playable offline and retries after network errors and invalid metadata', async () => {
    const updates = fresh();
    const offline = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    updates.setTitle(true);
    expect(request).not.toHaveBeenCalled();
    offline.mockRestore();
    request.mockRejectedValueOnce(new TypeError('disconnected'))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response('<html>offline</html>'))
      .mockResolvedValueOnce(Response.json({ version: 'unknown', commit: 'bad' }));
    for (let i = 0; i < 4; i++) await updates.check();
    expect(reload).not.toHaveBeenCalled();
    await updates.check();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('bounds a stalled response and allows a later retry', async () => {
    vi.useFakeTimers();
    request.mockImplementationOnce((_, options) => new Promise((_, reject) => {
      options!.signal!.addEventListener('abort', () => reject(new Error('timeout')));
    }));
    const updates = fresh();
    updates.setTitle(true);
    await vi.advanceTimersByTimeAsync(5100);
    expect(reload).not.toHaveBeenCalled();
    await updates.check();
    expect(reload).toHaveBeenCalledOnce();
  });
});
