/**
 * Sorts a karigar's free-text or transcribed voice reply into OK, Problem or unclear.
 * Deliberately simple and strict: anything mixed or unknown is "unclear" and goes to the owner.
 * Word lists are drafts until native speakers from the trade check them.
 */
export type ReplyIntent = 'ok' | 'problem' | 'unclear';

const OK = [
  'ok', 'okay', 'okk', 'yes', 'correct', 'right', 'done', 'fine',
  // Malayalam
  'ശരി', 'ശരിയാണ്', 'ഉവ്വ്', 'അതെ', 'sheri', 'shari', 'seri',
  // Hindi
  'ठीक', 'ठीक है', 'हाँ', 'हां', 'सही', 'theek', 'thik', 'haan', 'ha', 'sahi',
  // Bengali
  'ঠিক', 'ঠিক আছে', 'হ্যাঁ', 'হাঁ', 'ঠিকাছে', 'thik ache',
  // Tamil
  'சரி', 'ஆம்', 'சரிதான்', 'sari', 'aam',
];

const PROBLEM = [
  'problem', 'wrong', 'no', 'not', 'mistake', 'less', 'more', 'issue',
  // Malayalam
  'പ്രശ്നം', 'തെറ്റ്', 'ഇല്ല', 'അല്ല', 'കുറവ്', 'കൂടുതൽ', 'illa', 'alla', 'thettu',
  // Hindi
  'गलत', 'नहीं', 'समस्या', 'कम', 'ज्यादा', 'galat', 'nahi', 'nahin',
  // Bengali
  'ভুল', 'না', 'সমস্যা', 'কম', 'বেশি', 'bhul', 'na',
  // Tamil
  'தவறு', 'இல்லை', 'பிரச்சனை', 'குறைவு', 'thappu', 'illai',
];

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?।॥"'()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function classifyReply(text: string | null | undefined): ReplyIntent {
  if (!text || !text.trim()) return 'unclear';
  const normal = text.toLowerCase().normalize('NFC');
  const words = tokens(text);
  const has = (list: string[]) => list.some((w) => (w.includes(' ') ? normal.includes(w) : words.includes(w)));
  const ok = has(OK);
  const problem = has(PROBLEM);
  if (ok && !problem) return 'ok';
  if (problem && !ok) return 'problem';
  return 'unclear';
}
