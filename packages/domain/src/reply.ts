/**
 * Sorts a karigar's free-text or transcribed voice reply into OK, Problem or unclear.
 * Deliberately simple and strict: anything mixed or unknown is "unclear" and goes to the owner.
 * Word lists are drafts until native speakers from the trade check them.
 */
export type ReplyIntent = 'ok' | 'problem' | 'unclear';

const OK = [
  'ok', 'okay', 'okk', 'okey', 'oky', 'okie', 'yes', 'correct', 'right', 'done', 'fine',
  // Malayalam (a speech model often writes "OK" in the script)
  'ശരി', 'ശരിയാണ്', 'ഉവ്വ്', 'അതെ', 'ഓക്കെ', 'sheri', 'shari', 'seri', 'sheriyanu', 'shariyanu', 'sariyanu', 'sariyaanu', 'sheriyaanu',
  // Hindi
  'ठीक', 'ठीक है', 'हाँ', 'हां', 'सही', 'ओके', 'theek', 'thik', 'haan', 'ha', 'sahi',
  // Bengali
  'ঠিক', 'ঠিক আছে', 'হ্যাঁ', 'হাঁ', 'ঠিকাছে', 'ওকে', 'সঠিক', 'thik ache', 'hya', 'hyan',
  // Tamil ("சரியா" alone is a question, so only the whole phrase counts)
  'சரி', 'ஆம்', 'ஆமா', 'சரிதான்', 'ஓகே', 'சரியா இருக்கு', 'sari', 'aam', 'aamaa', 'aama', 'sariyaa irukku', 'sariya irukku',
];

const PROBLEM = [
  'problem', 'wrong', 'incorrect', 'no', 'not', 'mistake', 'less', 'more', 'issue',
  // Malayalam
  'പ്രശ്നം', 'തെറ്റ്', 'തെറ്റാണ്', 'ശരിയല്ല', 'ഇല്ല', 'അല്ല', 'കുറവ്', 'കുറവാണ്', 'കുറവുണ്ട്', 'കൂടുതൽ', 'illa', 'alla', 'thettu', 'thettanu', 'kuravu', 'kuravanu', 'kooduthal',
  // Hindi
  'गलत', 'नहीं', 'समस्या', 'कम', 'ज्यादा', 'गड़बड़', 'galat', 'nahi', 'nahin', 'kam', 'jyada', 'zyada', 'gadbad',
  // Bengali
  'ভুল', 'না', 'নেই', 'নাই', 'সমস্যা', 'কম', 'বেশি', 'bhul', 'na', 'nei', 'kom', 'beshi', 'somossa', 'shomossa',
  // Tamil
  'தவறு', 'தப்பு', 'தப்பா', 'இல்லை', 'பிரச்சனை', 'குறைவு', 'அதிகம்', 'thappu', 'illai', 'kammi', 'kuraivu', 'athigam', 'adhigam',
];

/**
 * A word that turns an OK next to it into its opposite: "not ok", "sheri alla", "sahi nahi",
 * "ঠিক নেই", "சரி இல்லை". Roman "na" is left out: in Hinglish "ok na" asks "OK, right?".
 */
const NEGATES_BEFORE = ['not', 'no', 'never'];
const NEGATES_AFTER = ['alla', 'illa', 'അല്ല', 'ഇല്ല', 'nahi', 'nahin', 'नहीं', 'नही', 'না', 'nei', 'নেই', 'nai', 'নাই', 'illai', 'இல்லை'];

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
  // An OK word with a negation beside it is a problem, never an OK.
  let bareOk = false;
  let negatedOk = false;
  words.forEach((w, i) => {
    if (!OK.includes(w)) return;
    if (NEGATES_BEFORE.includes(words[i - 1] ?? '') || NEGATES_AFTER.includes(words[i + 1] ?? '')) negatedOk = true;
    else bareOk = true;
  });
  const ok = bareOk || OK.some((w) => w.includes(' ') && normal.includes(w) && !NEGATES_AFTER.some((n) => normal.includes(`${w} ${n}`)));
  const problem = negatedOk || has(PROBLEM);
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
