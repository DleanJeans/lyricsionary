import { FlatList } from 'react-native';
import Animated from 'react-native-reanimated';

/** A FlatList whose scrolling `useHidingRows` can follow (LYR-553): spread its `listProps` here */
const HidingList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;

export default HidingList;
