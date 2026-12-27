/** A CSS gradient as a style: React Native draws `experimental_backgroundImage`, while react-native-web drops
 * that prop, so on the web it goes in as the plain CSS `backgroundImage`.
 * A view that gets a gradient must always have the same border width set, or a number for none (`borderWidth: 0`):
 * one that only some of its styles set turns into NaN on Android, which crashes the app as it draws (LYR-577) */
export function gradientStyle(os: string, gradient: string): object {
  return os === 'web' ? { backgroundImage: gradient } : { experimental_backgroundImage: gradient };
}
