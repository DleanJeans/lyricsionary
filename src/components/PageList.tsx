import React from 'react';
import { FlatList, type FlatListProps } from 'react-native';
import { useFullPageList } from '../services/fullPage';

/** A FlatList that fills a screen: a full page screenshot on iPhone gets the rows it hasn't drawn too (LYR-628) */
export default function PageList<T>({ ref, ...props }: FlatListProps<T> & { ref?: React.Ref<FlatList<T>> }) {
  return <FlatList<T> ref={ref} {...props} {...useFullPageList()} />;
}
