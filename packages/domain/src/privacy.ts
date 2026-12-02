/**
 * The texts a person is shown before Otto keeps anything about them: the privacy notice, the
 * WhatsApp opt-in words, a guardian's consent and the record-share words. Each is versioned, and
 * every acknowledgement stores the version and the SHA-256 of the exact text shown, so anyone can
 * check later what a person read.
 *
 * Legal text: a draft for a lawyer to review. Non-English text is a draft until a native speaker
 * from the trade checks it, and says so.
 */
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export type TextLang = 'en' | 'ml' | 'hi' | 'bn' | 'ta';
export const TEXT_LANGS: readonly TextLang[] = ['en', 'ml', 'hi', 'bn', 'ta'];

/** Bump a version whenever the words change. A new notice version must be shown again before the next confirmation. */
export const NOTICE_VERSION = 'notice-2026-12-01';
export const OPT_IN_VERSION = 'whatsapp-2026-12-01';
export const GUARDIAN_VERSION = 'guardian-2026-12-01';
export const SHARE_VERSION = 'share-2026-12-01';

/** A text exactly as shown, with what is needed to prove it later. */
export interface ShownText {
  version: string;
  lang: TextLang;
  text: string;
  sha256: string;
}

export function sha256Hex(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

export function isTextLang(value: unknown): value is TextLang {
  return typeof value === 'string' && (TEXT_LANGS as readonly string[]).includes(value);
}

function shown(version: string, lang: TextLang, text: string): ShownText {
  return { version, lang, text, sha256: sha256Hex(text) };
}

/** True when a person's acknowledgement names this version and the hash of exactly these words. */
export function matchesShown(expected: ShownText, given: { version: string; sha256: string }): boolean {
  return expected.version === given.version && expected.sha256 === given.sha256.toLowerCase();
}

// The privacy notice

interface NoticeWords {
  title: string;
  intro: string;
  keepHeading: string;
  items: string[];
  never: string;
  retention: string;
  rightsHeading: string;
  rights: string[];
  draft: string;
  translation: string | null;
  version: string;
}

const NOTICE: Record<TextLang, NoticeWords> = {
  en: {
    title: 'How Otto uses your data',
    intro: 'The workshop that gives you gold keeps a record of it in Otto. This is what it keeps about you, and why.',
    keepHeading: 'What is kept',
    items: [
      'Your name and WhatsApp number: to know who you are and to send you weights to check.',
      'Your language: to write to you in it.',
      "Whether you are under 18, and if so a parent's or guardian's name and number: the law needs their OK first.",
      "Each weight, its scale photo and the photo's hash: proof of the gold given to you and returned by you.",
      'Your OK or Problem on each weight, and how and when you gave it: proof that both sides agreed.',
      'Voice notes you send and what Otto heard: so you can reply by voice. Only a tap locks a weight.',
      'Messages between you and the workshop: a log both sides can check.',
      'Your terms and settlements: to work out what you are owed.',
      'Who you share your record with, and until when: so only people you choose can see it.',
      'Complaints you raise and the answers: so each one is answered within 90 days.',
      'Your OK to WhatsApp messages: proof that you agreed.',
    ],
    never: 'Otto never asks for Aadhaar or a bank password.',
    retention:
      'Entries and logs are kept for at least one year, and for as long as tax law requires. They are chained together, so nobody can change or delete one quietly. A mistake is fixed by a new entry that both sides confirm.',
    rightsHeading: 'What you can do',
    rights: [
      'See everything about you on your account page at any time, and download a copy.',
      'Stop WhatsApp messages: reply STOP, or use your account page.',
      'Stop sharing your record in one tap.',
      'Raise a complaint on your account page, or reply "complaint" on WhatsApp. The workshop must answer within 90 days.',
      'If you are not happy with the answer, you can complain to the Data Protection Board of India.',
    ],
    draft: 'Draft for a lawyer to review.',
    translation: null,
    version: 'Version',
  },
  ml: {
    title: 'Otto നിങ്ങളുടെ വിവരങ്ങൾ എങ്ങനെ ഉപയോഗിക്കുന്നു',
    intro: 'നിങ്ങൾക്ക് സ്വർണം തരുന്ന വർക്ക്ഷോപ്പ് അതിന്റെ രേഖ Otto-യിൽ സൂക്ഷിക്കുന്നു. നിങ്ങളെക്കുറിച്ച് സൂക്ഷിക്കുന്നത് ഇവയാണ്, എന്തിനെന്നും.',
    keepHeading: 'സൂക്ഷിക്കുന്നത്',
    items: [
      'നിങ്ങളുടെ പേരും WhatsApp നമ്പറും: നിങ്ങളെ തിരിച്ചറിയാനും ഉറപ്പിക്കാനുള്ള തൂക്കങ്ങൾ അയക്കാനും.',
      'നിങ്ങളുടെ ഭാഷ: ആ ഭാഷയിൽ എഴുതാൻ.',
      '18 വയസ്സിൽ താഴെയാണോ എന്ന്, ആണെങ്കിൽ രക്ഷിതാവിന്റെ പേരും നമ്പറും: ആദ്യം രക്ഷിതാവിന്റെ സമ്മതം വേണമെന്ന് നിയമം പറയുന്നു.',
      'ഓരോ തൂക്കവും, ത്രാസിന്റെ ഫോട്ടോയും, ഫോട്ടോയുടെ ഹാഷും: നിങ്ങൾക്ക് തന്നതും നിങ്ങൾ തിരികെ തന്നതുമായ സ്വർണത്തിന്റെ തെളിവ്.',
      'ഓരോ തൂക്കത്തിനും നിങ്ങൾ പറഞ്ഞ OK അല്ലെങ്കിൽ Problem, എങ്ങനെ, എപ്പോൾ എന്നും: രണ്ടുപേരും സമ്മതിച്ചതിന്റെ തെളിവ്.',
      'നിങ്ങൾ അയക്കുന്ന വോയ്സ് മെസേജുകളും Otto കേട്ടതും: ശബ്ദത്തിൽ മറുപടി പറയാൻ. ബട്ടൺ അമർത്തിയാൽ മാത്രമേ തൂക്കം ലോക്ക് ആകൂ.',
      'നിങ്ങളും വർക്ക്ഷോപ്പും തമ്മിലുള്ള മെസേജുകൾ: രണ്ടുപേർക്കും പരിശോധിക്കാവുന്ന രേഖ.',
      'നിങ്ങളുടെ നിബന്ധനകളും സെറ്റിൽമെന്റുകളും: നിങ്ങൾക്ക് കിട്ടാനുള്ളത് കണക്കാക്കാൻ.',
      'നിങ്ങളുടെ രേഖ ആരുമായി, എന്നുവരെ പങ്കിടുന്നു എന്ന്: നിങ്ങൾ തിരഞ്ഞെടുക്കുന്നവർ മാത്രം കാണാൻ.',
      'നിങ്ങൾ നൽകുന്ന പരാതികളും മറുപടികളും: ഓരോന്നിനും 90 ദിവസത്തിനകം മറുപടി കിട്ടാൻ.',
      'WhatsApp മെസേജുകൾക്ക് നിങ്ങൾ നൽകിയ സമ്മതം: നിങ്ങൾ സമ്മതിച്ചതിന്റെ തെളിവ്.',
    ],
    never: 'Otto ഒരിക്കലും ആധാറോ ബാങ്ക് പാസ്‌വേഡോ ചോദിക്കില്ല.',
    retention:
      'എൻട്രികളും ലോഗുകളും കുറഞ്ഞത് ഒരു വർഷവും, നികുതി നിയമം ആവശ്യപ്പെടുന്നത്ര കാലവും സൂക്ഷിക്കും. അവ ചങ്ങലയായി ബന്ധിച്ചതാണ്, അതിനാൽ ആർക്കും രഹസ്യമായി ഒന്നും മാറ്റാനോ മായ്ക്കാനോ കഴിയില്ല. തെറ്റ് തിരുത്തുന്നത് രണ്ടുപേരും ഉറപ്പിക്കുന്ന പുതിയ എൻട്രിയിലൂടെയാണ്.',
    rightsHeading: 'നിങ്ങൾക്ക് ചെയ്യാവുന്നത്',
    rights: [
      'നിങ്ങളെക്കുറിച്ചുള്ളതെല്ലാം എപ്പോഴും അക്കൗണ്ട് പേജിൽ കാണാം, ഒരു കോപ്പി ഡൗൺലോഡ് ചെയ്യാം.',
      'WhatsApp മെസേജുകൾ നിർത്താം: STOP എന്ന് മറുപടി അയക്കുക, അല്ലെങ്കിൽ അക്കൗണ്ട് പേജ് ഉപയോഗിക്കുക.',
      'രേഖ പങ്കിടുന്നത് ഒറ്റ ടാപ്പിൽ നിർത്താം.',
      'അക്കൗണ്ട് പേജിൽ പരാതി നൽകാം, അല്ലെങ്കിൽ WhatsApp-ൽ "പരാതി" എന്ന് മറുപടി അയക്കാം. വർക്ക്ഷോപ്പ് 90 ദിവസത്തിനകം മറുപടി നൽകണം.',
      'മറുപടിയിൽ തൃപ്തിയില്ലെങ്കിൽ ഇന്ത്യയിലെ ഡാറ്റ പ്രൊട്ടക്ഷൻ ബോർഡിൽ പരാതി നൽകാം.',
    ],
    draft: 'ഇത് ഒരു അഭിഭാഷകൻ പരിശോധിക്കേണ്ട കരടാണ്.',
    translation: 'ഭാഷ അറിയുന്ന ഒരാൾ പരിശോധിക്കുന്നതുവരെ ഈ പരിഭാഷ കരട് മാത്രമാണ്.',
    version: 'പതിപ്പ്',
  },
  hi: {
    title: 'Otto आपकी जानकारी का इस्तेमाल कैसे करता है',
    intro: 'जो वर्कशॉप आपको सोना देती है, वह उसका रिकॉर्ड Otto में रखती है। आपके बारे में यह रखा जाता है, और इसलिए।',
    keepHeading: 'क्या रखा जाता है',
    items: [
      'आपका नाम और WhatsApp नंबर: आपको पहचानने और जाँचने के लिए वज़न भेजने के लिए।',
      'आपकी भाषा: उसी में लिखने के लिए।',
      'आपकी उम्र 18 से कम है या नहीं, और कम है तो माता-पिता या अभिभावक का नाम और नंबर: कानून के अनुसार पहले उनकी मंज़ूरी चाहिए।',
      'हर वज़न, तराज़ू की फ़ोटो और फ़ोटो का हैश: आपको दिए गए और आपके लौटाए सोने का सबूत।',
      'हर वज़न पर आपका OK या Problem, और कैसे और कब दिया: दोनों तरफ़ की सहमति का सबूत।',
      'आपके भेजे वॉइस नोट और Otto ने जो सुना: ताकि आप बोलकर जवाब दे सकें। सिर्फ़ बटन दबाने से वज़न लॉक होता है।',
      'आपके और वर्कशॉप के बीच के मैसेज: एक रिकॉर्ड जिसे दोनों जाँच सकें।',
      'आपकी शर्तें और हिसाब: आपको कितना मिलना है, यह निकालने के लिए।',
      'आपने अपना रिकॉर्ड किसके साथ और कब तक साझा किया: ताकि सिर्फ़ आपके चुने लोग देख सकें।',
      'आपकी शिकायतें और उनके जवाब: ताकि हर शिकायत का जवाब 90 दिन में मिले।',
      'WhatsApp मैसेज के लिए आपकी सहमति: आपकी हाँ का सबूत।',
    ],
    never: 'Otto कभी आधार या बैंक पासवर्ड नहीं माँगता।',
    retention:
      'एंट्री और लॉग कम से कम एक साल, और जब तक टैक्स कानून कहे तब तक रखे जाते हैं। वे एक चेन में जुड़े हैं, इसलिए कोई चुपचाप कुछ बदल या मिटा नहीं सकता। गलती एक नई एंट्री से सुधरती है जिसे दोनों तरफ़ पक्का करते हैं।',
    rightsHeading: 'आप क्या कर सकते हैं',
    rights: [
      'अपने अकाउंट पेज पर अपने बारे में सब कुछ कभी भी देखें, और उसकी कॉपी डाउनलोड करें।',
      'WhatsApp मैसेज बंद करें: STOP लिखकर भेजें, या अकाउंट पेज इस्तेमाल करें।',
      'अपना रिकॉर्ड साझा करना एक टैप में रोकें।',
      'अकाउंट पेज पर शिकायत करें, या WhatsApp पर "शिकायत" लिखकर भेजें। वर्कशॉप को 90 दिन में जवाब देना होगा।',
      'जवाब से संतुष्ट न हों तो भारत के डेटा प्रोटेक्शन बोर्ड में शिकायत कर सकते हैं।',
    ],
    draft: 'यह मसौदा है, इसे वकील को जाँचना है।',
    translation: 'जब तक कोई मूल भाषी इसे जाँच न ले, यह अनुवाद मसौदा है।',
    version: 'संस्करण',
  },
  bn: {
    title: 'Otto আপনার তথ্য কীভাবে ব্যবহার করে',
    intro: 'যে ওয়ার্কশপ আপনাকে সোনা দেয়, তারা তার হিসাব Otto-তে রাখে। আপনার সম্পর্কে যা রাখা হয়, আর কেন।',
    keepHeading: 'যা রাখা হয়',
    items: [
      'আপনার নাম আর WhatsApp নম্বর: আপনাকে চিনতে আর মিলিয়ে দেখার জন্য ওজন পাঠাতে।',
      'আপনার ভাষা: সেই ভাষায় লিখতে।',
      'আপনার বয়স 18-র কম কিনা, আর কম হলে বাবা, মা বা অভিভাবকের নাম ও নম্বর: আইন অনুযায়ী আগে তাঁর সম্মতি লাগে।',
      'প্রতিটি ওজন, দাঁড়িপাল্লার ছবি আর ছবির হ্যাশ: আপনাকে দেওয়া আর আপনার ফেরত দেওয়া সোনার প্রমাণ।',
      'প্রতিটি ওজনে আপনার OK বা Problem, কীভাবে আর কখন দিলেন: দুই পক্ষ একমত হওয়ার প্রমাণ।',
      'আপনার পাঠানো ভয়েস নোট আর Otto যা শুনেছে: যাতে আপনি মুখে উত্তর দিতে পারেন। শুধু বোতাম টিপলেই ওজন লক হয়।',
      'আপনার আর ওয়ার্কশপের মধ্যে মেসেজ: এমন একটা লগ যা দুই পক্ষই দেখতে পারে।',
      'আপনার শর্ত আর হিসাব: আপনার কত পাওনা তা বের করতে।',
      'আপনার রেকর্ড কার সঙ্গে, কতদিন পর্যন্ত শেয়ার করেছেন: যাতে শুধু আপনার বাছাই করা লোকেরাই দেখে।',
      'আপনার অভিযোগ আর তার উত্তর: যাতে প্রতিটির উত্তর 90 দিনের মধ্যে মেলে।',
      'WhatsApp মেসেজে আপনার সম্মতি: আপনি রাজি হয়েছেন তার প্রমাণ।',
    ],
    never: 'Otto কখনো আধার বা ব্যাংকের পাসওয়ার্ড চায় না।',
    retention:
      'এন্ট্রি আর লগ অন্তত এক বছর, আর কর আইন যতদিন বলে ততদিন রাখা হয়। এগুলো শিকলের মতো জোড়া, তাই কেউ চুপিচুপি কিছু বদলাতে বা মুছতে পারে না। ভুল ঠিক হয় নতুন এন্ট্রিতে, যা দুই পক্ষই নিশ্চিত করে।',
    rightsHeading: 'আপনি যা করতে পারেন',
    rights: [
      'আপনার অ্যাকাউন্ট পেজে আপনার সম্পর্কে সবকিছু যেকোনো সময় দেখুন, আর একটা কপি ডাউনলোড করুন।',
      'WhatsApp মেসেজ বন্ধ করুন: STOP লিখে পাঠান, বা অ্যাকাউন্ট পেজ ব্যবহার করুন।',
      'এক টাচে আপনার রেকর্ড শেয়ার করা বন্ধ করুন।',
      'অ্যাকাউন্ট পেজে অভিযোগ করুন, বা WhatsApp-এ "অভিযোগ" লিখে পাঠান। ওয়ার্কশপকে 90 দিনের মধ্যে উত্তর দিতে হবে।',
      'উত্তরে খুশি না হলে ভারতের ডেটা প্রোটেকশন বোর্ডে অভিযোগ করতে পারেন।',
    ],
    draft: 'এটি খসড়া, একজন আইনজীবী এটি দেখবেন।',
    translation: 'কোনো মাতৃভাষী না দেখা পর্যন্ত এই অনুবাদ খসড়া।',
    version: 'সংস্করণ',
  },
  ta: {
    title: 'Otto உங்கள் தகவலை எப்படிப் பயன்படுத்துகிறது',
    intro: 'உங்களுக்கு தங்கம் தரும் பட்டறை அதன் பதிவை Otto-வில் வைக்கிறது. உங்களைப் பற்றி வைப்பவை இவை, ஏன் என்றும்.',
    keepHeading: 'வைக்கப்படுபவை',
    items: [
      'உங்கள் பெயரும் WhatsApp எண்ணும்: உங்களை அடையாளம் காணவும், சரிபார்க்க எடைகளை அனுப்பவும்.',
      'உங்கள் மொழி: அதிலேயே எழுத.',
      'நீங்கள் 18 வயதுக்குக் கீழா என்பது, அப்படியென்றால் பெற்றோர் அல்லது பாதுகாவலரின் பெயரும் எண்ணும்: முதலில் அவரின் ஒப்புதல் வேண்டும் என்று சட்டம் சொல்கிறது.',
      'ஒவ்வொரு எடையும், தராசுப் புகைப்படமும், புகைப்படத்தின் ஹாஷும்: உங்களுக்கு கொடுத்த, நீங்கள் திருப்பிய தங்கத்தின் சான்று.',
      'ஒவ்வொரு எடைக்கும் உங்கள் OK அல்லது Problem, எப்படி, எப்போது என்பதும்: இருவரும் ஒப்புக்கொண்டதற்கான சான்று.',
      'நீங்கள் அனுப்பும் குரல் செய்திகளும் Otto கேட்டதும்: குரலில் பதில் சொல்ல. பொத்தானை அழுத்தினால் மட்டுமே எடை பூட்டப்படும்.',
      'உங்களுக்கும் பட்டறைக்கும் இடையிலான செய்திகள்: இருவரும் சரிபார்க்கக்கூடிய பதிவு.',
      'உங்கள் நிபந்தனைகளும் கணக்குத் தீர்வுகளும்: உங்களுக்கு வர வேண்டியதைக் கணக்கிட.',
      'உங்கள் பதிவை யாருடன், எதுவரை பகிர்ந்தீர்கள் என்பது: நீங்கள் தேர்ந்தெடுப்பவர் மட்டும் பார்க்க.',
      'நீங்கள் கொடுக்கும் புகார்களும் பதில்களும்: ஒவ்வொன்றுக்கும் 90 நாட்களுக்குள் பதில் கிடைக்க.',
      'WhatsApp செய்திகளுக்கு நீங்கள் கொடுத்த ஒப்புதல்: நீங்கள் ஒப்புக்கொண்டதற்கான சான்று.',
    ],
    never: 'Otto ஒருபோதும் ஆதார் அல்லது வங்கி கடவுச்சொல்லைக் கேட்காது.',
    retention:
      'பதிவுகளும் லாக்குகளும் குறைந்தது ஒரு வருடம், வரிச் சட்டம் கேட்கும் காலம் வரை வைக்கப்படும். அவை சங்கிலியாக இணைக்கப்பட்டவை, அதனால் யாரும் ரகசியமாக எதையும் மாற்றவோ அழிக்கவோ முடியாது. தவறு, இருவரும் உறுதி செய்யும் புதிய பதிவால் சரி செய்யப்படும்.',
    rightsHeading: 'நீங்கள் செய்யக்கூடியவை',
    rights: [
      'உங்கள் கணக்குப் பக்கத்தில் உங்களைப் பற்றிய அனைத்தையும் எப்போதும் பார்க்கலாம், ஒரு நகலைப் பதிவிறக்கலாம்.',
      'WhatsApp செய்திகளை நிறுத்தலாம்: STOP என்று பதில் அனுப்புங்கள், அல்லது கணக்குப் பக்கத்தைப் பயன்படுத்துங்கள்.',
      'உங்கள் பதிவைப் பகிர்வதை ஒரே தட்டலில் நிறுத்தலாம்.',
      'கணக்குப் பக்கத்தில் புகார் கொடுக்கலாம், அல்லது WhatsApp-ல் "புகார்" என்று பதில் அனுப்பலாம். பட்டறை 90 நாட்களுக்குள் பதில் தர வேண்டும்.',
      'பதில் திருப்தி இல்லையென்றால் இந்திய தரவுப் பாதுகாப்பு வாரியத்திடம் புகார் செய்யலாம்.',
    ],
    draft: 'இது வரைவு, ஒரு வழக்கறிஞர் சரிபார்க்க வேண்டும்.',
    translation: 'தாய்மொழியாகப் பேசுபவர் சரிபார்க்கும் வரை இந்த மொழிபெயர்ப்பு வரைவு மட்டுமே.',
    version: 'பதிப்பு',
  },
};

export interface PrivacyNotice extends ShownText {
  /** The text split into lines: the first is the title, a blank line separates blocks, "- " starts a list item. */
  lines: string[];
  draft: true;
}

/**
 * The standalone notice in one language. The web and the app show `lines` exactly as they are,
 * so the words a person reads are the words hashed into `sha256`.
 */
export function privacyNotice(lang: TextLang): PrivacyNotice {
  const n = NOTICE[lang];
  const lines = [
    n.title,
    n.intro,
    '',
    n.keepHeading,
    ...n.items.map((i) => `- ${i}`),
    n.never,
    n.retention,
    '',
    n.rightsHeading,
    ...n.rights.map((r) => `- ${r}`),
    '',
    n.draft,
    ...(n.translation ? [n.translation] : []),
    `${n.version} ${NOTICE_VERSION}`,
  ];
  return { ...shown(NOTICE_VERSION, lang, lines.join('\n')), lines, draft: true };
}

const NOTICE_WHATSAPP: Record<TextLang, (url: string) => string> = {
  en: (u) =>
    `Before your first OK, please read how your data is used.\nOtto keeps your name, number, language, each weight with its scale photo, your OK or Problem, voice notes, messages, terms, settlements, shares and complaints. It is proof for both sides, kept at least one year.\nYou can see and download all of it, stop messages (reply STOP) and complain (reply "complaint"). The workshop must answer within 90 days.\nFull notice: ${u}\nDraft for a lawyer to review.`,
  ml: (u) =>
    `ആദ്യത്തെ OK-ക്ക് മുമ്പ്, നിങ്ങളുടെ വിവരങ്ങൾ എങ്ങനെ ഉപയോഗിക്കുന്നു എന്ന് വായിക്കുക.\nനിങ്ങളുടെ പേര്, നമ്പർ, ഭാഷ, ഫോട്ടോയോടെ ഓരോ തൂക്കവും, OK അല്ലെങ്കിൽ Problem, വോയ്സ് മെസേജുകൾ, മെസേജുകൾ, നിബന്ധനകൾ, സെറ്റിൽമെന്റുകൾ, പങ്കിടലുകൾ, പരാതികൾ Otto സൂക്ഷിക്കുന്നു. രണ്ടുപേർക്കുമുള്ള തെളിവാണ്, കുറഞ്ഞത് ഒരു വർഷം സൂക്ഷിക്കും.\nഎല്ലാം കാണാം, ഡൗൺലോഡ് ചെയ്യാം, മെസേജ് നിർത്താം (STOP), പരാതി നൽകാം ("പരാതി"). 90 ദിവസത്തിനകം മറുപടി നൽകണം.\nമുഴുവൻ അറിയിപ്പ്: ${u}\nഅഭിഭാഷകൻ പരിശോധിക്കേണ്ട കരട്. പരിഭാഷയും കരടാണ്.`,
  hi: (u) =>
    `पहले OK से पहले, पढ़ें कि आपकी जानकारी कैसे इस्तेमाल होती है।\nOtto आपका नाम, नंबर, भाषा, फ़ोटो के साथ हर वज़न, आपका OK या Problem, वॉइस नोट, मैसेज, शर्तें, हिसाब, शेयर और शिकायतें रखता है। यह दोनों तरफ़ का सबूत है, कम से कम एक साल रखा जाता है।\nआप सब देख और डाउनलोड कर सकते हैं, मैसेज बंद कर सकते हैं (STOP), शिकायत कर सकते हैं ("शिकायत")। 90 दिन में जवाब देना होगा।\nपूरी सूचना: ${u}\nवकील के लिए मसौदा। अनुवाद भी मसौदा है।`,
  bn: (u) =>
    `প্রথম OK-র আগে, আপনার তথ্য কীভাবে ব্যবহার হয় পড়ে নিন।\nOtto আপনার নাম, নম্বর, ভাষা, ছবিসহ প্রতিটি ওজন, আপনার OK বা Problem, ভয়েস নোট, মেসেজ, শর্ত, হিসাব, শেয়ার আর অভিযোগ রাখে। এটা দুই পক্ষের প্রমাণ, অন্তত এক বছর রাখা হয়।\nআপনি সব দেখতে ও ডাউনলোড করতে পারেন, মেসেজ বন্ধ করতে পারেন (STOP), অভিযোগ করতে পারেন ("অভিযোগ")। 90 দিনের মধ্যে উত্তর দিতে হবে।\nপুরো নোটিশ: ${u}\nআইনজীবীর জন্য খসড়া। অনুবাদও খসড়া।`,
  ta: (u) =>
    `முதல் OK-க்கு முன், உங்கள் தகவல் எப்படிப் பயன்படுகிறது என்று படியுங்கள்.\nஉங்கள் பெயர், எண், மொழி, புகைப்படத்துடன் ஒவ்வொரு எடை, உங்கள் OK அல்லது Problem, குரல் செய்திகள், செய்திகள், நிபந்தனைகள், கணக்குகள், பகிர்வுகள், புகார்கள் Otto-வில் இருக்கும். இது இருவருக்குமான சான்று, குறைந்தது ஒரு வருடம் வைக்கப்படும்.\nஎல்லாவற்றையும் பார்க்கலாம், பதிவிறக்கலாம், செய்திகளை நிறுத்தலாம் (STOP), புகார் செய்யலாம் ("புகார்"). 90 நாட்களுக்குள் பதில் தர வேண்டும்.\nமுழு அறிவிப்பு: ${u}\nவழக்கறிஞருக்கான வரைவு. மொழிபெயர்ப்பும் வரைவு.`,
};

/** The short notice sent on WhatsApp (interactive bodies hold 1,024 characters), with a link to the full one. */
export function noticeWhatsApp(lang: TextLang, fullNoticeUrl: string): ShownText {
  return shown(NOTICE_VERSION, lang, NOTICE_WHATSAPP[lang](fullNoticeUrl));
}

// WhatsApp opt-in

const OPT_IN: Record<TextLang, (workshop: string) => string> = {
  en: (w) =>
    `${w} will send you WhatsApp messages about the gold you are given and return: weights to confirm, receipts, reminders, settlements and answers to complaints. No advertising. Reply STOP at any time to end them.`,
  ml: (w) =>
    `${w} നിങ്ങൾക്ക് തരുന്നതും നിങ്ങൾ തിരികെ തരുന്നതുമായ സ്വർണത്തെക്കുറിച്ച് WhatsApp മെസേജുകൾ അയക്കും: ഉറപ്പിക്കാനുള്ള തൂക്കങ്ങൾ, രസീതുകൾ, ഓർമ്മപ്പെടുത്തലുകൾ, സെറ്റിൽമെന്റുകൾ, പരാതികൾക്കുള്ള മറുപടികൾ. പരസ്യങ്ങളില്ല. നിർത്താൻ എപ്പോൾ വേണമെങ്കിലും STOP എന്ന് മറുപടി അയക്കുക.`,
  hi: (w) =>
    `${w} आपको दिए और आपके लौटाए सोने के बारे में WhatsApp मैसेज भेजेगी: पक्का करने के लिए वज़न, रसीदें, याद दिलाना, हिसाब और शिकायतों के जवाब। कोई विज्ञापन नहीं। बंद करने के लिए कभी भी STOP लिखकर भेजें।`,
  bn: (w) =>
    `${w} আপনাকে দেওয়া আর আপনার ফেরত দেওয়া সোনা নিয়ে WhatsApp মেসেজ পাঠাবে: নিশ্চিত করার ওজন, রসিদ, মনে করানো, হিসাব আর অভিযোগের উত্তর। কোনো বিজ্ঞাপন নয়। বন্ধ করতে যেকোনো সময় STOP লিখে পাঠান।`,
  ta: (w) =>
    `${w} உங்களுக்கு கொடுக்கும், நீங்கள் திருப்பும் தங்கம் பற்றி WhatsApp செய்திகளை அனுப்பும்: உறுதி செய்ய வேண்டிய எடைகள், ரசீதுகள், நினைவூட்டல்கள், கணக்குத் தீர்வுகள், புகார்களுக்கான பதில்கள். விளம்பரம் இல்லை. நிறுத்த எப்போது வேண்டுமானாலும் STOP என்று பதில் அனுப்புங்கள்.`,
};

/** The words a person agrees to before any business-started WhatsApp message. They name the business, as Meta asks. */
export function optInWords(lang: TextLang, workshop: string): ShownText {
  return shown(OPT_IN_VERSION, lang, OPT_IN[lang](workshop));
}

// A guardian's consent for someone under 18

const GUARDIAN: Record<TextLang, (minor: string, workshop: string) => string> = {
  en: (m, w) =>
    `I am the parent or guardian of ${m}, who is under 18. I agree that ${w} may keep a record of ${m}'s gold work in Otto, as the privacy notice says, and that ${m} may confirm weights. I can take this back at any time by telling ${w}.`,
  ml: (m, w) =>
    `18 വയസ്സിൽ താഴെയുള്ള ${m} ന്റെ മാതാവോ പിതാവോ രക്ഷിതാവോ ആണ് ഞാൻ. സ്വകാര്യതാ അറിയിപ്പിൽ പറയുന്നതുപോലെ ${m} ന്റെ സ്വർണപ്പണിയുടെ രേഖ ${w} Otto-യിൽ സൂക്ഷിക്കുന്നതിനും ${m} തൂക്കങ്ങൾ ഉറപ്പിക്കുന്നതിനും ഞാൻ സമ്മതിക്കുന്നു. ${w} നെ അറിയിച്ച് എപ്പോൾ വേണമെങ്കിലും ഇത് പിൻവലിക്കാം.`,
  hi: (m, w) =>
    `मैं ${m} का माता-पिता या अभिभावक हूँ, जिसकी उम्र 18 से कम है। मैं सहमत हूँ कि ${w} गोपनीयता सूचना के अनुसार ${m} के सोने के काम का रिकॉर्ड Otto में रखे, और ${m} वज़न पक्का कर सके। मैं ${w} को बताकर कभी भी यह सहमति वापस ले सकता हूँ।`,
  bn: (m, w) =>
    `আমি ${m}-এর বাবা, মা বা অভিভাবক, যার বয়স 18-র কম। গোপনীয়তার নোটিশে যেমন বলা আছে, ${w} Otto-তে ${m}-এর সোনার কাজের রেকর্ড রাখবে আর ${m} ওজন নিশ্চিত করতে পারবে, এতে আমি রাজি। ${w}-কে জানিয়ে যেকোনো সময় এই সম্মতি ফিরিয়ে নিতে পারি।`,
  ta: (m, w) =>
    `நான் 18 வயதுக்குக் குறைவான ${m} இன் பெற்றோர் அல்லது பாதுகாவலர். தனியுரிமை அறிவிப்பில் சொன்னபடி ${m} இன் தங்க வேலையின் பதிவை ${w} Otto-வில் வைக்கவும், ${m} எடைகளை உறுதி செய்யவும் நான் ஒப்புக்கொள்கிறேன். ${w}-இடம் சொல்லி எப்போது வேண்டுமானாலும் இதைத் திரும்பப் பெறலாம்.`,
};

/** What a parent or guardian agrees to before a person under 18 can be issued gold or confirm anything. */
export function guardianWords(lang: TextLang, minor: string, workshop: string): ShownText {
  return shown(GUARDIAN_VERSION, lang, GUARDIAN[lang](minor, workshop));
}

// Sharing the record

const SHARE: Record<TextLang, string> = {
  en: 'Only you can share your record. The person you choose sees gold handled, lots delivered, the on-time share, wastage against your terms and disputes. They do not see your messages or photos. The share ends on the date you pick, and you can stop it at any time.',
  ml: 'നിങ്ങളുടെ രേഖ നിങ്ങൾക്ക് മാത്രമേ പങ്കിടാൻ കഴിയൂ. നിങ്ങൾ തിരഞ്ഞെടുക്കുന്നയാൾ കാണുന്നത്: കൈകാര്യം ചെയ്ത സ്വർണം, ഏൽപ്പിച്ച ലോട്ടുകൾ, സമയത്ത് തീർത്തതിന്റെ പങ്ക്, നിബന്ധനയുമായി താരതമ്യം ചെയ്ത പണിക്കുറവ്, തർക്കങ്ങൾ. നിങ്ങളുടെ മെസേജുകളോ ഫോട്ടോകളോ അവർ കാണില്ല. നിങ്ങൾ തിരഞ്ഞെടുക്കുന്ന തീയതിയിൽ പങ്കിടൽ അവസാനിക്കും, എപ്പോൾ വേണമെങ്കിലും നിർത്താം.',
  hi: 'आपका रिकॉर्ड सिर्फ़ आप साझा कर सकते हैं। आपके चुने व्यक्ति को दिखेगा: संभाला गया सोना, सौंपे गए लॉट, समय पर काम का हिस्सा, शर्तों के मुकाबले घटत, और विवाद। उन्हें आपके मैसेज या फ़ोटो नहीं दिखेंगे। साझा करना आपकी चुनी तारीख पर ख़त्म होगा, और आप इसे कभी भी रोक सकते हैं।',
  bn: 'শুধু আপনিই আপনার রেকর্ড শেয়ার করতে পারেন। আপনি যাকে বাছবেন তিনি দেখবেন: সামলানো সোনা, জমা দেওয়া লট, সময়ে কাজের ভাগ, শর্তের তুলনায় ঘাটতি আর বিবাদ। তিনি আপনার মেসেজ বা ছবি দেখবেন না। আপনার বাছা তারিখে শেয়ার শেষ হবে, আর আপনি যেকোনো সময় বন্ধ করতে পারেন।',
  ta: 'உங்கள் பதிவை நீங்கள் மட்டுமே பகிர முடியும். நீங்கள் தேர்ந்தெடுப்பவர் பார்ப்பது: கையாண்ட தங்கம், ஒப்படைத்த லாட்கள், சரியான நேரத்தில் முடித்த பங்கு, நிபந்தனையோடு ஒப்பிட்ட சேதாரம், சர்ச்சைகள். உங்கள் செய்திகளையோ புகைப்படங்களையோ அவர் பார்க்க மாட்டார். நீங்கள் தேர்ந்தெடுக்கும் தேதியில் பகிர்வு முடியும், எப்போது வேண்டுமானாலும் நிறுத்தலாம்.',
};

/** Shown next to "Share my record"; the consent stores its version and hash. */
export function shareWords(lang: TextLang): ShownText {
  return shown(SHARE_VERSION, lang, SHARE[lang]);
}
