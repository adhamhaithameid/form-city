/**
 * What the app must know about a language to read a survey: the small words that say nothing on their own, and the
 * titles that form tools give to the time, the email, the phone, and the name columns.
 * Adding a language: one line in STOP, and its words in TITLES. The tests check that no list is empty or doubled.
 */

/** Small words. Words with fewer than 3 letters are left out by the counter, so only longer ones are here. */
const STOP: Record<string, string> = {
  en: `the and for are but not you all any can had her was one our out has him his how its may new now old see two way who did get let put say she too use with that this from have they will your what when been were them then than into some more very just also only over such much many most both each does done like want need would could should about there their which while these those here where cant dont isnt ive`,
  // In normalized form: alef unified, taa marbuta as haa.
  ar: `في من على الى عن مع هذا هذه ذلك تلك هو هي هم هن انا نحن انت كان كانت يكون تكون ان انه انها لا ما لم لن قد كل بعض او ثم حتى كما لكن اذا الذي التي الذين هناك هنا جدا فقط ايضا عند عندما بعد قبل بين خلال منذ لقد لدي لدينا نتمني نتمنى`,
  es: `los las una uno unos unas del que por para con como más pero sus muy sin sobre este esta estos estas eso esa ese también hay fue ser son está están era eran tiene tienen todo toda todos todas porque cuando donde quien desde hasta entre cada nos les hace puede solo algo nada así aunque muchas muchos mucho mucha`,
  fr: `les des une est que qui dans pour pas sur avec plus par sont ont mais nous vous ils elle elles son ses leur leurs cette ces cet aussi tout tous toute toutes très bien être avoir fait comme car donc sans sous entre même été était peut trop peu moins encore plusieurs quand notre votre mes mon ton aux`,
  de: `der die das und ist nicht ein eine einen einem einer eines mit für auf den dem des von sich auch als bei nach aus wie oder aber wenn nur noch sind war waren wird werden kann können hat haben hätte sehr mehr man wir ihr sie ich zum zur über unter vor durch gegen ohne schon immer alle alles dass weil etwas mein dein sein diese dieser dieses hier dort`,
  pt: `uma uns umas dos das nos nas por para com como mais mas seu sua seus suas muito muita muitos muitas sem sobre este esta estes estas isso esse essa também são foi ser está estão era tem têm tudo todo toda todos todas porque quando onde quem desde até entre cada pode que não pelo pela só ainda bem`,
  it: `gli una uno del della dello dei delle degli che per con come più sono non nel nella nelle nei sul sulla questo questa questi queste quello quella anche era essere stato hanno tutto tutti tutta tutte perché quando dove chi dalla dal alla alle allo tra fra molto molta molti molte poco senza solo ogni suo sua loro`,
  nl: `het een van dat die niet zijn met voor maar ook als bij aan uit naar door over dan nog wel kan kunnen heeft hebben was waren wordt worden zou deze dit daar hier meer veel zeer erg geen iets alle alles omdat wanneer waar wie wat mijn jouw onze ons hun zij wij jullie`,
  pl: `nie jest się dla ale jak czy tak już tylko być był była było były ten tego tej tym też oraz lub przez przy pod nad bez bardzo więcej może można mam mają który która które wszystko wszystkie żeby gdy gdzie kiedy kto jego jej ich nas nam was`,
  tr: `bir için çok daha gibi olan olarak ama ancak ile veya değil var yok kadar sonra önce her tüm bütün biz siz ben sen onlar bunu buna bunun şey şeyler nasıl neden çünkü diye ise iyi olsa olması olur oldu olmalı`,
  ru: `что как это для так его она они все был была было были быть есть нет или при под над без уже еще ещё только очень можно надо если когда где кто мне нас вас нам вам мой наш ваш этот эта эти чтобы потому тоже также более больше меньше по-моему который которая которые`,
  uk: `що як для так його вона вони все був була було були бути або при під над без вже ще тільки дуже можна треба якщо коли хто мені нас вас нам вам мій наш ваш цей ця тому теж також більше менше який яка які щоб немає`,
  id: `yang dan untuk dengan dari ini itu tidak ada pada juga saya kami kita anda mereka akan lebih sudah bisa dapat karena atau tapi tetapi seperti sangat banyak semua dalam oleh saat agar bagi hanya masih belum para sebagai adalah harus lagi`,
  ms: `yang dan untuk dengan dari ini itu tidak ada pada juga saya kami kita anda mereka akan lebih sudah boleh dapat kerana atau tetapi seperti sangat banyak semua dalam oleh supaya bagi hanya masih belum para sebagai ialah adalah perlu lagi`,
  vi: `của và các cho không với một những được này khi đến như trong rất nhiều hơn cũng thì mà tôi bạn chúng nên phải từ vào lại đã đang sẽ rồi nếu hoặc nhưng còn chỉ`,
  hi: `और का की के में है हैं को से पर यह वह कि जो नहीं एक भी था थी थे हो तो ही कर करना लिए बहुत अधिक ज्यादा कुछ सब सभी मैं हम आप वे इस उस इन उन या लेकिन क्योंकि जब तक अपने होना चाहिए`,
  bn: `এবং এর এই যে জন্য না করে করা থেকে আমি আমরা আমার আমাদের আপনি তারা তার সে কিন্তু অথবা হয় হবে ছিল আছে নেই খুব অনেক আরও আরো সব একটি কিছু যদি যখন কারণ সাথে মধ্যে`,
  ur: `اور کا کی کے میں ہے ہیں کو سے پر یہ وہ کہ جو نہیں ایک بھی تھا تھی تھے ہو تو ہی کر کرنا لیے بہت زیادہ کچھ سب تمام ہم اپ اس ان یا لیکن کیونکہ جب تک اپنے ہونا چاہیے`,
  fa: `در از این که است را با برای های هم یک نیست می شود شده بود باشد هستند خیلی بسیار بیشتر همه هر اما ولی اگر چون وقتی ما شما من او انها تا نه یا باید دارد دارند کنند کرده نمی`,
  he: `של את על עם זה זאת זו לא כן יש אין הוא היא הם הן אני אנחנו אתה אתם גם או אבל כי אם רק עוד יותר מאוד כל היה היו להיות כמו אחרי לפני בין לנו לי שלי שלנו צריך הרבה`,
  sv: `och att det som för med den till inte har var ett men mer mycket kan ska skulle från när där här också bara alla allt vara är jag man oss era deras denna detta dessa eller efter innan utan över under mellan`,
  da: `det som for med den til ikke har var men mere meget kan skal skulle fra når der her også kun alle alt være jeg man dem deres denne dette disse eller efter før uden over under mellem godt`,
  no: `det som for med den til ikke har var men mer mye kan skal skulle fra når der her også bare alle alt være jeg man oss dem deres denne dette disse eller etter før uten over under mellom veldig`,
  fi: `että niin kuin mutta kun jos tai sekä myös olla ovat oli olisi olen hän minä sinä tämä tuo nämä joka jotka mitä missä vain vielä enemmän paljon hyvin sitä siitä kaikki kanssa ilman ennen jälkeen koska`,
  cs: `pro ale jako jsou byl byla bylo byly být není nebo jen velmi více také když kde kdo který která které aby ten tato toto tyto při pod nad bez podle mezi všechno všechny může mohou moc ještě protože jeho její jejich nás nám vás`,
  ro: `este sunt pentru care din mai dar sau foarte mult multe mulți fără prin după înainte când unde cine toate toți tot această acest aceste acestea aici acolo doar poate trebuie nostru vostru lor lui era fost fie nici între peste sub`,
  hu: `hogy nem egy van volt lenne lehet kell csak már még nagyon több sok mint vagy amikor ahol aki ami ezek azok ezt azt minden mert után előtt között nélkül alatt felett jobb legyen lesz nekem nekünk`,
  el: `και του της των τον την στο στη στην στον στα για από που είναι δεν θα να με σε ένα μια ένας αλλά όταν όπου ποιος αυτό αυτή αυτά αυτές πολύ περισσότερο λίγο όλα όλοι όλες έχει έχουν ήταν μόνο επίσης γιατί χωρίς μετά πριν μας σας τους`,
  th: `และ ที่ ของ เป็น ใน มี ให้ ได้ ไม่ จะ กับ ว่า การ นี้ นั้น มาก แต่ หรือ ก็ คือ จาก โดย เพราะ อยู่ แล้ว ด้วย ควร อยาก เรา ผม ฉัน ทุก กว่า ความ ค่ะ ครับ`,
  zh: `我们 你们 他们 这个 那个 这些 那些 可以 没有 因为 所以 但是 如果 就是 还是 一个 一些 什么 怎么 非常 比较 更多 希望 觉得 需要 应该 時候 我們 你們 他們 這個 那個 這些 沒有 因為 還是 一個 什麼 怎麼 比較 覺得 應該`,
  ja: `です ます した する して いる ある ない こと もの ため よう から まで など その この それ これ あの とても もっと たい ので でも また なる なっ れる られ ください 思い 思う ほしい 欲しい`,
  ko: `그리고 하지만 그래서 너무 아주 정말 매우 조금 더욱 있는 없는 있다 없다 하는 합니다 있습니다 없습니다 좋겠습니다 좋겠어요 같아요 같습니다 우리 저는 제가 그런 이런 모든 때문에 위해 대한`,
  sw: `kwa ili lakini pia sana zaidi hii hizi huo hiyo ile yangu yetu yako wao sisi mimi wewe kama bila baada kabla kila wote yote kuwa ina wana tuna au`,
  fil: `ang mga para hindi kung ako kami tayo ikaw siya sila ito iyon yan yung lang din rin pero dahil kasi upang mas napaka lahat may mayroon wala dapat nang ating aming`
};

export const LANGUAGES = Object.keys(STOP);
const SETS: Record<string, ReadonlySet<string>> = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(/\s+/))]));

const hits = (language: string, words: ReadonlySet<string>) => [...SETS[language]!].filter((w) => words.has(w)).length;

/**
 * The small words to leave out of these answers. Each language is judged by its own small words in the text, and a
 * language counts when it has at least a fifth of the small words of the strongest one, so mixed answers work too.
 * One list for all languages would be wrong: "car" is a small word in French and a real answer in English.
 */
export function smallWordsIn(words: string[]): (word: string) => boolean {
  const all = new Set(words); // each word one time, so a common answer does not look like a language
  const found = LANGUAGES.map((language) => ({ language, n: hits(language, all) }));
  const most = Math.max(...found.map((f) => f.n));
  const sets = found.filter((f) => f.n > 0 && f.n >= most / 5).map((f) => SETS[f.language]!);
  return (word) => sets.some((s) => s.has(word));
}

const list = (s: string) => s.split('|');

/** Titles that form tools give to the time of a response. */
export const TIME_TITLES = new Set(list(
  'timestamp|time stamp|submitted at|submission date/time|date submitted|الطابع الزمني|طابع زمني|marca temporal|horodateur|horodatage|zeitstempel|carimbo de data/hora|informazioni cronologiche|tijdstempel|sygnatura czasowa|zaman damgası|отметка времени|позначка часу|cap waktu|stempel waktu|cap masa|dấu thời gian|टाइमस्टैम्प|টাইমস্ট্যাম্প|ٹائم اسٹیمپ|مهر زمانی|חותמת זמן|タイムスタンプ|타임스탬프|时间戳记|时间戳|時間戳記|時間戳|tidstämpel|tidsstempel|aikaleima|časové razítko|marcaj de timp|marcaj temporal|időbélyeg|χρονική σήμανση|ประทับเวลา|muhuri wa muda'
));
/** Titles of columns that hold no answer: the email that the form collects, and numbers of responses. */
export const SKIP_TITLES = new Set(list(
  'email|email address|e-mail|response id|id|البريد الإلكتروني|عنوان البريد الإلكتروني|dirección de correo electrónico|correo electrónico|adresse e-mail|e-mail-adresse|endereço de e-mail|indirizzo email|e-mailadres|adres e-mail|e-posta adresi|e-posta|адрес электронной почты|адреса електронної пошти|электронная почта|електронна пошта|alamat email|alamat e-mel|địa chỉ email|ईमेल पता|ইমেল ঠিকানা|ای میل پتہ|نشانی ایمیل|כתובת אימייל|メールアドレス|이메일 주소|电子邮件地址|電子郵件地址|e-postadress|e-mailadresse|e-postadresse|sähköpostiosoite|e-mailová adresa|adresă de e-mail|e-mail-cím|διεύθυνση ηλεκτρονικού ταχυδρομείου|ที่อยู่อีเมล|barua pepe'
));

const words = (s: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${s})(?![\\p{L}\\p{M}])`, 'iu');
const anywhere = (s: string) => new RegExp(s, 'iu');
const whole = (s: string) => new RegExp(`^[\\s*]*(?:${s})[\\s:：*?]*$`, 'iu');

/** Titles that say a column holds personal data. A title is enough: the column then stays out of a shared file. */
export const PERSONAL_TITLES = {
  email: [anywhere('e-?mail|البريد|ايميل|إيميل|correo electr|courriel|электронн\\S* почт|електронн\\S* пошт|имейл|メール|电子邮|電子郵|邮箱|信箱|이메일|ईमेल|ইমেইল|ইমেল|ای ?میل|ایمیل|אימייל|דוא"?ל|sähköposti|ηλεκτρονικ\\S* ταχυδρομ|อีเมล|barua pepe'), words('e-?posta|e-post|e-postadress|e-postadresse|e-mel')],
  phone: [
    words('phone|mobile|cell(?:phone)?|telephone|tel|whatsapp|tel[eé]fono|móvil|celular|téléphone|telefon|telefonnummer|handynummer|mobilnummer|telefone|telemóvel|cellulare|telefoon|telefoonnummer|numer telefonu|telefonu|telefon numarası|cep telefonu|телефон|телефона|телефону|điện thoại|số điện thoại|telepon|nomor hp|फ़ोन|फोन|मोबाइल|ফোন|মোবাইল|فون|موبائل|تلفن|טלפון|נייד|puhelin|puhelinnumero|telefonszám|τηλέφωνο|κινητό|simu|telepono'),
    anywhere('هاتف|جوال|موبايل|واتساب|رقم التليفون|تليفون|電話|电话|手机|手機|携帯番号|전화|휴대폰|핸드폰|โทรศัพท์|เบอร์โทร')
  ],
  name: [
    words('(?:full|first|last|family) name|surname'),
    /^\s*(الاسم|اسمك|الاسم الكامل|اسم الطالب|اسم المشارك)/iu,
    whole('(?:your |full |first |last |family |sur)?name|nombre|tu nombre|nombre completo|nombres? y apellidos?|apellidos?|nom|prénom|votre nom|nom complet|noms? et prénoms?|prénoms? et noms?|nom de famille|vorname|nachname|vollständiger name|vor- und nachname|nome|nome completo|seu nome|sobrenome|cognome|nome e cognome|naam|voornaam|achternaam|volledige naam|imię|nazwisko|imię i nazwisko|ad soyad|adınız|adı soyadı|adınız soyadınız|isim|soyad|имя|фамилия|фио|имя и фамилия|полное имя|ваше имя|ім[\'’ʼ]я|прізвище|піб|повне ім[\'’ʼ]я|nama|nama lengkap|nama penuh|tên|họ tên|họ và tên|नाम|पूरा नाम|আপনার নাম|নাম|পুরো নাম|نام|پورا نام|نام و نام خانوادگی|نام خانوادگی|שם|שם מלא|שם פרטי|שם משפחה|姓名|名字|您的姓名|氏名|名前|お名前|이름|성함|성명|namn|förnamn|efternamn|fullständigt namn|navn|fornavn|etternavn|efternavn|fulde navn|fullt navn|nimi|etunimi|sukunimi|koko nimi|jméno|příjmení|jméno a příjmení|nume|prenume|nume complet|numele|nume și prenume|név|teljes név|vezetéknév|keresztnév|όνομα|επώνυμο|ονοματεπώνυμο|ชื่อ|ชื่อเต็ม|ชื่อ-นามสกุล|ชื่อ นามสกุล|นามสกุล|jina|jina kamili|pangalan|buong pangalan')
  ]
} as const;
