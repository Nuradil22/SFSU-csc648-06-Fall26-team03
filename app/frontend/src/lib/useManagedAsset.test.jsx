import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearAuth, fetchManagedAsset, saveAuth } from './api';
import useManagedAsset from './useManagedAsset';

beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
    URL.createObjectURL = vi.fn().mockReturnValue('blob:isolated-model');
    URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

it('fetches managed bytes with a header, no cookies, redirects or shared cache', async () => {
    saveAuth({ access_token: 'synthetic-token', user: { id: 1 } });
    fetch.mockResolvedValue({ ok: true, blob: async () => new Blob(['model']) });
    await fetchManagedAsset('http://localhost:8000/uploads/models/test.glb');
    expect(fetch).toHaveBeenCalledWith('http://localhost:8000/uploads/models/test.glb', expect.objectContaining({
        headers: { Authorization: 'Bearer synthetic-token' }, cache: 'no-store', credentials: 'omit', redirect: 'error'
    }));
    await expect(fetchManagedAsset('https://untrusted.example/uploads/model.glb')).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
});

it('cancels stale requests on revision changes without creating stale Blob URLs', async () => {
    let completeOld;
    fetch.mockImplementationOnce(() => new Promise(resolve => { completeOld = resolve; }))
        .mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['new model']) });
    const { result, rerender, unmount } = renderHook(({ url }) => useManagedAsset(url), {
        initialProps: { url: 'http://localhost:8000/uploads/models/old.glb' }
    });
    const oldSignal = fetch.mock.calls[0][1].signal;
    rerender({ url: 'http://localhost:8000/uploads/models/new.glb' });
    expect(oldSignal.aborted).toBe(true);
    await waitFor(() => expect(result.current.url).toBe('blob:isolated-model'));
    await act(async () => completeOld({ ok: true, blob: async () => new Blob(['old model']) }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:isolated-model');
});

it('removes loaded private bytes on account changes and does not reuse them', async () => {
    saveAuth({ access_token: 'owner', user: { id: 1 } });
    fetch.mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['private']) });
    const { result } = renderHook(() => useManagedAsset('http://localhost:8000/uploads/models/test.glb'));
    await waitFor(() => expect(result.current.url).toBe('blob:isolated-model'));
    fetch.mockResolvedValue({ ok: false, status: 404 });
    act(() => saveAuth({ access_token: 'other-user', user: { id: 2 } }));
    expect(result.current.url).toBeNull();
    await waitFor(() => expect(result.current.error).toMatch(/unavailable|private/i));
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(fetch.mock.calls.at(-1)[1].headers.Authorization).toBe('Bearer other-user');
});

it('clears a rejected session and shows an appropriate file failure', async () => {
    saveAuth({ access_token: 'expired', user: { id: 1 } });
    fetch.mockResolvedValueOnce({ ok: false, status: 401 }).mockResolvedValue({ ok: false, status: 404 });
    const { result } = renderHook(() => useManagedAsset('http://localhost:8000/uploads/models/test.glb'));
    await waitFor(() => expect(result.current.error).toMatch(/session|private/i));
    expect(localStorage.getItem('token')).toBeNull();
    act(() => clearAuth());
});

it('leaves external images and local previews untouched without forwarding credentials', () => {
    const { result, rerender } = renderHook(({ url }) => useManagedAsset(url), {
        initialProps: { url: 'https://example.com/photo.png' }
    });
    expect(result.current.url).toBe('https://example.com/photo.png');
    rerender({ url: 'blob:local-preview' });
    expect(result.current.url).toBe('blob:local-preview');
    expect(fetch).not.toHaveBeenCalled();
});

it('revalidates a restored page instead of showing a previous account cached model', async () => {
    saveAuth({ access_token: 'owner', user: { id: 1 } });
    fetch.mockResolvedValueOnce({ ok: true, blob: async () => new Blob(['private']) });
    const { result } = renderHook(() => useManagedAsset('http://localhost:8000/uploads/models/test.glb'));
    await waitFor(() => expect(result.current.url).toBe('blob:isolated-model'));
    fetch.mockResolvedValue({ ok: false, status: 404 });
    act(() => {
        localStorage.setItem('token', 'another-session');
        const restored = new Event('pageshow');
        Object.defineProperty(restored, 'persisted', { value: true });
        window.dispatchEvent(restored);
    });
    expect(result.current.url).toBeNull();
    await waitFor(() => expect(result.current.error).toMatch(/private/i));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:isolated-model');
    expect(fetch.mock.calls.at(-1)[1].headers.Authorization).toBe('Bearer another-session');
});
