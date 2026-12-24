import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import BridgeUnderline, { type PhraseBridgeProps } from './BridgeUnderline';

/**
 * PhraseBridge on the web, where a word's onLayout isn't told when it only moves: the gap is read from the page,
 * from this word to the next (the space tokens aren't drawn), again when the paragraph changes size
 */
export default function PhraseBridge({ line: _line, from: _from, to: _to, ...underline }: PhraseBridgeProps) {
  const anchor = useRef<View>(null);
  const [width, setWidth] = useState(0);
  const measure = useRef(() => {});
  measure.current = () => {
    const word = (anchor.current as unknown as HTMLElement | null)?.parentElement;
    const next = word?.nextElementSibling;
    if (!word || !next) return setWidth(0);
    const a = word.getBoundingClientRect();
    const b = next.getBoundingClientRect();
    setWidth(Math.abs(a.bottom - b.bottom) > a.height / 2 ? 0 : Math.max(0, b.left - a.right));
  };
  useEffect(() => measure.current());
  useEffect(() => {
    let paragraph = (anchor.current as unknown as HTMLElement | null)?.parentElement?.parentElement;
    while (paragraph && getComputedStyle(paragraph).display === 'contents') paragraph = paragraph.parentElement;
    if (!paragraph) return;
    const observer = new ResizeObserver(() => measure.current());
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <View ref={anchor} />
      <BridgeUnderline {...underline} width={width} />
    </>
  );
}
