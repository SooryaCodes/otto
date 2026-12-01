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
    .replace(/[.,:;!?।॥"'()]/g, ' ')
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

/** A message that is not about one weighing: a complaint (grievance) or a request to stop messages. */
export type MessageIntent = ReplyIntent | 'complaint' | 'stop';

const COMPLAINT = [
  'complaint', 'complaints', 'complain', 'grievance',
  // Malayalam
  'പരാതി', 'പരാതിയുണ്ട്', 'parathi', 'paraathi', 'paradhi',
  // Hindi
  'शिकायत', 'shikayat', 'shikaayat', 'shikayath', 'sikayat',
  // Bengali
  'অভিযোগ', 'নালিশ', 'abhijog', 'obhijog', 'nalish',
  // Tamil
  'புகார்', 'pugar', 'pugaar', 'pukar', 'pukaar',
];

/** The whole message must be one of these, so "stop" inside a longer sentence never ends messages. */
const STOP = ['stop', 'unsubscribe', 'നിർത്തുക', 'nirthuka', 'बंद करो', 'band karo', 'বন্ধ করুন', 'বন্ধ করো', 'bondho koro', 'நிறுத்து', 'niruthu'];

/**
 * Sorts any free-text message. A complaint wins over everything (it never locks anything and the
 * owner must answer it); "stop" counts only when it is the whole message; the rest is classifyReply.
 */
export function classifyMessage(text: string | null | undefined): MessageIntent {
  if (!text || !text.trim()) return 'unclear';
  const words = tokens(text);
  if (COMPLAINT.some((w) => words.includes(w))) return 'complaint';
  if (STOP.includes(words.join(' '))) return 'stop';
  return classifyReply(text);
}
