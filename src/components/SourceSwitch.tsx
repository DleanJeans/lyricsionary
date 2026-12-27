import React from 'react';
import { TabSwitch } from './TabSwitch';
import { TEXT_SOURCES } from '../utils/textSource';
import type { TextSource } from '../types';

/** All | Songs | Books | Snippets, under Review and on Words */
export default function SourceSwitch({ current, onSelect }: { current: TextSource; onSelect: (source: TextSource) => void }) {
  return (
    <TabSwitch
      cycleKey="X"
      options={TEXT_SOURCES}
      selected={current}
      onSelect={(source) => {
        if (source !== current) onSelect(source);
      }}
    />
  );
}
