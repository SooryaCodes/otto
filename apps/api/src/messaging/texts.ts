/**
 * Message text for each language. Numbers never change with language.
 * Non-English text is a draft until a native speaker from the trade checks it.
 */
export type Lang = 'en' | 'ml' | 'hi' | 'bn' | 'ta';

export interface ConfirmText {
  weight: string;
  item: string;
  purity: string;
  due: string | null;
  link: string;
  /** Silver lots say silver. Absent: gold. */
  metal?: 'gold' | 'silver';
  /** Touch tested on this weighing, "91.70". */
  touch?: string | null;
  /** Stones handed over, or set in a returned piece: count and carats. */
  stones?: { count: number | null; carats: string } | null;
  /** Net gold in a returned piece with stones (weight is then the gross). */
  net?: string | null;
}

interface DetailWords {
  head: Record<'issue' | 'return', string>;
  gross: string;
  stones: string;
  net: string;
  touch: string;
}

/** Words for the touch and stone details, and the head line for silver. Drafts until checked by the trade. */
const detailWords: Record<Lang, DetailWords> = {
  en: { head: { issue: 'Silver given to you', return: 'Silver you returned' }, gross: 'gross', stones: 'stones', net: 'net', touch: 'touch' },
  ml: { head: { issue: 'നിങ്ങൾക്ക് തന്ന വെള്ളി', return: 'നിങ്ങൾ തിരികെ തന്ന വെള്ളി' }, gross: 'മൊത്തം', stones: 'കല്ല്', net: 'നെറ്റ്', touch: 'മാറ്റ്' },
  hi: { head: { issue: 'आपको दी गई चाँदी', return: 'आपने लौटाई चाँदी' }, gross: 'कुल', stones: 'नग', net: 'नेट', touch: 'टंच' },
  bn: { head: { issue: 'আপনাকে রুপো দেওয়া হলো', return: 'আপনি রুপো ফেরত দিলেন' }, gross: 'মোট', stones: 'পাথর', net: 'নেট', touch: 'টাচ' },
  ta: { head: { issue: 'உங்களுக்கு கொடுத்த வெள்ளி', return: 'நீங்கள் திருப்பிய வெள்ளி' }, gross: 'மொத்தம்', stones: 'கல்', net: 'நிகர', touch: 'மாற்று' },
};

/**
 * "51.100 g gross, stones 24, 7.50 ct, net 49.600 g, touch 91.20": the weight part of a confirm
 * request when the weighing carries touch or stones. Plain weighings keep "62.000 g".
 */
function weightPart(lang: Lang, t: ConfirmText): string {
  const w = detailWords[lang];
  const parts = [t.net ? `${t.weight} g ${w.gross}` : `${t.weight} g`];
  if (t.stones) parts.push(`${w.stones} ${t.stones.count != null ? `${t.stones.count}, ` : ''}${t.stones.carats} ct`);
  if (t.net) parts.push(`${w.net} ${t.net} g`);
  if (t.touch) parts.push(`${w.touch} ${t.touch}`);
  return parts.join(', ');
}

const confirm: Record<Lang, (t: ConfirmText, direction: 'issue' | 'return') => string> = {
  en: (t, d) =>
    `${t.metal === 'silver' ? detailWords.en.head[d] : d === 'issue' ? 'Gold given to you' : 'Gold you returned'}: ${weightPart('en', t)}, ${t.purity}, ${t.item}.${t.due ? ` Due ${t.due}.` : ''}\nReply OK if this is right, or Problem.\n${t.link}`,
  ml: (t, d) =>
    `${t.metal === 'silver' ? detailWords.ml.head[d] : d === 'issue' ? 'നിങ്ങൾക്ക് തന്ന സ്വർണം' : 'നിങ്ങൾ തിരികെ തന്ന സ്വർണം'}: ${weightPart('ml', t)}, ${t.purity}, ${t.item}.${t.due ? ` അവസാന തീയതി ${t.due}.` : ''}\nശരിയാണെങ്കിൽ OK, അല്ലെങ്കിൽ Problem.\n${t.link}`,
  hi: (t, d) =>
    `${t.metal === 'silver' ? detailWords.hi.head[d] : d === 'issue' ? 'आपको दिया गया सोना' : 'आपने लौटाया सोना'}: ${weightPart('hi', t)}, ${t.purity}, ${t.item}.${t.due ? ` तारीख ${t.due}.` : ''}\nसही है तो OK, नहीं तो Problem.\n${t.link}`,
  bn: (t, d) =>
    `${t.metal === 'silver' ? detailWords.bn.head[d] : d === 'issue' ? 'আপনাকে সোনা দেওয়া হলো' : 'আপনি সোনা ফেরত দিলেন'}: ${weightPart('bn', t)}, ${t.purity}, ${t.item}.${t.due ? ` তারিখ ${t.due}.` : ''}\nঠিক থাকলে OK, না হলে Problem.\n${t.link}`,
  ta: (t, d) =>
    `${t.metal === 'silver' ? detailWords.ta.head[d] : d === 'issue' ? 'உங்களுக்கு கொடுத்த தங்கம்' : 'நீங்கள் திருப்பிய தங்கம்'}: ${weightPart('ta', t)}, ${t.purity}, ${t.item}.${t.due ? ` கடைசி தேதி ${t.due}.` : ''}\nசரி என்றால் OK, இல்லையென்றால் Problem.\n${t.link}`,
};

export function confirmText(lang: Lang, direction: 'issue' | 'return', t: ConfirmText): string {
  return confirm[lang](t, direction);
}

/**
 * The approved WhatsApp template has fixed slots (weight, purity, item, due). Touch rides in the
 * purity slot and stones and net in the item slot, so the template needs no new approval.
 */
export function templateSlots(lang: Lang, t: ConfirmText): { purity: string; item: string } {
  const w = detailWords[lang];
  const purity = t.touch ? `${t.purity}, ${w.touch} ${t.touch}` : t.purity;
  const extra: string[] = [];
  if (t.stones) extra.push(`${w.stones} ${t.stones.count != null ? `${t.stones.count}, ` : ''}${t.stones.carats} ct`);
  if (t.net) extra.push(`${w.net} ${t.net} g`);
  return { purity, item: extra.length ? `${t.item} (${extra.join(', ')})` : t.item };
}

export function purityLabel(ppt: number): string {
  const karat: Record<number, string> = { 999: '24K', 916: '22K', 833: '20K', 750: '18K', 585: '14K', 925: 'silver 925' };
  return karat[ppt] ?? `${ppt}/1000`;
}

const reminder: Record<Lang, (item: string, weight: string, link: string) => string> = {
  en: (i, w, l) => `Reminder: please confirm ${w} g for ${i}. Reply OK or Problem.\n${l}`,
  ml: (i, w, l) => `ഓർമ്മപ്പെടുത്തൽ: ${i}, ${w} g ദയവായി ഉറപ്പിക്കുക. OK അല്ലെങ്കിൽ Problem.\n${l}`,
  hi: (i, w, l) => `याद दिलाना: ${i}, ${w} g की पुष्टि करें। OK या Problem.\n${l}`,
  bn: (i, w, l) => `মনে করিয়ে দিচ্ছি: ${i}, ${w} g নিশ্চিত করুন। OK বা Problem.\n${l}`,
  ta: (i, w, l) => `நினைவூட்டல்: ${i}, ${w} g உறுதி செய்யவும். OK அல்லது Problem.\n${l}`,
};

export function reminderText(lang: Lang, item: string, weight: string, link: string): string {
  return reminder[lang](item, weight, link);
}

const replan: Record<Lang, (item: string, due: string) => string> = {
  en: (i, d) => `New plan for ${i}: please finish by ${d}. Reply if this does not work for you.`,
  ml: (i, d) => `${i} പുതിയ പ്ലാൻ: ${d} നുള്ളിൽ തീർക്കുക. പറ്റില്ലെങ്കിൽ മറുപടി അയക്കുക.`,
  hi: (i, d) => `${i} की नई योजना: ${d} तक पूरा करें। न हो सके तो जवाब दें।`,
  bn: (i, d) => `${i} নতুন পরিকল্পনা: ${d} এর মধ্যে শেষ করুন। না হলে উত্তর দিন।`,
  ta: (i, d) => `${i} புதிய திட்டம்: ${d} க்குள் முடிக்கவும். முடியாவிட்டால் பதில் அனுப்பவும்.`,
};

export function replanText(lang: Lang, item: string, due: string): string {
  return replan[lang](item, due);
}

const readBack: Record<Lang, (heard: string, decision: 'OK' | 'Problem', weight: string, item: string) => string> = {
  en: (h, d, w, i) => `We heard: "${h}"\nThat sounds like ${d} for ${w} g, ${i}.\nTap a button to confirm. A voice note alone does not lock anything.`,
  ml: (h, d, w, i) => `ഞങ്ങൾ കേട്ടത്: "${h}"\n${w} g, ${i}: ${d} എന്നാണ് മനസ്സിലായത്.\nഉറപ്പിക്കാൻ ബട്ടൺ അമർത്തുക. വോയ്സ് മെസേജ് മാത്രം കൊണ്ട് ഒന്നും ലോക്ക് ആകില്ല.`,
  hi: (h, d, w, i) => `हमने सुना: "${h}"\n${w} g, ${i}: ${d} समझा।\nपक्का करने के लिए बटन दबाएँ। सिर्फ़ आवाज़ से कुछ लॉक नहीं होता।`,
  bn: (h, d, w, i) => `আমরা শুনেছি: "${h}"\n${w} g, ${i}: ${d} বুঝেছি।\nনিশ্চিত করতে বোতাম টিপুন। শুধু ভয়েস দিয়ে কিছু লক হয় না।`,
  ta: (h, d, w, i) => `நாங்கள் கேட்டது: "${h}"\n${w} g, ${i}: ${d} என்று புரிந்தது.\nஉறுதி செய்ய பொத்தானை அழுத்தவும். குரல் செய்தி மட்டும் எதையும் பூட்டாது.`,
};

/** After a voice reply: what we heard, read back, with OK and Problem buttons. Only a tap locks. */
export function readBackText(lang: Lang, heard: string, decision: 'ok' | 'problem', weight: string, item: string): string {
  const short = heard.length > 200 ? `${heard.slice(0, 200)}...` : heard;
  return readBack[lang](short, decision === 'ok' ? 'OK' : 'Problem', weight, item);
}

const receipt: Record<Lang, (weight: string, item: string, held: string, workshop: string) => string> = {
  en: (w, i, h, ws) => `Locked: ${w} g, ${i}. Signed by both sides.\nYou now hold ${h} g of pure gold for ${ws}.`,
  ml: (w, i, h, ws) => `ലോക്ക് ചെയ്തു: ${w} g, ${i}. രണ്ടുപേരും ഉറപ്പിച്ചു.\n${ws} ന്റെ ${h} g ശുദ്ധ സ്വർണം ഇപ്പോൾ നിങ്ങളുടെ കയ്യിൽ ഉണ്ട്.`,
  hi: (w, i, h, ws) => `लॉक हुआ: ${w} g, ${i}. दोनों तरफ़ से पक्का।\nअब आपके पास ${ws} का ${h} g शुद्ध सोना है।`,
  bn: (w, i, h, ws) => `লক হলো: ${w} g, ${i}. দুই পক্ষই নিশ্চিত করেছে।\nএখন আপনার কাছে ${ws} এর ${h} g খাঁটি সোনা আছে।`,
  ta: (w, i, h, ws) => `பூட்டப்பட்டது: ${w} g, ${i}. இருவரும் உறுதி செய்தனர்.\nஇப்போது உங்களிடம் ${ws} இன் ${h} g சுத்த தங்கம் உள்ளது.`,
};

const receiptSilver: Record<Lang, (weight: string, item: string, held: string, workshop: string) => string> = {
  en: (w, i, h, ws) => `Locked: ${w} g, ${i}. Signed by both sides.\nYou now hold ${h} g of pure silver for ${ws}.`,
  ml: (w, i, h, ws) => `ലോക്ക് ചെയ്തു: ${w} g, ${i}. രണ്ടുപേരും ഉറപ്പിച്ചു.\n${ws} ന്റെ ${h} g ശുദ്ധ വെള്ളി ഇപ്പോൾ നിങ്ങളുടെ കയ്യിൽ ഉണ്ട്.`,
  hi: (w, i, h, ws) => `लॉक हुआ: ${w} g, ${i}. दोनों तरफ़ से पक्का।\nअब आपके पास ${ws} की ${h} g शुद्ध चाँदी है।`,
  bn: (w, i, h, ws) => `লক হলো: ${w} g, ${i}. দুই পক্ষই নিশ্চিত করেছে।\nএখন আপনার কাছে ${ws} এর ${h} g খাঁটি রুপো আছে।`,
  ta: (w, i, h, ws) => `பூட்டப்பட்டது: ${w} g, ${i}. இருவரும் உறுதி செய்தனர்.\nஇப்போது உங்களிடம் ${ws} இன் ${h} g சுத்த வெள்ளி உள்ளது.`,
};

/** Sent to the karigar after every lock: what was locked and what he now holds, in that lot's metal. */
export function receiptText(lang: Lang, weight: string, item: string, held: string, workshop: string, metal: 'gold' | 'silver' = 'gold'): string {
  return (metal === 'silver' ? receiptSilver : receipt)[lang](weight, item, held, workshop);
}

const numberChanged: Record<Lang, (ws: string, from: string, to: string) => string> = {
  en: (ws, f, t) => `${ws} changed your WhatsApp number in Otto from ${f} to ${t}. If you did not ask for this, ask them to change it back. Every change is kept in the log.`,
  ml: (ws, f, t) => `${ws} Otto-യിൽ നിങ്ങളുടെ WhatsApp നമ്പർ ${f} ൽ നിന്ന് ${t} ആക്കി. നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ തിരികെ മാറ്റാൻ പറയുക. എല്ലാ മാറ്റങ്ങളും രേഖയിൽ ഉണ്ട്.`,
  hi: (ws, f, t) => `${ws} ने Otto में आपका WhatsApp नंबर ${f} से ${t} कर दिया। अगर आपने नहीं कहा था, तो वापस बदलने को कहें। हर बदलाव रिकॉर्ड में रहता है।`,
  bn: (ws, f, t) => `${ws} Otto-তে আপনার WhatsApp নম্বর ${f} থেকে ${t} করেছে। আপনি না বলে থাকলে আগের মতো করতে বলুন। প্রতিটি বদল লগে থাকে।`,
  ta: (ws, f, t) => `${ws} Otto-வில் உங்கள் WhatsApp எண்ணை ${f} இலிருந்து ${t} ஆக மாற்றியது. நீங்கள் கேட்கவில்லை என்றால் மீண்டும் மாற்றச் சொல்லுங்கள். ஒவ்வொரு மாற்றமும் பதிவில் இருக்கும்.`,
};

/** Only the last four digits are shown, so the message does not spread full numbers. */
export function maskNumber(n: string | null): string {
  if (!n) return 'none';
  const digits = n.replace(/[^0-9]/g, '');
  return `****${digits.slice(-4)}`;
}

/** Sent to both the old and the new number when the workshop changes a person's WhatsApp number. */
export function numberChangedText(lang: Lang, workshop: string, from: string | null, to: string | null): string {
  return numberChanged[lang](workshop, maskNumber(from), maskNumber(to));
}

const termsChanged: Record<Lang, (ws: string, lines: string) => string> = {
  en: (ws, l) => `${ws} changed your terms in Otto:\n${l}\nEvery change is kept in the log.`,
  ml: (ws, l) => `${ws} Otto-യിൽ നിങ്ങളുടെ നിബന്ധനകൾ മാറ്റി:\n${l}\nഎല്ലാ മാറ്റങ്ങളും രേഖയിൽ ഉണ്ട്.`,
  hi: (ws, l) => `${ws} ने Otto में आपकी शर्तें बदलीं:\n${l}\nहर बदलाव रिकॉर्ड में रहता है।`,
  bn: (ws, l) => `${ws} Otto-তে আপনার শর্ত বদলেছে:\n${l}\nপ্রতিটি বদল লগে থাকে।`,
  ta: (ws, l) => `${ws} Otto-வில் உங்கள் நிபந்தனைகளை மாற்றியது:\n${l}\nஒவ்வொரு மாற்றமும் பதிவில் இருக்கும்.`,
};

/** One line per changed term, numbers only, e.g. "wastage 0.50% → 0.40%". */
export function termsChangedText(lang: Lang, workshop: string, lines: string[]): string {
  return termsChanged[lang](workshop, lines.join('\n'));
}

/** His bench PIN signs for him at the tablet, so he is told whenever someone sets a new one. */
const pinChanged: Record<Lang, string> = {
  en: "Your bench PIN was changed. If you did not ask for this, reply 'complaint'.",
  ml: "നിങ്ങളുടെ ബെഞ്ച് PIN മാറ്റി. നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ 'പരാതി' എന്ന് മറുപടി അയക്കുക.",
  hi: "आपका बेंच PIN बदला गया। अगर आपने यह नहीं कहा था, तो 'शिकायत' लिखकर जवाब दें।",
  bn: "আপনার বেঞ্চ PIN বদলানো হয়েছে। আপনি না চেয়ে থাকলে 'অভিযোগ' লিখে উত্তর দিন।",
  ta: "உங்கள் பெஞ்ச் PIN மாற்றப்பட்டது. நீங்கள் கேட்கவில்லை என்றால் 'புகார்' என்று பதில் அனுப்புங்கள்.",
};

export function pinChangedLine(lang: Lang): string {
  return pinChanged[lang];
}

/** Silver has its own labour rate; "not set" means silver lots carry no labour until one is agreed. */
const silverLabour: Record<Lang, { label: string; none: string }> = {
  en: { label: 'silver labour', none: 'not set' },
  ml: { label: 'വെള്ളി കൂലി', none: 'നിശ്ചയിച്ചിട്ടില്ല' },
  hi: { label: 'चाँदी की मज़दूरी', none: 'तय नहीं' },
  bn: { label: 'রুপোর মজুরি', none: 'ঠিক হয়নি' },
  ta: { label: 'வெள்ளி கூலி', none: 'நிர்ணயிக்கவில்லை' },
};

/** "silver labour not set → ₹15.00/g", in his language. Rates are paise per gram; null is not set. */
export function silverLabourLine(lang: Lang, from: number | null, to: number | null): string {
  const w = silverLabour[lang];
  const rate = (p: number | null) => (p == null ? w.none : `₹${(p / 100).toFixed(2)}/g`);
  return `${w.label} ${rate(from)} → ${rate(to)}`;
}

// Money entries: advances and part payments the karigar confirms like a weighing.

export type MoneyKindText = 'advance' | 'part_payment' | 'payment';

const moneyKind: Record<Lang, Record<MoneyKindText, string>> = {
  en: { advance: 'advance', part_payment: 'part payment', payment: 'settlement payment' },
  ml: { advance: 'അഡ്വാൻസ്', part_payment: 'ഭാഗിക പണം', payment: 'സെറ്റിൽമെന്റ് പണം' },
  hi: { advance: 'एडवांस', part_payment: 'आंशिक भुगतान', payment: 'हिसाब का भुगतान' },
  bn: { advance: 'অগ্রিম', part_payment: 'আংশিক টাকা', payment: 'হিসাবের টাকা' },
  ta: { advance: 'முன்பணம்', part_payment: 'பகுதி பணம்', payment: 'கணக்குப் பணம்' },
};

/** "advance" or "part payment" in his language. */
export function moneyKindText(lang: Lang, kind: MoneyKindText): string {
  return moneyKind[lang][kind];
}

export interface MoneyConfirmText {
  workshop: string;
  kind: MoneyKindText;
  amount: string;
  date: string;
  note: string | null;
  link: string;
}

const moneyConfirm: Record<Lang, (t: MoneyConfirmText, kind: string) => string> = {
  en: (t, k) => `Money from ${t.workshop}: ${k} ${t.amount}, given on ${t.date}.${t.note ? ` "${t.note}"` : ''}\nReply OK if you got it, or Problem.\n${t.link}`,
  ml: (t, k) => `${t.workshop} ൽ നിന്ന് പണം: ${k} ${t.amount}, ${t.date} ന് തന്നു.${t.note ? ` "${t.note}"` : ''}\nകിട്ടിയെങ്കിൽ OK, അല്ലെങ്കിൽ Problem.\n${t.link}`,
  hi: (t, k) => `${t.workshop} से पैसे: ${k} ${t.amount}, ${t.date} को दिए।${t.note ? ` "${t.note}"` : ''}\nमिले हैं तो OK, नहीं तो Problem.\n${t.link}`,
  bn: (t, k) => `${t.workshop} থেকে টাকা: ${k} ${t.amount}, ${t.date} তারিখে দেওয়া।${t.note ? ` "${t.note}"` : ''}\nপেয়ে থাকলে OK, না হলে Problem.\n${t.link}`,
  ta: (t, k) => `${t.workshop} இடமிருந்து பணம்: ${k} ${t.amount}, ${t.date} அன்று கொடுத்தது.${t.note ? ` "${t.note}"` : ''}\nகிடைத்திருந்தால் OK, இல்லையென்றால் Problem.\n${t.link}`,
};

/** Asks the karigar to confirm money he was given, with a signed link as fallback. */
export function moneyConfirmText(lang: Lang, t: MoneyConfirmText): string {
  return moneyConfirm[lang](t, moneyKindText(lang, t.kind));
}

const moneyReadBack: Record<Lang, (heard: string, decision: 'OK' | 'Problem', what: string) => string> = {
  en: (h, d, w) => `We heard: "${h}"\nThat sounds like ${d} for ${w}.\nTap a button to confirm. A voice note alone does not lock anything.`,
  ml: (h, d, w) => `ഞങ്ങൾ കേട്ടത്: "${h}"\n${w}: ${d} എന്നാണ് മനസ്സിലായത്.\nഉറപ്പിക്കാൻ ബട്ടൺ അമർത്തുക. വോയ്സ് മെസേജ് മാത്രം കൊണ്ട് ഒന്നും ലോക്ക് ആകില്ല.`,
  hi: (h, d, w) => `हमने सुना: "${h}"\n${w}: ${d} समझा।\nपक्का करने के लिए बटन दबाएँ। सिर्फ़ आवाज़ से कुछ लॉक नहीं होता।`,
  bn: (h, d, w) => `আমরা শুনেছি: "${h}"\n${w}: ${d} বুঝেছি।\nনিশ্চিত করতে বোতাম টিপুন। শুধু ভয়েস দিয়ে কিছু লক হয় না।`,
  ta: (h, d, w) => `நாங்கள் கேட்டது: "${h}"\n${w}: ${d} என்று புரிந்தது.\nஉறுதி செய்ய பொத்தானை அழுத்தவும். குரல் செய்தி மட்டும் எதையும் பூட்டாது.`,
};

/** After a voice reply about money: what we heard, read back, with buttons. Only a tap locks. */
export function moneyReadBackText(lang: Lang, heard: string, decision: 'ok' | 'problem', kind: MoneyKindText, amount: string): string {
  const short = heard.length > 200 ? `${heard.slice(0, 200)}...` : heard;
  return moneyReadBack[lang](short, decision === 'ok' ? 'OK' : 'Problem', `${moneyKindText(lang, kind)} ${amount}`);
}

const moneyReceipt: Record<Lang, (what: string, date: string, total: string, ws: string) => string> = {
  en: (w, d, t, ws) => `Locked: ${w}, ${d}. Signed by both sides.\nMoney you got from ${ws} since your last settlement: ${t}. It is taken off your labour at settlement.`,
  ml: (w, d, t, ws) => `ലോക്ക് ചെയ്തു: ${w}, ${d}. രണ്ടുപേരും ഉറപ്പിച്ചു.\nകഴിഞ്ഞ സെറ്റിൽമെന്റിന് ശേഷം ${ws} ൽ നിന്ന് കിട്ടിയ പണം: ${t}. ഇത് സെറ്റിൽമെന്റിൽ കൂലിയിൽ നിന്ന് കുറയ്ക്കും.`,
  hi: (w, d, t, ws) => `लॉक हुआ: ${w}, ${d}. दोनों तरफ़ से पक्का।\nपिछले हिसाब के बाद ${ws} से मिले पैसे: ${t}. हिसाब के समय यह मज़दूरी से कटेगा।`,
  bn: (w, d, t, ws) => `লক হলো: ${w}, ${d}. দুই পক্ষই নিশ্চিত করেছে।\nগত হিসাবের পর ${ws} থেকে পাওয়া টাকা: ${t}. হিসাবের সময় এটা মজুরি থেকে কাটা হবে।`,
  ta: (w, d, t, ws) => `பூட்டப்பட்டது: ${w}, ${d}. இருவரும் உறுதி செய்தனர்.\nகடந்த கணக்குக்குப் பிறகு ${ws} இடமிருந்து பெற்ற பணம்: ${t}. கணக்கின் போது இது கூலியிலிருந்து கழிக்கப்படும்.`,
};

/** Sent after a money entry locks: what was locked and everything given since the last settlement. */
export function moneyReceiptText(lang: Lang, kind: MoneyKindText, amount: string, date: string, sinceSettlement: string, workshop: string): string {
  return moneyReceipt[lang](`${moneyKindText(lang, kind)} ${amount}`, date, sinceSettlement, workshop);
}

// Payments against a settlement he approved: confirmed like any money, then a receipt with paid and left.

export type PaymentModeText = 'cash' | 'bank_transfer' | 'upi';

const paymentMode: Record<Lang, Record<PaymentModeText, string>> = {
  en: { cash: 'cash', bank_transfer: 'bank transfer', upi: 'UPI' },
  ml: { cash: 'ക്യാഷ്', bank_transfer: 'ബാങ്ക് ട്രാൻസ്ഫർ', upi: 'UPI' },
  hi: { cash: 'नकद', bank_transfer: 'बैंक ट्रांसफ़र', upi: 'UPI' },
  bn: { cash: 'নগদ', bank_transfer: 'ব্যাংক ট্রান্সফার', upi: 'UPI' },
  ta: { cash: 'ரொக்கம்', bank_transfer: 'வங்கி பரிமாற்றம்', upi: 'UPI' },
};

/** "cash", "bank transfer" or "UPI" in his language. */
export function paymentModeText(lang: Lang, mode: PaymentModeText): string {
  return paymentMode[lang][mode];
}

export interface PaymentConfirmText {
  workshop: string;
  amount: string;
  mode: PaymentModeText;
  date: string;
  reference: string | null;
  /** TDS taken off this payment, as the owner wrote it; null when none. */
  tds: string | null;
  link: string;
}

const paymentConfirm: Record<Lang, (t: PaymentConfirmText, mode: string) => string> = {
  en: (t, m) => `Payment from ${t.workshop} for your settlement: ${t.amount} by ${m} on ${t.date}.${t.reference ? ` Reference ${t.reference}.` : ''}${t.tds ? ` TDS ${t.tds} taken off and paid for you.` : ''}\nReply OK if you got it, or Problem.\n${t.link}`,
  ml: (t, m) => `${t.workshop} ൽ നിന്ന് സെറ്റിൽമെന്റ് പണം: ${t.amount}, ${m}, ${t.date}.${t.reference ? ` റഫറൻസ് ${t.reference}.` : ''}${t.tds ? ` TDS ${t.tds} കുറച്ച് നിങ്ങൾക്കായി അടച്ചു.` : ''}\nകിട്ടിയെങ്കിൽ OK, അല്ലെങ്കിൽ Problem.\n${t.link}`,
  hi: (t, m) => `${t.workshop} से हिसाब का भुगतान: ${t.amount}, ${m}, ${t.date} को।${t.reference ? ` रेफ़रेंस ${t.reference}.` : ''}${t.tds ? ` TDS ${t.tds} काटकर आपके लिए जमा किया।` : ''}\nमिले हैं तो OK, नहीं तो Problem.\n${t.link}`,
  bn: (t, m) => `${t.workshop} থেকে হিসাবের টাকা: ${t.amount}, ${m}, ${t.date} তারিখে।${t.reference ? ` রেফারেন্স ${t.reference}।` : ''}${t.tds ? ` TDS ${t.tds} কেটে আপনার হয়ে জমা দেওয়া হয়েছে।` : ''}\nপেয়ে থাকলে OK, না হলে Problem.\n${t.link}`,
  ta: (t, m) => `${t.workshop} இடமிருந்து கணக்குப் பணம்: ${t.amount}, ${m}, ${t.date} அன்று.${t.reference ? ` குறிப்பு எண் ${t.reference}.` : ''}${t.tds ? ` TDS ${t.tds} பிடித்து உங்களுக்காகச் செலுத்தப்பட்டது.` : ''}\nகிடைத்திருந்தால் OK, இல்லையென்றால் Problem.\n${t.link}`,
};

/** Asks him to confirm a payment against his settlement, with the signed link as fallback. */
export function paymentConfirmText(lang: Lang, t: PaymentConfirmText): string {
  return paymentConfirm[lang](t, paymentModeText(lang, t.mode));
}

const paymentReceipt: Record<Lang, (amount: string, date: string, paid: string, left: string, ws: string) => string> = {
  en: (a, d, p, l, ws) => `Locked: settlement payment ${a}, ${d}. Signed by both sides.\nPaid by ${ws} on this settlement so far: ${p}. Left to pay: ${l}.`,
  ml: (a, d, p, l, ws) => `ലോക്ക് ചെയ്തു: സെറ്റിൽമെന്റ് പണം ${a}, ${d}. രണ്ടുപേരും ഉറപ്പിച്ചു.\nഈ സെറ്റിൽമെന്റിൽ ${ws} ഇതുവരെ തന്നത്: ${p}. ഇനി കിട്ടാനുള്ളത്: ${l}.`,
  hi: (a, d, p, l, ws) => `लॉक हुआ: हिसाब का भुगतान ${a}, ${d}. दोनों तरफ़ से पक्का।\nइस हिसाब पर ${ws} ने अब तक दिया: ${p}. बाकी: ${l}.`,
  bn: (a, d, p, l, ws) => `লক হলো: হিসাবের টাকা ${a}, ${d}. দুই পক্ষই নিশ্চিত করেছে।\nএই হিসাবে ${ws} এ পর্যন্ত দিয়েছে: ${p}. বাকি: ${l}.`,
  ta: (a, d, p, l, ws) => `பூட்டப்பட்டது: கணக்குப் பணம் ${a}, ${d}. இருவரும் உறுதி செய்தனர்.\nஇந்தக் கணக்கில் ${ws} இதுவரை கொடுத்தது: ${p}. மீதம்: ${l}.`,
};

/** Sent after a payment locks: what was locked, what the settlement has been paid so far, and what is left. */
export function paymentReceiptText(lang: Lang, amount: string, date: string, paid: string, left: string, workshop: string): string {
  return paymentReceipt[lang](amount, date, paid, left, workshop);
}

// Number changes: the karigar confirms from his old number or at the bench.

const numberAsk: Record<Lang, (ws: string, to: string) => string> = {
  en: (ws, to) => `${ws} wants to move your Otto messages to a new WhatsApp number, ${to}. Tap OK if this is your new number. Tap Problem if you did not ask for this. Nothing changes until you answer.`,
  ml: (ws, to) => `${ws} നിങ്ങളുടെ Otto സന്ദേശങ്ങൾ പുതിയ WhatsApp നമ്പറിലേക്ക് (${to}) മാറ്റാൻ ആവശ്യപ്പെടുന്നു. ഇത് നിങ്ങളുടെ പുതിയ നമ്പറാണെങ്കിൽ OK അമർത്തുക. നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ Problem അമർത്തുക. നിങ്ങൾ മറുപടി നൽകുന്നത് വരെ ഒന്നും മാറില്ല.`,
  hi: (ws, to) => `${ws} आपके Otto संदेश नए WhatsApp नंबर ${to} पर भेजना चाहता है। यह आपका नया नंबर है तो OK दबाएँ। आपने नहीं कहा था तो Problem दबाएँ। आपके जवाब तक कुछ नहीं बदलेगा।`,
  bn: (ws, to) => `${ws} আপনার Otto বার্তা নতুন WhatsApp নম্বর ${to}-এ পাঠাতে চায়। এটা আপনার নতুন নম্বর হলে OK টিপুন। আপনি না বলে থাকলে Problem টিপুন। আপনার উত্তর না পাওয়া পর্যন্ত কিছু বদলাবে না।`,
  ta: (ws, to) => `${ws} உங்கள் Otto செய்திகளை புதிய WhatsApp எண் ${to} க்கு மாற்ற விரும்புகிறது. இது உங்கள் புதிய எண் என்றால் OK அழுத்தவும். நீங்கள் கேட்கவில்லை என்றால் Problem அழுத்தவும். நீங்கள் பதில் சொல்லும் வரை எதுவும் மாறாது.`,
};

/** Sent to the old number with OK and Problem buttons. */
export function numberChangeAskText(lang: Lang, workshop: string, to: string | null): string {
  return numberAsk[lang](workshop, maskNumber(to));
}

const numberNotice: Record<Lang, (ws: string, to: string) => string> = {
  en: (ws, to) => `${ws} asked to move your Otto messages to this number (${to}). It changes only when you confirm from your old number, or at the bench with your PIN.`,
  ml: (ws, to) => `${ws} നിങ്ങളുടെ Otto സന്ദേശങ്ങൾ ഈ നമ്പറിലേക്ക് (${to}) മാറ്റാൻ ആവശ്യപ്പെട്ടു. പഴയ നമ്പറിൽ നിന്നോ ബെഞ്ചിൽ PIN ഉപയോഗിച്ചോ നിങ്ങൾ ഉറപ്പിച്ചാൽ മാത്രമേ മാറുകയുള്ളൂ.`,
  hi: (ws, to) => `${ws} ने आपके Otto संदेश इस नंबर (${to}) पर भेजने को कहा है। यह तभी बदलेगा जब आप पुराने नंबर से या बेंच पर अपने PIN से पक्का करेंगे।`,
  bn: (ws, to) => `${ws} আপনার Otto বার্তা এই নম্বরে (${to}) পাঠাতে বলেছে। আপনি পুরনো নম্বর থেকে বা বেঞ্চে PIN দিয়ে নিশ্চিত করলে তবেই বদলাবে।`,
  ta: (ws, to) => `${ws} உங்கள் Otto செய்திகளை இந்த எண்ணுக்கு (${to}) மாற்றக் கேட்டுள்ளது. பழைய எண்ணிலிருந்து அல்லது பெஞ்சில் உங்கள் PIN மூலம் உறுதி செய்தால் மட்டுமே மாறும்.`,
};

/** Sent to the proposed number: it does not count until he confirms elsewhere. */
export function numberChangeNoticeText(lang: Lang, workshop: string, to: string | null): string {
  return numberNotice[lang](workshop, maskNumber(to));
}

const numberDone: Record<Lang, (ws: string, from: string, to: string) => string> = {
  en: (ws, f, t) => `Your WhatsApp number for ${ws} in Otto is now ${t} (was ${f}). You confirmed it. Every change is kept in the log.`,
  ml: (ws, f, t) => `Otto-യിൽ ${ws} നുള്ള നിങ്ങളുടെ WhatsApp നമ്പർ ഇപ്പോൾ ${t} ആണ് (മുമ്പ് ${f}). നിങ്ങൾ ഉറപ്പിച്ചു. എല്ലാ മാറ്റങ്ങളും രേഖയിൽ ഉണ്ട്.`,
  hi: (ws, f, t) => `Otto में ${ws} के लिए आपका WhatsApp नंबर अब ${t} है (पहले ${f})। आपने पक्का किया। हर बदलाव रिकॉर्ड में रहता है।`,
  bn: (ws, f, t) => `Otto-তে ${ws}-এর জন্য আপনার WhatsApp নম্বর এখন ${t} (আগে ${f})। আপনি নিশ্চিত করেছেন। প্রতিটি বদল লগে থাকে।`,
  ta: (ws, f, t) => `Otto-வில் ${ws} க்கான உங்கள் WhatsApp எண் இப்போது ${t} (முன்பு ${f}). நீங்கள் உறுதி செய்தீர்கள். ஒவ்வொரு மாற்றமும் பதிவில் இருக்கும்.`,
};

/** Sent to both numbers once he confirms. */
export function numberChangeDoneText(lang: Lang, workshop: string, from: string | null, to: string | null): string {
  return numberDone[lang](workshop, maskNumber(from), maskNumber(to));
}

const numberForced: Record<Lang, (ws: string, from: string, to: string, reason: string) => string> = {
  en: (ws, f, t, r) => `${ws} changed your WhatsApp number in Otto from ${f} to ${t} without your confirmation. Their reason: "${r}". If you did not ask for this, tell them. Every change is kept in the log.`,
  ml: (ws, f, t, r) => `നിങ്ങളുടെ ഉറപ്പില്ലാതെ ${ws} Otto-യിൽ നിങ്ങളുടെ WhatsApp നമ്പർ ${f} ൽ നിന്ന് ${t} ആക്കി. കാരണം: "${r}". നിങ്ങൾ ആവശ്യപ്പെട്ടതല്ലെങ്കിൽ അവരോട് പറയുക. എല്ലാ മാറ്റങ്ങളും രേഖയിൽ ഉണ്ട്.`,
  hi: (ws, f, t, r) => `${ws} ने आपकी पुष्टि के बिना Otto में आपका WhatsApp नंबर ${f} से ${t} कर दिया। कारण: "${r}". अगर आपने नहीं कहा था, तो उन्हें बताएँ। हर बदलाव रिकॉर्ड में रहता है।`,
  bn: (ws, f, t, r) => `${ws} আপনার নিশ্চিতকরণ ছাড়াই Otto-তে আপনার WhatsApp নম্বর ${f} থেকে ${t} করেছে। কারণ: "${r}". আপনি না বলে থাকলে তাদের জানান। প্রতিটি বদল লগে থাকে।`,
  ta: (ws, f, t, r) => `உங்கள் உறுதி இல்லாமல் ${ws} Otto-வில் உங்கள் WhatsApp எண்ணை ${f} இலிருந்து ${t} ஆக மாற்றியது. காரணம்: "${r}". நீங்கள் கேட்கவில்லை என்றால் அவர்களிடம் சொல்லுங்கள். ஒவ்வொரு மாற்றமும் பதிவில் இருக்கும்.`,
};

/** Sent to both numbers when the owner forces a change because the old phone is lost. */
export function numberChangeForcedText(lang: Lang, workshop: string, from: string | null, to: string | null, reason: string): string {
  const short = reason.length > 300 ? `${reason.slice(0, 300)}...` : reason;
  return numberForced[lang](workshop, maskNumber(from), maskNumber(to), short);
}

const numberRefused: Record<Lang, (ws: string, from: string, to: string) => string> = {
  en: (ws, f, t) => `You said Problem, so your WhatsApp number for ${ws} stays ${f}. The new number ${t} was not added.`,
  ml: (ws, f, t) => `നിങ്ങൾ Problem എന്ന് പറഞ്ഞു, അതിനാൽ ${ws} നുള്ള നിങ്ങളുടെ WhatsApp നമ്പർ ${f} ആയി തുടരും. പുതിയ നമ്പർ ${t} ചേർത്തില്ല.`,
  hi: (ws, f, t) => `आपने Problem कहा, इसलिए ${ws} के लिए आपका WhatsApp नंबर ${f} ही रहेगा। नया नंबर ${t} नहीं जोड़ा गया।`,
  bn: (ws, f, t) => `আপনি Problem বলেছেন, তাই ${ws}-এর জন্য আপনার WhatsApp নম্বর ${f} থাকবে। নতুন নম্বর ${t} যোগ হয়নি।`,
  ta: (ws, f, t) => `நீங்கள் Problem என்று சொன்னீர்கள், அதனால் ${ws} க்கான உங்கள் WhatsApp எண் ${f} ஆகவே இருக்கும். புதிய எண் ${t} சேர்க்கப்படவில்லை.`,
};

/** Sent to the old number when he refuses the change. */
export function numberChangeRefusedText(lang: Lang, workshop: string, from: string | null, to: string | null): string {
  return numberRefused[lang](workshop, maskNumber(from), maskNumber(to));
}

// Settlements: what the karigar is paid, with money already given taken off line by line.

const settlementReady: Record<Lang, (labour: string, given: string | null, net: string, link: string) => string> = {
  en: (l, g, n, k) => `Settlement ready: labour ${l}.${g ? ` Money already given: ${g}.` : ''} To you: ${n}.\nPlease check each line and approve or question it.\n${k}`,
  ml: (l, g, n, k) => `സെറ്റിൽമെന്റ് തയ്യാർ: കൂലി ${l}.${g ? ` മുമ്പ് തന്ന പണം: ${g}.` : ''} നിങ്ങൾക്ക്: ${n}.\nഓരോ വരിയും നോക്കി അംഗീകരിക്കുക അല്ലെങ്കിൽ ചോദ്യം ചെയ്യുക.\n${k}`,
  hi: (l, g, n, k) => `हिसाब तैयार: मज़दूरी ${l}.${g ? ` पहले दिए पैसे: ${g}.` : ''} आपको: ${n}.\nहर लाइन देखें, फिर मंज़ूर करें या सवाल पूछें।\n${k}`,
  bn: (l, g, n, k) => `হিসাব তৈরি: মজুরি ${l}.${g ? ` আগে দেওয়া টাকা: ${g}.` : ''} আপনার পাওনা: ${n}.\nপ্রতিটি লাইন দেখে মেনে নিন বা প্রশ্ন করুন।\n${k}`,
  ta: (l, g, n, k) => `கணக்கு தயார்: கூலி ${l}.${g ? ` முன்பே கொடுத்த பணம்: ${g}.` : ''} உங்களுக்கு: ${n}.\nஒவ்வொரு வரியையும் பார்த்து ஏற்கவும் அல்லது கேள்வி கேட்கவும்.\n${k}`,
};

/** Sent when the owner approves a settlement. `given` is null when no money was given before it. */
export function settlementReadyText(lang: Lang, labour: string, given: string | null, net: string, link: string): string {
  return settlementReady[lang](labour, given, net, link);
}

/** A weight as people say it: "62.000" is "62", "61.470" is "61.47". Digits stay digits in every language. */
export function spokenWeight(weight: string): string {
  return weight.includes('.') ? weight.replace(/0+$/, '').replace(/\.$/, '') : weight;
}

const GRAMS: Record<Lang, string> = { en: 'grams', ml: 'ഗ്രാം', hi: 'ग्राम', bn: 'গ্রাম', ta: 'கிராம்' };

/**
 * The receipt as a voice note says it: the same words as receiptText (gold or silver), with weights
 * as people say them and "g" read as grams in his language.
 */
export function spokenReceiptText(lang: Lang, weight: string, item: string, held: string, workshop: string, metal: 'gold' | 'silver' = 'gold'): string {
  return receiptText(lang, spokenWeight(weight), item, spokenWeight(held), workshop, metal)
    .replace(/(\d) g\b/g, `$1 ${GRAMS[lang]}`)
    .replace(/\n/g, ' ');
}

const awayReplan: Record<Lang, (item: string, due: string, from: string, to: string) => string> = {
  en: (i, d, f, t) => `You are away from ${f} to ${t}. New plan for ${i}: please finish by ${d}. Reply if this does not work for you.`,
  ml: (i, d, f, t) => `${f} മുതൽ ${t} വരെ നിങ്ങൾ ഇവിടെ ഇല്ല. ${i} പുതിയ പ്ലാൻ: ${d} നുള്ളിൽ തീർക്കുക. പറ്റില്ലെങ്കിൽ മറുപടി അയക്കുക.`,
  hi: (i, d, f, t) => `आप ${f} से ${t} तक बाहर हैं। ${i} की नई योजना: ${d} तक पूरा करें। न हो सके तो जवाब दें।`,
  bn: (i, d, f, t) => `আপনি ${f} থেকে ${t} পর্যন্ত বাইরে। ${i} নতুন পরিকল্পনা: ${d} এর মধ্যে শেষ করুন। না হলে উত্তর দিন।`,
  ta: (i, d, f, t) => `நீங்கள் ${f} முதல் ${t} வரை வெளியே இருக்கிறீர்கள். ${i} புதிய திட்டம்: ${d} க்குள் முடிக்கவும். முடியாவிட்டால் பதில் அனுப்பவும்.`,
};

/** A replan because of his away days. Says only the dates, which he set or confirmed himself. */
export function awayReplanText(lang: Lang, item: string, due: string, from: string, to: string): string {
  return awayReplan[lang](item, due, from, to);
}

const awayProposed: Record<Lang, (ws: string, from: string, to: string, link: string) => string> = {
  en: (ws, f, t, l) => `${ws} noted that you are away from ${f} to ${t}. If this is right, tap Confirm on your page. If not, tap Not right.\n${l}`,
  ml: (ws, f, t, l) => `${f} മുതൽ ${t} വരെ നിങ്ങൾ ഇല്ലെന്ന് ${ws} രേഖപ്പെടുത്തി. ശരിയാണെങ്കിൽ നിങ്ങളുടെ പേജിൽ Confirm അമർത്തുക. അല്ലെങ്കിൽ Not right.\n${l}`,
  hi: (ws, f, t, l) => `${ws} ने लिखा है कि आप ${f} से ${t} तक बाहर हैं। सही है तो अपने पेज पर Confirm दबाएँ। नहीं तो Not right.\n${l}`,
  bn: (ws, f, t, l) => `${ws} লিখেছে আপনি ${f} থেকে ${t} পর্যন্ত বাইরে। ঠিক হলে আপনার পাতায় Confirm টিপুন। না হলে Not right.\n${l}`,
  ta: (ws, f, t, l) => `${f} முதல் ${t} வரை நீங்கள் இல்லை என்று ${ws} பதிவு செய்தது. சரி என்றால் உங்கள் பக்கத்தில் Confirm அழுத்தவும். இல்லையென்றால் Not right.\n${l}`,
};

/** The owner entered his away dates; he confirms them with a tap on his own page. */
export function awayProposedText(lang: Lang, workshop: string, from: string, to: string, link: string): string {
  return awayProposed[lang](workshop, from, to, link);
}

// Trust: notice, opt-in, guardian, complaints. Button titles stay within WhatsApp's 20 characters.

export const BUTTONS: Record<Lang, { read: string; agree: string; refuse: string; yes: string; no: string }> = {
  en: { read: 'I have read this', agree: 'I agree', refuse: 'I do not agree', yes: 'Yes', no: 'No' },
  ml: { read: 'വായിച്ചു', agree: 'സമ്മതം', refuse: 'സമ്മതമല്ല', yes: 'അതെ', no: 'വേണ്ട' },
  hi: { read: 'पढ़ लिया', agree: 'सहमत हूँ', refuse: 'सहमत नहीं', yes: 'हाँ', no: 'नहीं' },
  bn: { read: 'পড়েছি', agree: 'রাজি', refuse: 'রাজি নই', yes: 'হ্যাঁ', no: 'না' },
  ta: { read: 'படித்தேன்', agree: 'ஒப்புகிறேன்', refuse: 'ஒப்பவில்லை', yes: 'ஆம்', no: 'வேண்டாம்' },
};

const guardianAsk: Record<Lang, (link: string) => string> = {
  en: (l) => `Tap a button to answer. The privacy notice and these words: ${l}`,
  ml: (l) => `മറുപടിക്ക് ഒരു ബട്ടൺ അമർത്തുക. സ്വകാര്യതാ അറിയിപ്പും ഈ വാക്കുകളും: ${l}`,
  hi: (l) => `जवाब के लिए एक बटन दबाएँ। गोपनीयता सूचना और ये शब्द: ${l}`,
  bn: (l) => `উত্তর দিতে একটি বোতাম টিপুন। গোপনীয়তার নোটিশ আর এই কথাগুলো: ${l}`,
  ta: (l) => `பதில் தர ஒரு பொத்தானை அழுத்தவும். தனியுரிமை அறிவிப்பும் இந்த வார்த்தைகளும்: ${l}`,
};

/** To a minor's guardian: the consent words exactly, then how to answer. */
export function guardianRequestText(lang: Lang, words: string, link: string): string {
  return `${words}\n${guardianAsk[lang](link)}`;
}

const gateBlocked: Record<Lang, Record<'GUARDIAN_PENDING' | 'GUARDIAN_REFUSED', string>> = {
  en: { GUARDIAN_PENDING: 'Your guardian has not said OK yet, so nothing can be locked. The workshop has asked them.', GUARDIAN_REFUSED: 'Your guardian said no, so nothing can be locked. Please talk to the workshop.' },
  ml: { GUARDIAN_PENDING: 'നിങ്ങളുടെ രക്ഷിതാവ് ഇതുവരെ സമ്മതം നൽകിയിട്ടില്ല, അതിനാൽ ഒന്നും ലോക്ക് ആകില്ല. വർക്ക്ഷോപ്പ് അവരോട് ചോദിച്ചിട്ടുണ്ട്.', GUARDIAN_REFUSED: 'നിങ്ങളുടെ രക്ഷിതാവ് സമ്മതിച്ചില്ല, അതിനാൽ ഒന്നും ലോക്ക് ആകില്ല. വർക്ക്ഷോപ്പുമായി സംസാരിക്കുക.' },
  hi: { GUARDIAN_PENDING: 'आपके अभिभावक ने अभी हाँ नहीं कहा, इसलिए कुछ लॉक नहीं हो सकता। वर्कशॉप ने उनसे पूछा है।', GUARDIAN_REFUSED: 'आपके अभिभावक ने मना किया, इसलिए कुछ लॉक नहीं हो सकता। कृपया वर्कशॉप से बात करें।' },
  bn: { GUARDIAN_PENDING: 'আপনার অভিভাবক এখনো রাজি হননি, তাই কিছু লক হবে না। ওয়ার্কশপ তাঁকে জিজ্ঞেস করেছে।', GUARDIAN_REFUSED: 'আপনার অভিভাবক রাজি হননি, তাই কিছু লক হবে না। ওয়ার্কশপের সঙ্গে কথা বলুন।' },
  ta: { GUARDIAN_PENDING: 'உங்கள் பாதுகாவலர் இன்னும் ஒப்புதல் தரவில்லை, அதனால் எதுவும் பூட்டப்படாது. பட்டறை அவரிடம் கேட்டுள்ளது.', GUARDIAN_REFUSED: 'உங்கள் பாதுகாவலர் மறுத்தார், அதனால் எதுவும் பூட்டப்படாது. பட்டறையிடம் பேசுங்கள்.' },
};

/** Why a tap from a person under 18 did not lock anything. */
export function gateBlockedText(lang: Lang, code: 'GUARDIAN_PENDING' | 'GUARDIAN_REFUSED'): string {
  return gateBlocked[lang][code];
}

const noticeThanks: Record<Lang, string> = {
  en: 'Thank you for reading. Now tap OK or Problem on the weight message.',
  ml: 'വായിച്ചതിന് നന്ദി. ഇനി തൂക്കത്തിന്റെ മെസേജിൽ OK അല്ലെങ്കിൽ Problem അമർത്തുക.',
  hi: 'पढ़ने के लिए धन्यवाद। अब वज़न वाले मैसेज पर OK या Problem दबाएँ।',
  bn: 'পড়ার জন্য ধন্যবাদ। এবার ওজনের মেসেজে OK বা Problem টিপুন।',
  ta: 'படித்ததற்கு நன்றி. இப்போது எடைச் செய்தியில் OK அல்லது Problem அழுத்தவும்.',
};

export function noticeThanksText(lang: Lang): string {
  return noticeThanks[lang];
}

const complaintAck: Record<Lang, (ws: string, due: string) => string> = {
  en: (ws, d) => `Your complaint is noted. ${ws} must answer by ${d}. You can see it on your account page.`,
  ml: (ws, d) => `നിങ്ങളുടെ പരാതി രേഖപ്പെടുത്തി. ${d} നുള്ളിൽ ${ws} മറുപടി നൽകണം. അക്കൗണ്ട് പേജിൽ കാണാം.`,
  hi: (ws, d) => `आपकी शिकायत दर्ज हो गई। ${ws} को ${d} तक जवाब देना होगा। आप इसे अपने अकाउंट पेज पर देख सकते हैं।`,
  bn: (ws, d) => `আপনার অভিযোগ লেখা হয়েছে। ${ws}-কে ${d}-এর মধ্যে উত্তর দিতে হবে। অ্যাকাউন্ট পেজে দেখতে পাবেন।`,
  ta: (ws, d) => `உங்கள் புகார் பதிவு செய்யப்பட்டது. ${d} க்குள் ${ws} பதில் தர வேண்டும். உங்கள் கணக்குப் பக்கத்தில் பார்க்கலாம்.`,
};

export function complaintAckText(lang: Lang, workshop: string, dueDate: string): string {
  return complaintAck[lang](workshop, dueDate);
}

const grievanceAnswer: Record<Lang, (ws: string, answer: string) => string> = {
  en: (ws, a) => `${ws} answered your complaint:\n${a}\nIf you are not satisfied, you can complain to the Data Protection Board of India.`,
  ml: (ws, a) => `${ws} നിങ്ങളുടെ പരാതിക്ക് മറുപടി നൽകി:\n${a}\nതൃപ്തിയില്ലെങ്കിൽ ഇന്ത്യയിലെ ഡാറ്റ പ്രൊട്ടക്ഷൻ ബോർഡിൽ പരാതി നൽകാം.`,
  hi: (ws, a) => `${ws} ने आपकी शिकायत का जवाब दिया:\n${a}\nसंतुष्ट न हों तो भारत के डेटा प्रोटेक्शन बोर्ड में शिकायत कर सकते हैं।`,
  bn: (ws, a) => `${ws} আপনার অভিযোগের উত্তর দিয়েছে:\n${a}\nখুশি না হলে ভারতের ডেটা প্রোটেকশন বোর্ডে অভিযোগ করতে পারেন।`,
  ta: (ws, a) => `${ws} உங்கள் புகாருக்கு பதில் அளித்தது:\n${a}\nதிருப்தி இல்லையென்றால் இந்திய தரவுப் பாதுகாப்பு வாரியத்திடம் புகார் செய்யலாம்.`,
};

/** The owner's answer goes to the karigar in his language; the answer itself is as the owner wrote it. */
export function grievanceAnswerText(lang: Lang, workshop: string, answer: string): string {
  return grievanceAnswer[lang](workshop, answer);
}

const optInAsk: Record<Lang, string> = {
  en: 'Do you agree?',
  ml: 'നിങ്ങൾ സമ്മതിക്കുന്നുണ്ടോ?',
  hi: 'क्या आप सहमत हैं?',
  bn: 'আপনি কি রাজি?',
  ta: 'நீங்கள் ஒப்புக்கொள்கிறீர்களா?',
};

/** Asked once inside the window when a person writes to us and has not opted in: the words exactly, then the question. */
export function optInQuestionText(lang: Lang, words: string): string {
  return `${words}\n${optInAsk[lang]}`;
}

const optInDone: Record<Lang, Record<'in' | 'out', string>> = {
  en: { in: 'Thank you. You will get messages about your gold. Reply STOP at any time.', out: 'Done. We will not send you messages unless you write to us first. Your account page still works.' },
  ml: { in: 'നന്ദി. നിങ്ങളുടെ സ്വർണത്തെക്കുറിച്ചുള്ള മെസേജുകൾ ലഭിക്കും. എപ്പോൾ വേണമെങ്കിലും STOP അയക്കാം.', out: 'ശരി. നിങ്ങൾ ആദ്യം എഴുതാതെ ഞങ്ങൾ മെസേജ് അയക്കില്ല. അക്കൗണ്ട് പേജ് തുടർന്നും പ്രവർത്തിക്കും.' },
  hi: { in: 'धन्यवाद। आपको अपने सोने के बारे में मैसेज मिलेंगे। कभी भी STOP भेजें।', out: 'ठीक है। जब तक आप पहले न लिखें, हम मैसेज नहीं भेजेंगे। आपका अकाउंट पेज चलता रहेगा।' },
  bn: { in: 'ধন্যবাদ। আপনার সোনা নিয়ে মেসেজ পাবেন। যেকোনো সময় STOP পাঠান।', out: 'ঠিক আছে। আপনি আগে না লিখলে আমরা মেসেজ পাঠাব না। আপনার অ্যাকাউন্ট পেজ চালু থাকবে।' },
  ta: { in: 'நன்றி. உங்கள் தங்கம் பற்றிய செய்திகள் வரும். எப்போது வேண்டுமானாலும் STOP அனுப்பலாம்.', out: 'சரி. நீங்கள் முதலில் எழுதாமல் நாங்கள் செய்தி அனுப்ப மாட்டோம். உங்கள் கணக்குப் பக்கம் தொடர்ந்து வேலை செய்யும்.' },
};

export function optInDoneText(lang: Lang, status: 'in' | 'out'): string {
  return optInDone[lang][status];
}

const guardianDone: Record<Lang, Record<'confirmed' | 'refused', (minor: string) => string>> = {
  en: { confirmed: (m) => `Thank you. ${m} can now confirm weights. You can take this back at any time by telling the workshop.`, refused: (m) => `Noted. Nothing will be issued to ${m} or confirmed by ${m}.` },
  ml: { confirmed: (m) => `നന്ദി. ഇനി ${m} ന് തൂക്കങ്ങൾ ഉറപ്പിക്കാം. വർക്ക്ഷോപ്പിനെ അറിയിച്ച് എപ്പോൾ വേണമെങ്കിലും പിൻവലിക്കാം.`, refused: (m) => `രേഖപ്പെടുത്തി. ${m} ന് ഒന്നും നൽകില്ല, ${m} ഒന്നും ഉറപ്പിക്കില്ല.` },
  hi: { confirmed: (m) => `धन्यवाद। अब ${m} वज़न पक्का कर सकता है। वर्कशॉप को बताकर आप कभी भी यह वापस ले सकते हैं।`, refused: (m) => `दर्ज किया। ${m} को कुछ नहीं दिया जाएगा और ${m} कुछ पक्का नहीं करेगा।` },
  bn: { confirmed: (m) => `ধন্যবাদ। এখন ${m} ওজন নিশ্চিত করতে পারবে। ওয়ার্কশপকে জানিয়ে যেকোনো সময় ফিরিয়ে নিতে পারেন।`, refused: (m) => `লেখা হলো। ${m}-কে কিছু দেওয়া হবে না, ${m} কিছু নিশ্চিত করবে না।` },
  ta: { confirmed: (m) => `நன்றி. இனி ${m} எடைகளை உறுதி செய்யலாம். பட்டறையிடம் சொல்லி எப்போது வேண்டுமானாலும் திரும்பப் பெறலாம்.`, refused: (m) => `பதிவு செய்யப்பட்டது. ${m} க்கு எதுவும் கொடுக்கப்படாது, ${m} எதையும் உறுதி செய்ய மாட்டார்.` },
};

export function guardianDoneText(lang: Lang, status: 'confirmed' | 'refused', minor: string): string {
  return guardianDone[lang][status](minor);
}

/** For people affected by a breach (see docs/engineering/BREACH-RUNBOOK.md). The facts are filled in by a person. */
const breach: Record<Lang, (ws: string, what: string, when: string, steps: string) => string> = {
  en: (ws, w, t, s) => `${ws}: some of your data in Otto may have been seen by someone who should not see it.\nWhat: ${w}\nWhen: ${t}\nWhat you can do: ${s}\nAsk us anything by replying here.`,
  ml: (ws, w, t, s) => `${ws}: Otto-യിലെ നിങ്ങളുടെ ചില വിവരങ്ങൾ കാണാൻ പാടില്ലാത്ത ആരോ കണ്ടിരിക്കാം.\nഎന്ത്: ${w}\nഎപ്പോൾ: ${t}\nനിങ്ങൾക്ക് ചെയ്യാവുന്നത്: ${s}\nസംശയങ്ങൾക്ക് ഇവിടെ മറുപടി അയക്കുക.`,
  hi: (ws, w, t, s) => `${ws}: Otto में आपकी कुछ जानकारी शायद किसी ऐसे व्यक्ति ने देखी जिसे नहीं देखनी चाहिए थी।\nक्या: ${w}\nकब: ${t}\nआप क्या करें: ${s}\nकुछ भी पूछना हो तो यहाँ जवाब दें।`,
  bn: (ws, w, t, s) => `${ws}: Otto-তে আপনার কিছু তথ্য হয়তো এমন কেউ দেখেছে যার দেখার কথা নয়।\nকী: ${w}\nকখন: ${t}\nআপনি যা করতে পারেন: ${s}\nকিছু জানতে চাইলে এখানে উত্তর দিন।`,
  ta: (ws, w, t, s) => `${ws}: Otto-வில் உள்ள உங்கள் சில தகவல்களைப் பார்க்கக் கூடாத ஒருவர் பார்த்திருக்கலாம்.\nஎன்ன: ${w}\nஎப்போது: ${t}\nநீங்கள் செய்யக்கூடியது: ${s}\nஎதுவும் கேட்க இங்கே பதில் அனுப்புங்கள்.`,
};

export function breachNoticeText(lang: Lang, workshop: string, what: string, when: string, steps: string): string {
  return breach[lang](workshop, what, when, steps);
}
