import { useEffect, useState } from 'react';
import { getExtensionDeepLStatus, subscribeExtensionDeepL, type ExtensionDeepLStatus } from '../utils/extensionDeepL';

/** Web: whether the browser extension can translate with DeepL for this page, kept up to date */
export function useExtensionDeepL(): ExtensionDeepLStatus {
  const [status, setStatus] = useState(getExtensionDeepLStatus);
  useEffect(() => {
    // It may have changed between the first render and now
    setStatus(getExtensionDeepLStatus());
    return subscribeExtensionDeepL(setStatus);
  }, []);
  return status;
}
