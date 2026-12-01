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
