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
