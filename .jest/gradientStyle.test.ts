import { gradientStyle } from '../src/utils/gradientStyle';

describe('gradient style', () => {
  const g = 'linear-gradient(to right, red, green)';
  it('uses CSS backgroundImage on the web, which react-native-web passes through', () => {
    expect(gradientStyle('web', g)).toEqual({ backgroundImage: g });
  });
  it('uses experimental_backgroundImage on Android and iOS', () => {
    expect(gradientStyle('android', g)).toEqual({ experimental_backgroundImage: g });
    expect(gradientStyle('ios', g)).toEqual({ experimental_backgroundImage: g });
  });
});
