// Definitions that only say a word is a given name, e.g. "a female given name from Elisabeth" or
// "a diminutive of the male given name William". Not "A given name", which is what "forename" means
const GIVEN_NAME = /^(?:an? )?(?:[\p{L}'’-]+,? ){0,6}?(?:male|female|unisex)(?: or (?:male|female))? given names?\b/iu;

export function isGivenNameDefinition(definition: string): boolean {
  return GIVEN_NAME.test(definition.trim());
}

/** The name itself, the meaning of a given name, e.g. "Lisa" */
export function nameMeaning(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
