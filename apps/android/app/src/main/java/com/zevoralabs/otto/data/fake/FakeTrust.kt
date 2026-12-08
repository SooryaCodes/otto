package com.zevoralabs.otto.data.fake

import com.zevoralabs.otto.camera.PhotoHash
import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.Grievance
import com.zevoralabs.otto.data.model.GrievanceParty
import com.zevoralabs.otto.data.model.GrievanceState
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.data.model.ShownText
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.math.PI
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * The WhatsApp opt-in words, copied byte for byte from `optInWords` in
 * packages/domain/src/privacy.ts. Same words and workshop name give the same SHA-256 as the API
 * (FakeTrustTest checks it for "Sample Gold Works").
 */
internal object FakeOptInWords {
    const val VERSION = "whatsapp-2026-12-01"
    const val NOTICE_VERSION = "notice-2026-12-01"

    private val templates: Map<String, (String) -> String> = mapOf(
        "en" to { w -> "${w} will send you WhatsApp messages about the gold you are given and return: weights to confirm, receipts, reminders, settlements and answers to complaints. No advertising. Reply STOP at any time to end them." },
        "ml" to { w -> "${w} നിങ്ങൾക്ക് തരുന്നതും നിങ്ങൾ തിരികെ തരുന്നതുമായ സ്വർണത്തെക്കുറിച്ച് WhatsApp മെസേജുകൾ അയക്കും: ഉറപ്പിക്കാനുള്ള തൂക്കങ്ങൾ, രസീതുകൾ, ഓർമ്മപ്പെടുത്തലുകൾ, സെറ്റിൽമെന്റുകൾ, പരാതികൾക്കുള്ള മറുപടികൾ. പരസ്യങ്ങളില്ല. നിർത്താൻ എപ്പോൾ വേണമെങ്കിലും STOP എന്ന് മറുപടി അയക്കുക." },
        "hi" to { w -> "${w} आपको दिए और आपके लौटाए सोने के बारे में WhatsApp मैसेज भेजेगी: पक्का करने के लिए वज़न, रसीदें, याद दिलाना, हिसाब और शिकायतों के जवाब। कोई विज्ञापन नहीं। बंद करने के लिए कभी भी STOP लिखकर भेजें।" },
        "bn" to { w -> "${w} আপনাকে দেওয়া আর আপনার ফেরত দেওয়া সোনা নিয়ে WhatsApp মেসেজ পাঠাবে: নিশ্চিত করার ওজন, রসিদ, মনে করানো, হিসাব আর অভিযোগের উত্তর। কোনো বিজ্ঞাপন নয়। বন্ধ করতে যেকোনো সময় STOP লিখে পাঠান।" },
        "ta" to { w -> "${w} உங்களுக்கு கொடுக்கும், நீங்கள் திருப்பும் தங்கம் பற்றி WhatsApp செய்திகளை அனுப்பும்: உறுதி செய்ய வேண்டிய எடைகள், ரசீதுகள், நினைவூட்டல்கள், கணக்குத் தீர்வுகள், புகார்களுக்கான பதில்கள். விளம்பரம் இல்லை. நிறுத்த எப்போது வேண்டுமானாலும் STOP என்று பதில் அனுப்புங்கள்." },
    )

    /** An unknown language falls back to English, and says so in `lang`. */
    fun words(lang: String, workshop: String): ShownText {
        val chosen = if (lang in templates) lang else "en"
        val text = templates.getValue(chosen)(workshop)
        return ShownText(VERSION, chosen, text, PhotoHash.sha256Hex(text.toByteArray(Charsets.UTF_8)))
    }
}

/**
 * The privacy notice, line for line as `privacyNotice(lang).lines` in packages/domain/src/privacy.ts
 * builds it for NOTICE_VERSION. Joined with "\n" it hashes the same as the API (FakeTrustTest checks
 * every language), so the sample shows the words the API would record.
 */
internal object FakeNotice {
    const val VERSION = FakeOptInWords.NOTICE_VERSION

    private val lines: Map<String, List<String>> = mapOf(
        "en" to listOf(
            "How Otto uses your data",
            "The workshop that gives you gold keeps a record of it in Otto. This is what it keeps about you, and why.",
            "",
            "What is kept",
            "- Your name and WhatsApp number: to know who you are and to send you weights to check.",
            "- Your language: to write to you in it.",
            "- Whether you are under 18, and if so a parent's or guardian's name and number: the law needs their OK first.",
            "- Each weight, its scale photo and the photo's hash: proof of the gold given to you and returned by you.",
            "- Your OK or Problem on each weight, and how and when you gave it: proof that both sides agreed.",
            "- Voice notes you send and what Otto heard: so you can reply by voice. Only a tap locks a weight.",
            "- Messages between you and the workshop: a log both sides can check.",
            "- Your terms and settlements: to work out what you are owed.",
            "- Who you share your record with, and until when: so only people you choose can see it.",
            "- Complaints you raise and the answers: so each one is answered within 90 days.",
            "- Your OK to WhatsApp messages: proof that you agreed.",
            "Otto never asks for Aadhaar or a bank password.",
            "Entries and logs are kept for at least one year, and for as long as tax law requires. They are chained together, so nobody can change or delete one quietly. A mistake is fixed by a new entry that both sides confirm.",
            "",
            "What you can do",
            "- See everything about you on your account page at any time, and download a copy.",
            "- Stop WhatsApp messages: reply STOP, or use your account page.",
            "- Stop sharing your record in one tap.",
            "- Raise a complaint on your account page, or reply \"complaint\" on WhatsApp. The workshop must answer within 90 days.",
            "- If you are not happy with the answer, you can complain to the Data Protection Board of India.",
            "",
            "Draft for a lawyer to review.",
            "Version notice-2026-12-01",
        ),
        "ml" to listOf(
            "Otto നിങ്ങളുടെ വിവരങ്ങൾ എങ്ങനെ ഉപയോഗിക്കുന്നു",
            "നിങ്ങൾക്ക് സ്വർണം തരുന്ന വർക്ക്ഷോപ്പ് അതിന്റെ രേഖ Otto-യിൽ സൂക്ഷിക്കുന്നു. നിങ്ങളെക്കുറിച്ച് സൂക്ഷിക്കുന്നത് ഇവയാണ്, എന്തിനെന്നും.",
            "",
            "സൂക്ഷിക്കുന്നത്",
            "- നിങ്ങളുടെ പേരും WhatsApp നമ്പറും: നിങ്ങളെ തിരിച്ചറിയാനും ഉറപ്പിക്കാനുള്ള തൂക്കങ്ങൾ അയക്കാനും.",
            "- നിങ്ങളുടെ ഭാഷ: ആ ഭാഷയിൽ എഴുതാൻ.",
            "- 18 വയസ്സിൽ താഴെയാണോ എന്ന്, ആണെങ്കിൽ രക്ഷിതാവിന്റെ പേരും നമ്പറും: ആദ്യം രക്ഷിതാവിന്റെ സമ്മതം വേണമെന്ന് നിയമം പറയുന്നു.",
            "- ഓരോ തൂക്കവും, ത്രാസിന്റെ ഫോട്ടോയും, ഫോട്ടോയുടെ ഹാഷും: നിങ്ങൾക്ക് തന്നതും നിങ്ങൾ തിരികെ തന്നതുമായ സ്വർണത്തിന്റെ തെളിവ്.",
            "- ഓരോ തൂക്കത്തിനും നിങ്ങൾ പറഞ്ഞ OK അല്ലെങ്കിൽ Problem, എങ്ങനെ, എപ്പോൾ എന്നും: രണ്ടുപേരും സമ്മതിച്ചതിന്റെ തെളിവ്.",
            "- നിങ്ങൾ അയക്കുന്ന വോയ്സ് മെസേജുകളും Otto കേട്ടതും: ശബ്ദത്തിൽ മറുപടി പറയാൻ. ബട്ടൺ അമർത്തിയാൽ മാത്രമേ തൂക്കം ലോക്ക് ആകൂ.",
            "- നിങ്ങളും വർക്ക്ഷോപ്പും തമ്മിലുള്ള മെസേജുകൾ: രണ്ടുപേർക്കും പരിശോധിക്കാവുന്ന രേഖ.",
            "- നിങ്ങളുടെ നിബന്ധനകളും സെറ്റിൽമെന്റുകളും: നിങ്ങൾക്ക് കിട്ടാനുള്ളത് കണക്കാക്കാൻ.",
            "- നിങ്ങളുടെ രേഖ ആരുമായി, എന്നുവരെ പങ്കിടുന്നു എന്ന്: നിങ്ങൾ തിരഞ്ഞെടുക്കുന്നവർ മാത്രം കാണാൻ.",
            "- നിങ്ങൾ നൽകുന്ന പരാതികളും മറുപടികളും: ഓരോന്നിനും 90 ദിവസത്തിനകം മറുപടി കിട്ടാൻ.",
            "- WhatsApp മെസേജുകൾക്ക് നിങ്ങൾ നൽകിയ സമ്മതം: നിങ്ങൾ സമ്മതിച്ചതിന്റെ തെളിവ്.",
            "Otto ഒരിക്കലും ആധാറോ ബാങ്ക് പാസ്‌വേഡോ ചോദിക്കില്ല.",
            "എൻട്രികളും ലോഗുകളും കുറഞ്ഞത് ഒരു വർഷവും, നികുതി നിയമം ആവശ്യപ്പെടുന്നത്ര കാലവും സൂക്ഷിക്കും. അവ ചങ്ങലയായി ബന്ധിച്ചതാണ്, അതിനാൽ ആർക്കും രഹസ്യമായി ഒന്നും മാറ്റാനോ മായ്ക്കാനോ കഴിയില്ല. തെറ്റ് തിരുത്തുന്നത് രണ്ടുപേരും ഉറപ്പിക്കുന്ന പുതിയ എൻട്രിയിലൂടെയാണ്.",
            "",
            "നിങ്ങൾക്ക് ചെയ്യാവുന്നത്",
            "- നിങ്ങളെക്കുറിച്ചുള്ളതെല്ലാം എപ്പോഴും അക്കൗണ്ട് പേജിൽ കാണാം, ഒരു കോപ്പി ഡൗൺലോഡ് ചെയ്യാം.",
            "- WhatsApp മെസേജുകൾ നിർത്താം: STOP എന്ന് മറുപടി അയക്കുക, അല്ലെങ്കിൽ അക്കൗണ്ട് പേജ് ഉപയോഗിക്കുക.",
            "- രേഖ പങ്കിടുന്നത് ഒറ്റ ടാപ്പിൽ നിർത്താം.",
            "- അക്കൗണ്ട് പേജിൽ പരാതി നൽകാം, അല്ലെങ്കിൽ WhatsApp-ൽ \"പരാതി\" എന്ന് മറുപടി അയക്കാം. വർക്ക്ഷോപ്പ് 90 ദിവസത്തിനകം മറുപടി നൽകണം.",
            "- മറുപടിയിൽ തൃപ്തിയില്ലെങ്കിൽ ഇന്ത്യയിലെ ഡാറ്റ പ്രൊട്ടക്ഷൻ ബോർഡിൽ പരാതി നൽകാം.",
            "",
            "ഇത് ഒരു അഭിഭാഷകൻ പരിശോധിക്കേണ്ട കരടാണ്.",
            "ഭാഷ അറിയുന്ന ഒരാൾ പരിശോധിക്കുന്നതുവരെ ഈ പരിഭാഷ കരട് മാത്രമാണ്.",
            "പതിപ്പ് notice-2026-12-01",
        ),
        "hi" to listOf(
            "Otto आपकी जानकारी का इस्तेमाल कैसे करता है",
            "जो वर्कशॉप आपको सोना देती है, वह उसका रिकॉर्ड Otto में रखती है। आपके बारे में यह रखा जाता है, और इसलिए।",
            "",
            "क्या रखा जाता है",
            "- आपका नाम और WhatsApp नंबर: आपको पहचानने और जाँचने के लिए वज़न भेजने के लिए।",
            "- आपकी भाषा: उसी में लिखने के लिए।",
            "- आपकी उम्र 18 से कम है या नहीं, और कम है तो माता-पिता या अभिभावक का नाम और नंबर: कानून के अनुसार पहले उनकी मंज़ूरी चाहिए।",
            "- हर वज़न, तराज़ू की फ़ोटो और फ़ोटो का हैश: आपको दिए गए और आपके लौटाए सोने का सबूत।",
            "- हर वज़न पर आपका OK या Problem, और कैसे और कब दिया: दोनों तरफ़ की सहमति का सबूत।",
            "- आपके भेजे वॉइस नोट और Otto ने जो सुना: ताकि आप बोलकर जवाब दे सकें। सिर्फ़ बटन दबाने से वज़न लॉक होता है।",
            "- आपके और वर्कशॉप के बीच के मैसेज: एक रिकॉर्ड जिसे दोनों जाँच सकें।",
            "- आपकी शर्तें और हिसाब: आपको कितना मिलना है, यह निकालने के लिए।",
            "- आपने अपना रिकॉर्ड किसके साथ और कब तक साझा किया: ताकि सिर्फ़ आपके चुने लोग देख सकें।",
            "- आपकी शिकायतें और उनके जवाब: ताकि हर शिकायत का जवाब 90 दिन में मिले।",
            "- WhatsApp मैसेज के लिए आपकी सहमति: आपकी हाँ का सबूत।",
            "Otto कभी आधार या बैंक पासवर्ड नहीं माँगता।",
            "एंट्री और लॉग कम से कम एक साल, और जब तक टैक्स कानून कहे तब तक रखे जाते हैं। वे एक चेन में जुड़े हैं, इसलिए कोई चुपचाप कुछ बदल या मिटा नहीं सकता। गलती एक नई एंट्री से सुधरती है जिसे दोनों तरफ़ पक्का करते हैं।",
            "",
            "आप क्या कर सकते हैं",
            "- अपने अकाउंट पेज पर अपने बारे में सब कुछ कभी भी देखें, और उसकी कॉपी डाउनलोड करें।",
            "- WhatsApp मैसेज बंद करें: STOP लिखकर भेजें, या अकाउंट पेज इस्तेमाल करें।",
            "- अपना रिकॉर्ड साझा करना एक टैप में रोकें।",
            "- अकाउंट पेज पर शिकायत करें, या WhatsApp पर \"शिकायत\" लिखकर भेजें। वर्कशॉप को 90 दिन में जवाब देना होगा।",
            "- जवाब से संतुष्ट न हों तो भारत के डेटा प्रोटेक्शन बोर्ड में शिकायत कर सकते हैं।",
            "",
            "यह मसौदा है, इसे वकील को जाँचना है।",
            "जब तक कोई मूल भाषी इसे जाँच न ले, यह अनुवाद मसौदा है।",
            "संस्करण notice-2026-12-01",
        ),
        "bn" to listOf(
            "Otto আপনার তথ্য কীভাবে ব্যবহার করে",
            "যে ওয়ার্কশপ আপনাকে সোনা দেয়, তারা তার হিসাব Otto-তে রাখে। আপনার সম্পর্কে যা রাখা হয়, আর কেন।",
            "",
            "যা রাখা হয়",
            "- আপনার নাম আর WhatsApp নম্বর: আপনাকে চিনতে আর মিলিয়ে দেখার জন্য ওজন পাঠাতে।",
            "- আপনার ভাষা: সেই ভাষায় লিখতে।",
            "- আপনার বয়স 18-র কম কিনা, আর কম হলে বাবা, মা বা অভিভাবকের নাম ও নম্বর: আইন অনুযায়ী আগে তাঁর সম্মতি লাগে।",
            "- প্রতিটি ওজন, দাঁড়িপাল্লার ছবি আর ছবির হ্যাশ: আপনাকে দেওয়া আর আপনার ফেরত দেওয়া সোনার প্রমাণ।",
            "- প্রতিটি ওজনে আপনার OK বা Problem, কীভাবে আর কখন দিলেন: দুই পক্ষ একমত হওয়ার প্রমাণ।",
            "- আপনার পাঠানো ভয়েস নোট আর Otto যা শুনেছে: যাতে আপনি মুখে উত্তর দিতে পারেন। শুধু বোতাম টিপলেই ওজন লক হয়।",
            "- আপনার আর ওয়ার্কশপের মধ্যে মেসেজ: এমন একটা লগ যা দুই পক্ষই দেখতে পারে।",
            "- আপনার শর্ত আর হিসাব: আপনার কত পাওনা তা বের করতে।",
            "- আপনার রেকর্ড কার সঙ্গে, কতদিন পর্যন্ত শেয়ার করেছেন: যাতে শুধু আপনার বাছাই করা লোকেরাই দেখে।",
            "- আপনার অভিযোগ আর তার উত্তর: যাতে প্রতিটির উত্তর 90 দিনের মধ্যে মেলে।",
            "- WhatsApp মেসেজে আপনার সম্মতি: আপনি রাজি হয়েছেন তার প্রমাণ।",
            "Otto কখনো আধার বা ব্যাংকের পাসওয়ার্ড চায় না।",
            "এন্ট্রি আর লগ অন্তত এক বছর, আর কর আইন যতদিন বলে ততদিন রাখা হয়। এগুলো শিকলের মতো জোড়া, তাই কেউ চুপিচুপি কিছু বদলাতে বা মুছতে পারে না। ভুল ঠিক হয় নতুন এন্ট্রিতে, যা দুই পক্ষই নিশ্চিত করে।",
            "",
            "আপনি যা করতে পারেন",
            "- আপনার অ্যাকাউন্ট পেজে আপনার সম্পর্কে সবকিছু যেকোনো সময় দেখুন, আর একটা কপি ডাউনলোড করুন।",
            "- WhatsApp মেসেজ বন্ধ করুন: STOP লিখে পাঠান, বা অ্যাকাউন্ট পেজ ব্যবহার করুন।",
            "- এক টাচে আপনার রেকর্ড শেয়ার করা বন্ধ করুন।",
            "- অ্যাকাউন্ট পেজে অভিযোগ করুন, বা WhatsApp-এ \"অভিযোগ\" লিখে পাঠান। ওয়ার্কশপকে 90 দিনের মধ্যে উত্তর দিতে হবে।",
            "- উত্তরে খুশি না হলে ভারতের ডেটা প্রোটেকশন বোর্ডে অভিযোগ করতে পারেন।",
            "",
            "এটি খসড়া, একজন আইনজীবী এটি দেখবেন।",
            "কোনো মাতৃভাষী না দেখা পর্যন্ত এই অনুবাদ খসড়া।",
            "সংস্করণ notice-2026-12-01",
        ),
        "ta" to listOf(
            "Otto உங்கள் தகவலை எப்படிப் பயன்படுத்துகிறது",
            "உங்களுக்கு தங்கம் தரும் பட்டறை அதன் பதிவை Otto-வில் வைக்கிறது. உங்களைப் பற்றி வைப்பவை இவை, ஏன் என்றும்.",
            "",
            "வைக்கப்படுபவை",
            "- உங்கள் பெயரும் WhatsApp எண்ணும்: உங்களை அடையாளம் காணவும், சரிபார்க்க எடைகளை அனுப்பவும்.",
            "- உங்கள் மொழி: அதிலேயே எழுத.",
            "- நீங்கள் 18 வயதுக்குக் கீழா என்பது, அப்படியென்றால் பெற்றோர் அல்லது பாதுகாவலரின் பெயரும் எண்ணும்: முதலில் அவரின் ஒப்புதல் வேண்டும் என்று சட்டம் சொல்கிறது.",
            "- ஒவ்வொரு எடையும், தராசுப் புகைப்படமும், புகைப்படத்தின் ஹாஷும்: உங்களுக்கு கொடுத்த, நீங்கள் திருப்பிய தங்கத்தின் சான்று.",
            "- ஒவ்வொரு எடைக்கும் உங்கள் OK அல்லது Problem, எப்படி, எப்போது என்பதும்: இருவரும் ஒப்புக்கொண்டதற்கான சான்று.",
            "- நீங்கள் அனுப்பும் குரல் செய்திகளும் Otto கேட்டதும்: குரலில் பதில் சொல்ல. பொத்தானை அழுத்தினால் மட்டுமே எடை பூட்டப்படும்.",
            "- உங்களுக்கும் பட்டறைக்கும் இடையிலான செய்திகள்: இருவரும் சரிபார்க்கக்கூடிய பதிவு.",
            "- உங்கள் நிபந்தனைகளும் கணக்குத் தீர்வுகளும்: உங்களுக்கு வர வேண்டியதைக் கணக்கிட.",
            "- உங்கள் பதிவை யாருடன், எதுவரை பகிர்ந்தீர்கள் என்பது: நீங்கள் தேர்ந்தெடுப்பவர் மட்டும் பார்க்க.",
            "- நீங்கள் கொடுக்கும் புகார்களும் பதில்களும்: ஒவ்வொன்றுக்கும் 90 நாட்களுக்குள் பதில் கிடைக்க.",
            "- WhatsApp செய்திகளுக்கு நீங்கள் கொடுத்த ஒப்புதல்: நீங்கள் ஒப்புக்கொண்டதற்கான சான்று.",
            "Otto ஒருபோதும் ஆதார் அல்லது வங்கி கடவுச்சொல்லைக் கேட்காது.",
            "பதிவுகளும் லாக்குகளும் குறைந்தது ஒரு வருடம், வரிச் சட்டம் கேட்கும் காலம் வரை வைக்கப்படும். அவை சங்கிலியாக இணைக்கப்பட்டவை, அதனால் யாரும் ரகசியமாக எதையும் மாற்றவோ அழிக்கவோ முடியாது. தவறு, இருவரும் உறுதி செய்யும் புதிய பதிவால் சரி செய்யப்படும்.",
            "",
            "நீங்கள் செய்யக்கூடியவை",
            "- உங்கள் கணக்குப் பக்கத்தில் உங்களைப் பற்றிய அனைத்தையும் எப்போதும் பார்க்கலாம், ஒரு நகலைப் பதிவிறக்கலாம்.",
            "- WhatsApp செய்திகளை நிறுத்தலாம்: STOP என்று பதில் அனுப்புங்கள், அல்லது கணக்குப் பக்கத்தைப் பயன்படுத்துங்கள்.",
            "- உங்கள் பதிவைப் பகிர்வதை ஒரே தட்டலில் நிறுத்தலாம்.",
            "- கணக்குப் பக்கத்தில் புகார் கொடுக்கலாம், அல்லது WhatsApp-ல் \"புகார்\" என்று பதில் அனுப்பலாம். பட்டறை 90 நாட்களுக்குள் பதில் தர வேண்டும்.",
            "- பதில் திருப்தி இல்லையென்றால் இந்திய தரவுப் பாதுகாப்பு வாரியத்திடம் புகார் செய்யலாம்.",
            "",
            "இது வரைவு, ஒரு வழக்கறிஞர் சரிபார்க்க வேண்டும்.",
            "தாய்மொழியாகப் பேசுபவர் சரிபார்க்கும் வரை இந்த மொழிபெயர்ப்பு வரைவு மட்டுமே.",
            "பதிப்பு notice-2026-12-01",
        ),
    )

    /** An unknown language falls back to English, and says so in `lang`. */
    fun notice(lang: String): PrivacyNoticeText {
        val chosen = if (lang in lines) lang else "en"
        val body = lines.getValue(chosen)
        val text = body.joinToString("\n")
        return PrivacyNoticeText(VERSION, chosen, text, PhotoHash.sha256Hex(text.toByteArray(Charsets.UTF_8)), body, draft = true)
    }
}

/**
 * The sample's voice note: two soft notes, 1.6 seconds, as a 16-bit mono WAV. A generated tone,
 * not a recording of anyone (the web's sample voice is the same sound).
 */
internal object FakeVoiceNote {
    private const val RATE = 8_000
    private const val SECONDS = 1.6

    fun wav(): ByteArray {
        val samples = (RATE * SECONDS).toInt()
        val data = samples * 2
        val out = ByteBuffer.allocate(44 + data).order(ByteOrder.LITTLE_ENDIAN)
        out.put("RIFF".toByteArray()).putInt(36 + data).put("WAVE".toByteArray())
        out.put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(RATE).putInt(RATE * 2).putShort(2).putShort(16)
        out.put("data".toByteArray()).putInt(data)
        val fade = RATE * 0.08
        for (i in 0 until samples) {
            val t = i.toDouble() / RATE
            val hz = if (t < SECONDS / 2) 392.0 else 523.0
            val edge = minOf(1.0, i / fade, (samples - i) / fade)
            out.putShort((sin(2 * PI * hz * t) * 0.18 * edge * Short.MAX_VALUE).roundToInt().toShort())
        }
        return out.array()
    }

    private const val NAME = "sample-voice.wav"

    /** Where [file] writes it, as the URL a complaint carries. */
    fun uri(dir: File): String = File(dir, NAME).toURI().toString()

    /** Written into the fake's photo folder when missing, so a player can open it like a downloaded file. Null if it cannot be written. */
    fun file(dir: File): File? = runCatching {
        File(dir, NAME).apply {
            if (!exists()) {
                parentFile?.mkdirs()
                writeBytes(wav())
            }
        }
    }.getOrNull()
}

/**
 * Complaints with the API's 90-day clock (`grievanceClock` in packages/domain/src/trust.ts),
 * worked out against today on every read so the sample stays right on any day.
 */
internal class FakeGrievances(private val today: () -> LocalDate, private val now: () -> OffsetDateTime) {
    private class Row(var grievance: Grievance, val raisedAt: OffsetDateTime, var answeredOn: LocalDate? = null)

    private val rows = mutableListOf<Row>()

    fun add(id: String, party: GrievanceParty, text: String, via: String, raisedAt: OffsetDateTime, lotId: String? = null, audioUrl: String? = null) {
        rows += Row(
            Grievance(id = id, partyId = party.id, lotId = lotId, text = text, via = via, raisedAt = raisedAt.format(ISO), audioUrl = audioUrl, party = party),
            raisedAt = raisedAt,
        )
    }

    /** Newest first. `open` includes overdue ones, as the API does. */
    fun list(status: String?): List<Grievance> =
        rows.sortedByDescending { it.raisedAt }.map(::withClock).filter { status == null || it.status == status }

    fun answer(id: String, text: String, at: OffsetDateTime = now()): Grievance {
        val row = rows.firstOrNull { it.grievance.id == id }
            ?: throw ApiException(404, "GRIEVANCE_NOT_FOUND", "No complaint with this id.")
        if (row.answeredOn != null) throw ApiException(409, "GRIEVANCE_ANSWERED", "This complaint already has an answer.")
        val answer = text.trim()
        if (answer.length !in 2..1000) throw ApiException(400, "VALIDATION", "An answer needs 2 to 1000 characters.")
        row.grievance = row.grievance.copy(answer = answer, answeredAt = at.format(ISO))
        row.answeredOn = at.toLocalDate()
        return withClock(row)
    }

    private fun withClock(row: Row): Grievance {
        val due = row.raisedAt.toLocalDate().plusDays(ANSWER_DAYS)
        val answeredOn = row.answeredOn
        return if (answeredOn != null) {
            row.grievance.copy(
                status = GrievanceState.ANSWERED, state = GrievanceState.ANSWERED, dueDate = due.toString(),
                daysLeft = ChronoUnit.DAYS.between(answeredOn, due).toInt(), overdue = false, answeredLate = answeredOn > due,
            )
        } else {
            val left = ChronoUnit.DAYS.between(today(), due).toInt()
            row.grievance.copy(
                status = GrievanceState.OPEN, state = if (left < 0) GrievanceState.OVERDUE else GrievanceState.OPEN,
                dueDate = due.toString(), daysLeft = left, overdue = left < 0, answeredLate = false,
            )
        }
    }

    private companion object {
        /** DPDP Rules 2025: GRIEVANCE_ANSWER_DAYS in the domain. */
        const val ANSWER_DAYS = 90L
        val ISO: DateTimeFormatter = DateTimeFormatter.ISO_OFFSET_DATE_TIME
    }
}
