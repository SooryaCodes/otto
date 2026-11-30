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
}

const confirm: Record<Lang, (t: ConfirmText, direction: 'issue' | 'return') => string> = {
  en: (t, d) =>
    `${d === 'issue' ? 'Gold given to you' : 'Gold you returned'}: ${t.weight} g, ${t.purity}, ${t.item}.${t.due ? ` Due ${t.due}.` : ''}\nReply OK if this is right, or Problem.\n${t.link}`,
  ml: (t, d) =>
    `${d === 'issue' ? 'നിങ്ങൾക്ക് തന്ന സ്വർണം' : 'നിങ്ങൾ തിരികെ തന്ന സ്വർണം'}: ${t.weight} g, ${t.purity}, ${t.item}.${t.due ? ` അവസാന തീയതി ${t.due}.` : ''}\nശരിയാണെങ്കിൽ OK, അല്ലെങ്കിൽ Problem.\n${t.link}`,
  hi: (t, d) =>
    `${d === 'issue' ? 'आपको दिया गया सोना' : 'आपने लौटाया सोना'}: ${t.weight} g, ${t.purity}, ${t.item}.${t.due ? ` तारीख ${t.due}.` : ''}\nसही है तो OK, नहीं तो Problem.\n${t.link}`,
  bn: (t, d) =>
    `${d === 'issue' ? 'আপনাকে সোনা দেওয়া হলো' : 'আপনি সোনা ফেরত দিলেন'}: ${t.weight} g, ${t.purity}, ${t.item}.${t.due ? ` তারিখ ${t.due}.` : ''}\nঠিক থাকলে OK, না হলে Problem.\n${t.link}`,
  ta: (t, d) =>
    `${d === 'issue' ? 'உங்களுக்கு கொடுத்த தங்கம்' : 'நீங்கள் திருப்பிய தங்கம்'}: ${t.weight} g, ${t.purity}, ${t.item}.${t.due ? ` கடைசி தேதி ${t.due}.` : ''}\nசரி என்றால் OK, இல்லையென்றால் Problem.\n${t.link}`,
};

export function confirmText(lang: Lang, direction: 'issue' | 'return', t: ConfirmText): string {
  return confirm[lang](t, direction);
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

/** Sent to the karigar after every lock: what was locked and what he now holds. */
export function receiptText(lang: Lang, weight: string, item: string, held: string, workshop: string): string {
  return receipt[lang](weight, item, held, workshop);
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

/** A weight as people say it: "62.000" is "62", "61.470" is "61.47". Digits stay digits in every language. */
export function spokenWeight(weight: string): string {
  return weight.includes('.') ? weight.replace(/0+$/, '').replace(/\.$/, '') : weight;
}

const spokenReceipt: Record<Lang, (weight: string, item: string, held: string, workshop: string) => string> = {
  en: (w, i, h, ws) => `Locked. ${w} grams, ${i}. Both sides have signed. You now hold ${h} grams of pure gold for ${ws}.`,
  ml: (w, i, h, ws) => `ലോക്ക് ചെയ്തു. ${w} ഗ്രാം, ${i}. രണ്ടുപേരും ഉറപ്പിച്ചു. ${ws} ന്റെ ${h} ഗ്രാം ശുദ്ധ സ്വർണം ഇപ്പോൾ നിങ്ങളുടെ കയ്യിൽ ഉണ്ട്.`,
  hi: (w, i, h, ws) => `लॉक हो गया। ${w} ग्राम, ${i}। दोनों तरफ़ से पक्का। अब आपके पास ${ws} का ${h} ग्राम शुद्ध सोना है।`,
  bn: (w, i, h, ws) => `লক হলো। ${w} গ্রাম, ${i}। দুই পক্ষই নিশ্চিত করেছে। এখন আপনার কাছে ${ws} এর ${h} গ্রাম খাঁটি সোনা আছে।`,
  ta: (w, i, h, ws) => `பூட்டப்பட்டது. ${w} கிராம், ${i}. இருவரும் உறுதி செய்தனர். இப்போது உங்களிடம் ${ws} இன் ${h} கிராம் சுத்த தங்கம் உள்ளது.`,
};

/** The receipt as a voice note says it: the same facts as receiptText, written to be read aloud. */
export function spokenReceiptText(lang: Lang, weight: string, item: string, held: string, workshop: string): string {
  return spokenReceipt[lang](spokenWeight(weight), item, spokenWeight(held), workshop);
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
