import { useState } from 'react';
import useManagedAsset from '../../lib/useManagedAsset';

export default function AssetImage({ src, linked = false, anchorClassName, onError, ...props }) {
    const { url, error, loading } = useManagedAsset(src);
    const [failedUrl, setFailedUrl] = useState(null);
    if (loading) return <span role="status">Loading image...</span>;
    if (error || (url && failedUrl === url)) return <span role="alert">{error || 'Could not display this image.'}</span>;
    const image = <img {...props} src={url || undefined} onError={event => { setFailedUrl(url); onError?.(event); }} />;
    return linked && url ? <a href={url} target="_blank" rel="noopener noreferrer" className={anchorClassName}>{image}</a> : image;
}
