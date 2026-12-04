import { useEffect, useState, useSyncExternalStore } from 'react';
import { assetSession, fetchManagedAsset, isManagedAssetUrl, subscribeAssets } from './api';

export default function useManagedAsset(source) {
    const session = useSyncExternalStore(subscribeAssets, assetSession);
    const managed = isManagedAssetUrl(source);
    const key = `${session}|${source}`;
    const [state, setState] = useState({ key: null, url: null, error: '' });

    useEffect(() => {
        if (!managed) return;
        const controller = new AbortController();
        let active = true;
        let objectUrl;
        fetchManagedAsset(source, { signal: controller.signal }).then(blob => {
            if (!active) return;
            objectUrl = URL.createObjectURL(blob);
            setState({ key, url: objectUrl, error: '' });
        }).catch(error => {
            if (active) setState({ key, url: null, error: error.message || 'Could not load this file.' });
        });
        return () => {
            active = false;
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [key, source, managed]);

    if (!managed) return { url: source, error: '', loading: false };
    if (state.key !== key) return { url: null, error: '', loading: true };
    return { ...state, loading: false };
}
