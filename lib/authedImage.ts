// lib/authedImage.ts — image source for URLs that need request headers
// (e.g. Google photos behind the web app's bearer-protected photo route).
//
// iOS/Android: React Native's <Image> sends `source.headers` itself.
// Web (react-native-web ignores `headers`): fetch the bytes with the headers
// and show them through an object URL.
import { useEffect, useState } from 'react';
import { Platform, type ImageURISource } from 'react-native';

export function useAuthedImageSource(
  uri: string | null | undefined,
  headers: Record<string, string> | null | undefined,
): ImageURISource | null {
  const needsFetch = Platform.OS === 'web' && !!uri && !!headers;
  const [blobUri, setBlobUri] = useState<string | null>(null);
  const headerKey = headers ? JSON.stringify(headers) : '';

  useEffect(() => {
    if (!needsFetch || !uri) return;
    let alive = true;
    let objectUrl: string | null = null;
    setBlobUri(null);
    fetch(uri, { headers: headers ?? undefined })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (!alive || !b) return;
        objectUrl = URL.createObjectURL(b);
        setBlobUri(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsFetch, uri, headerKey]);

  if (!uri) return null;
  if (!headers) return { uri };
  if (Platform.OS !== 'web') return { uri, headers };
  return blobUri ? { uri: blobUri } : null;
}
