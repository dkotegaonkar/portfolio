"""Which language a sentence is in, as a Maya language code.

Maya needs the language of every request (it decides pronunciation and number
reading), and the LLM answers in whatever language the visitor uses. Indian
languages are written in their own scripts, so the script settles it for every
language except two: Hindi and Marathi share Devanagari, and are told apart by
their most common words. Port of backend/src/voice/language.ts.
"""

import re

SCRIPTS = [
    (re.compile(r"[\u0900-\u097F]"), "hi"),  # Devanagari: Hindi or Marathi, see below
    (re.compile(r"[\u0980-\u09FF]"), "bn"),  # Bengali script; Assamese is told apart below
    (re.compile(r"[\u0A00-\u0A7F]"), "pa"),  # Gurmukhi
    (re.compile(r"[\u0A80-\u0AFF]"), "gu"),
    (re.compile(r"[\u0B00-\u0B7F]"), "or"),
    (re.compile(r"[\u0B80-\u0BFF]"), "ta"),
    (re.compile(r"[\u0C00-\u0C7F]"), "te"),
    (re.compile(r"[\u0C80-\u0CFF]"), "kn"),
    (re.compile(r"[\u0D00-\u0D7F]"), "ml"),
]
ASSAMESE = re.compile(r"[\u09F0\u09F1]")  # ৰ ৱ, never used in Bengali
LATIN = re.compile(r"[A-Za-z]")

MARATHI_WORDS = {
    "आहे", "आहेत", "होते", "होता", "मी", "आम्ही", "तुम्ही", "काय", "नाही", "आणि", "पण",
    "म्हणून", "करतो", "करते", "केले", "माझे", "माझा", "माझी", "तुमचे", "तुमचा", "मध्ये",
    "साठी", "खूप", "असे", "हे", "ते", "तर", "मला",
}
HINDI_WORDS = {
    "है", "हैं", "था", "थे", "मैं", "हम", "आप", "क्या", "नहीं", "और", "लेकिन", "इसलिए",
    "करता", "करती", "किया", "मेरा", "मेरी", "मेरे", "आपका", "में", "के", "लिए", "बहुत",
    "ऐसे", "यह", "वह", "तो", "मुझे", "का", "की", "को",
}
WORD_SPLIT = re.compile(r"[\s,.!?।॥\"'()]+")


def _hindi_or_marathi(text: str) -> str | None:
    words = WORD_SPLIT.split(text)
    mr = sum(w in MARATHI_WORDS for w in words)
    hi = sum(w in HINDI_WORDS for w in words)
    if mr == hi:
        return None
    return "mr" if mr > hi else "hi"


def detect_language(sentence: str, previous: str | None = None, context: str = "") -> str:
    """Language of `sentence`.

    `previous` is the language already chosen for this reply: a short
    Devanagari sentence with no telling words keeps it, instead of flipping
    between Hindi and Marathi mid-answer.
    """
    best, best_count = "en", 0
    for pattern, language in SCRIPTS:
        count = len(pattern.findall(sentence))
        if count > best_count:
            best, best_count = language, count
    # Mostly Latin letters means English, even with a stray Indic word in it.
    if len(LATIN.findall(sentence)) >= best_count:
        return "en"
    if best == "bn" and ASSAMESE.search(sentence):
        return "as"
    if best == "hi":
        return (
            _hindi_or_marathi(sentence)
            or (previous if previous in ("hi", "mr") else None)
            or _hindi_or_marathi(context)
            or "hi"
        )
    return best
