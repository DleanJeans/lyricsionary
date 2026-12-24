import { firebaseConfig, googleWebClientId } from '../src/services/firebaseConfig';

describe('Firebase config', () => {
  it("has the Google sign-in web client ID of the same project, which Android sign-in needs", () => {
    expect(googleWebClientId).toMatch(/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
    expect(googleWebClientId.startsWith(`${firebaseConfig.messagingSenderId}-`)).toBe(true);
  });
});
