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
