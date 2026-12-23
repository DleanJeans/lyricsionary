import React from 'react';
import { TabSwitch } from './TabSwitch';
import { useAllScreensSidebar } from '../hooks/useAllScreensSidebar';
import { openReviewSource } from '../navigation/reviewSource';
import type { AppMode } from '../types';

/** Songs | Books under Review (LYR-295): whose words are reviewed. Only where the sidebar lists every screen */
export default function ReviewSourceSwitch({ current }: { current: AppMode }) {
  if (!useAllScreensSidebar()) return null;
  return (
    <TabSwitch
      options={[
        { key: 'songs', label: 'Songs', icon: 'musical-notes-outline' },
        { key: 'books', label: 'Books', icon: 'library-outline' },
      ]}
      selected={current}
      onSelect={(source) => {
        if (source !== current) openReviewSource(source);
      }}
    />
  );
}
