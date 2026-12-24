import { meaningInTranslation as m } from '../src/utils/meaningInTranslation';
test('a meaning is missing only when none of its words is in the translation', () => {
  const t = "The girl you're into keeps ghosting you";
  expect(m('smoke hashish', t)).toBe(false);
  expect(m('to like, be into', t)).toBe(true);
  expect(m('to cry', 'She cries all night')).toBe(true);
  expect(m('to go', 'We went home')).toBe(true);
  expect(m('to run', 'I keep running')).toBe(true);
  expect(m('night', 'all nights long')).toBe(true);
  expect(m('love', 'I loved you')).toBe(true);
  expect(m('heart', 'my hearts')).toBe(true);
  expect(m('to have', 'whatever')).toBe(true); // filler only: can't tell
  expect(m('past', 'whatever')).toBe(false);
  expect(m('to smoke', 'smoking weed')).toBe(true);
  expect(m('hand', 'you are mine')).toBe(false);
});
