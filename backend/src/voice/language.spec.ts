import { detectLanguage } from './language';

describe('detectLanguage', () => {
  // Real gemini-live-1 replies, from asking in each language.
  it('reads Hindi', () => {
    expect(detectLanguage('मैं मुंबई में सॉफ्टवेयर इंजीनियर हूँ।', null)).toBe(
      'hi',
    );
  });

  it('reads Marathi', () => {
    expect(detectLanguage('मी मुंबईत सॉफ्टवेअर इंजिनिअर आहे.', null)).toBe(
      'mr',
    );
  });

  it('keeps the reply language for a sentence with no telling words', () => {
    expect(detectLanguage('सोप्या भाषेत सांगायचे.', 'mr')).toBe('mr');
  });

  it('reads English, even with a stray Indic word', () => {
    expect(
      detectLanguage('I work as a software engineer in मुंबई.', null),
    ).toBe('en');
  });

  it('reads other scripts', () => {
    expect(detectLanguage('நான் ஒரு மென்பொருள் பொறியாளர்.', null)).toBe('ta');
    expect(detectLanguage('আমি একজন সফটওয়্যার ইঞ্জিনিয়ার।', null)).toBe('bn');
  });
});
