/** A CSS gradient as a style: React Native draws `experimental_backgroundImage`, while react-native-web drops
 * that prop, so on the web it goes in as the plain CSS `backgroundImage` */
export function gradientStyle(os: string, gradient: string): object {
  return os === 'web' ? { backgroundImage: gradient } : { experimental_backgroundImage: gradient };
}
