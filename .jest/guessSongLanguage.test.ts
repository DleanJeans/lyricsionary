import { guessSongLanguage, languagesOrGuess } from '../src/utils/guessSongLanguage';

const french = `Viens, contre moi, viens, tout contre moi
Je dois m'en aller, je ne sais pas pourquoi
Tu es dans mes rêves et moi je suis avec toi
C'est la vie qui passe, et nous on reste là
Je pense à toi quand tu n'es pas là`;
const german = `Ich will noch nicht schlafen geh'n
Denn jedes Mal wenn ich die Augen zu mach'
Bist du nicht mehr da und ich bin allein
Und das ist nicht was ich will, wir sind noch wach`;
const english = `Tell me where did you go
Cause I can see the silence in your face
And I know that you are still here with me
If you want it, I am the one for you`;

describe('guessSongLanguage', () => {
  it('guesses the language of lyrics saved with none', () => {
    expect(guessSongLanguage(french)).toBe('French');
    expect(guessSongLanguage(german)).toBe('German');
    expect(guessSongLanguage(english)).toBe('English');
  });

  it('guesses nothing for short or unclear lyrics', () => {
    expect(guessSongLanguage('la la la')).toBeUndefined();
    expect(guessSongLanguage('Vesnianochka, vesnianochka, de ty zymuvala? U sadochku na klenochku sorochechku pryala, '.repeat(3))).toBeUndefined();
    expect(guessSongLanguage(undefined)).toBeUndefined();
  });

  it('keeps languages a song already has', () => {
    expect(languagesOrGuess(['German'], french)).toEqual(['German']);
    expect(languagesOrGuess([], french)).toEqual(['French']);
    expect(languagesOrGuess(undefined, french)).toEqual(['French']);
    expect(languagesOrGuess([], 'la la')).toEqual([]);
  });
});
