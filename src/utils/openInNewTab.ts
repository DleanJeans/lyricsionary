export function canOpenInNewTab(url: string | undefined | null): boolean {
  return !!url && /^https?:\/\//i.test(url);
}

export function openInNewTab(url: string): void {
  if (!canOpenInNewTab(url)) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
