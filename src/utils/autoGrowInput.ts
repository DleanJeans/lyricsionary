// react-native-web renders a multiline TextInput as a <textarea rows=2>, which
// leaves blank space under one-line text. Shrink it to its content height.
export function autoGrowWeb(el: any): void {
  if (!el || typeof document === 'undefined') return;
  const node = el.style ? el : (el._node ?? null);
  if (!node || !node.style) return;
  node.style.height = '0px';
  const h = node.scrollHeight;
  if (h > 0) node.style.height = `${h}px`;
}
