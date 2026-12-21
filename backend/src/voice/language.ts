/**
 * Which language a sentence is in, as a Maya language code.
 *
 * Maya needs the language of every request (it decides pronunciation and
 * number reading), and Gemini answers in whatever language the visitor uses.
 * Gemini writes Indian languages in their own scripts, so the script settles
 * it for every language except two: Hindi and Marathi share Devanagari, and
 * are told apart by their most common words.
 */
export type VoiceLanguage =
  | 'en'
  | 'hi'
  | 'mr'
  | 'bn'
  | 'as'
  | 'gu'
  | 'pa'
  | 'or'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml';

/** Unicode block per script, for every script Maya speaks. */
const SCRIPTS: [RegExp, VoiceLanguage][] = [
  [/[\u0900-\u097F]/g, 'hi'], // Devanagari: Hindi or Marathi, see below
  [/[\u0980-\u09FF]/g, 'bn'], // Bengali script; Assamese is told apart below
  [/[\u0A00-\u0A7F]/g, 'pa'], // Gurmukhi
  [/[\u0A80-\u0AFF]/g, 'gu'],
  [/[\u0B00-\u0B7F]/g, 'or'],
  [/[\u0B80-\u0BFF]/g, 'ta'],
  [/[\u0C00-\u0C7F]/g, 'te'],
  [/[\u0C80-\u0CFF]/g, 'kn'],
  [/[\u0D00-\u0D7F]/g, 'ml'],
];

/** Assamese-only letters (ৰ, ৱ), never used in Bengali. */
const ASSAMESE = /[\u09F0\u09F1]/;

/** Very common words that occur in one of the two languages but not the other. */
const MARATHI_WORDS = new Set([
  'आहे',
  'आहेत',
  'होते',
  'होता',
  'मी',
  'आम्ही',
  'तुम्ही',
  'काय',
  'नाही',
  'आणि',
  'पण',
  'म्हणून',
  'करतो',
  'करते',
  'केले',
  'माझे',
  'माझा',
  'माझी',
  'तुमचे',
  'तुमचा',
  'मध्ये',
  'साठी',
  'खूप',
  'असे',
  'हे',
  'ते',
  'तर',
  'मला',
]);
const HINDI_WORDS = new Set([
  'है',
  'हैं',
  'था',
  'थे',
  'मैं',
  'हम',
  'आप',
  'क्या',
  'नहीं',
  'और',
  'लेकिन',
  'इसलिए',
  'करता',
  'करती',
  'किया',
  'मेरा',
  'मेरी',
  'मेरे',
  'आपका',
  'में',
  'के',
  'लिए',
  'बहुत',
  'ऐसे',
  'यह',
  'वह',
  'तो',
  'मुझे',
  'का',
  'की',
  'को',
]);

function hindiOrMarathi(text: string): 'hi' | 'mr' | null {
  let hi = 0;
  let mr = 0;
  for (const word of text.split(/[\s,.!?।॥"'()]+/)) {
    if (MARATHI_WORDS.has(word)) mr++;
    if (HINDI_WORDS.has(word)) hi++;
  }
  if (mr === hi) return null;
  return mr > hi ? 'mr' : 'hi';
}

/**
 * Language of `sentence`. `context` is the reply so far: a short Devanagari
 * sentence with no telling words keeps the language already chosen for the
 * reply, instead of flipping between Hindi and Marathi mid-answer.
 */
export function detectLanguage(
  sentence: string,
  previous: VoiceLanguage | null,
  context = '',
): VoiceLanguage {
  let best: VoiceLanguage = 'en';
  let bestCount = 0;
  for (const [pattern, language] of SCRIPTS) {
    const count = sentence.match(pattern)?.length ?? 0;
    if (count > bestCount) {
      best = language;
      bestCount = count;
    }
  }
  const latin = sentence.match(/[A-Za-z]/g)?.length ?? 0;
  // Mostly Latin letters means English, even with a stray Indic word in it.
  if (latin >= bestCount) return 'en';

  if (best === 'bn' && ASSAMESE.test(sentence)) return 'as';
  if (best === 'hi') {
    return (
      hindiOrMarathi(sentence) ??
      (previous === 'mr' || previous === 'hi' ? previous : null) ??
      hindiOrMarathi(context) ??
      'hi'
    );
  }
  return best;
}
