import React from 'react';
import { FlatList, type FlatListProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { useFullPageList } from '../services/fullPage';

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;

/** A FlatList whose scrolling `useHidingRows` can follow (LYR-553): spread its `listProps` here */
export default function HidingList<T>({ ref, ...props }: FlatListProps<T> & { ref?: React.Ref<FlatList<T>> }) {
  return <AnimatedFlatList<T> ref={ref} {...props} {...useFullPageList()} />;
}
