// An artist's address (eladamsalem.com/open-studio/#/artist/<slug>) from their name, in Latin letters. Hebrew: common
// Israeli first and last names from the table, anything else by letter rules with the vowels guessed; Arabic and Cyrillic
// by letter rules; accents dropped. No imports (the unit test reads it in node). In i18n/ because the publish copies it whole.
const NAMES = `
דנה:dana כהן:cohen אלעד:elad אמסלם:amsalem יעל:yael לוי:levi נועה:noa תמר:tamar מאיה:maya שירה:shira אביגיל:avigail טליה:talia אדל:adele רוני:roni
ליה:lia איילה:ayala מיכל:michal שרה:sarah רחל:rachel לאה:leah רבקה:rivka מרים:miriam חנה:hana אסתר:esther רות:ruth נעמי:naomi דבורה:dvora יהודית:yehudit
אפרת:efrat אורית:orit אורלי:orly ענת:anat ענבל:inbal ענבר:inbar הילה:hila הדר:hadar הדס:hadas שני:shani שקד:shaked עדי:adi עדן:eden ליאת:liat ליאור:lior
לירון:liron לימור:limor סיגל:sigal סיגלית:sigalit שרון:sharon שרית:sarit שירי:shiri שלומית:shlomit שולמית:shulamit נטע:neta נטלי:natalie נגה:noga נוגה:noga
ניצן:nitzan נילי:nili נירה:nira נורית:nurit אילנה:ilana אילנית:ilanit איריס:iris אסנת:osnat אתי:eti בתיה:batya בת־אל:bat-el גלי:gali גלית:galit גפן:gefen
דורית:dorit דפנה:dafna דקלה:dikla ורד:vered זוהר:zohar חגית:hagit חלי:heli טל:tal טלי:tali יסמין:yasmin יפעת:yifat יפה:yafa כרמל:carmel כרמית:carmit
מורן:moran מור:mor מירב:meirav מירי:miri מאי:may מעיין:maayan מעין:maayan עינב:einav עינת:einat ענת:anat פנינה:pnina צופיה:tzofia קרן:keren קארין:karin
רונית:ronit רעות:reut רינת:rinat רקפת:rakefet שחר:shahar שקמה:shikma תהילה:tehila תמי:tami תאיר:tair אופיר:ofir אור:or אורי:uri אוראל:orel אוריה:uriya
אביב:aviv אביה:avia אבי:avi אברהם:avraham אבנר:avner אהוד:ehud אודי:udi אוהד:ohad אופק:ofek איתי:itai איתמר:itamar אייל:eyal אילן:ilan אלון:alon
אלי:eli אליה:eliya אליהו:eliyahu אלכס:alex אמיר:amir אמנון:amnon אסף:asaf אריאל:ariel אריה:arie אריק:arik ארז:erez בועז:boaz ברק:barak בני:beni בנימין:binyamin
בר:bar גד:gad גדי:gadi גיא:guy גיל:gil גלעד:gilad גל:gal דוד:david דור:dor דורון:doron דן:dan דניאל:daniel דרור:dror הראל:harel הלל:hillel זאב:zeev
חיים:haim חן:chen טום:tom יאיר:yair יואב:yoav יואל:yoel יובל:yuval יוחאי:yohai יוסי:yossi יוסף:yosef יונתן:yonatan יניב:yaniv יעקב:yaakov ירון:yaron
פנחס:pinhas יהודה:yehuda ישי:yishai ישראל:israel יצחק:itzhak כפיר:kfir לביא:lavi ליעד:liad מאור:maor מאיר:meir מתן:matan מתניה:matanya משה:moshe מנחם:menahem מיכאל:michael
נדב:nadav נועם:noam ניב:niv ניר:nir נתן:natan נתנאל:netanel עומר:omer עוז:oz עידו:ido עידן:idan עמית:amit עמרי:omri עמוס:amos ערן:eran פז:paz צבי:zvi
צחי:tzahi קובי:kobi רון:ron רועי:roi רוי:roy רז:raz רם:ram רן:ran רפאל:rafael רותם:rotem שגיא:sagi שון:shon שחף:shahaf שי:shai שלום:shalom שלמה:shlomo
שמואל:shmuel שמעון:shimon תום:tom תומר:tomer תמיר:tamir
מזרחי:mizrahi פרץ:peretz ביטון:biton דהן:dahan אברהם:avraham פרידמן:friedman מלכה:malka אזולאי:azulay כץ:katz עמר:amar אוחיון:ohayon חדד:hadad
גבאי:gabay בן־דוד:ben-david אדלר:adler לוין:levin טל:tal קליין:klein חזן:hazan משה:moshe אשכנזי:ashkenazi שפירא:shapira שפירו:shapiro סויסה:suissa
אלבז:elbaz אלמוג:almog אדרי:edri אבוטבול:abutbul אבוחצירא:abuhatzira אוחנה:ohana אזרד:azrad אלון:alon אלוני:aloni אלקיים:elkayam אלקבץ:alkabetz
אסולין:asulin ארביב:arbiv ארז:erez אשר:asher בוזגלו:buzaglo בכר:bachar ברוך:baruch ברגר:berger ברקוביץ:berkovich בר־און:bar-on ברנע:barnea
בלום:blum בן־חיים:ben-haim בן־שושן:ben-shushan בן־שימול:ben-shimol בן־עמי:ben-ami גולדברג:goldberg גולדשטיין:goldstein גולן:golan גרוס:gross
גרינברג:greenberg גרינשטיין:greenstein גנון:ganon דוידוב:davidov דוידי:davidi דיין:dayan דנינו:danino הורוביץ:horowitz הלוי:halevi וקנין:vaknin
ויס:weiss וייס:weiss ויצמן:weizman וולף:wolf זהבי:zehavi זילברמן:silberman חביב:habib חיון:hayun חכימי:hakimi טולדנו:toledano טנא:tene
יוסף:yosef יעקובי:yaakobi יצחקי:itzhaki ישראלי:israeli כחלון:kahlon כלפון:kalfon לביא:lavi לנדאו:landau ליבוביץ:leibovich מויאל:moyal
מורד:murad מימון:maimon מלול:malul מנדל:mandel מרציאנו:marciano מרקוביץ:markovich נגר:nagar נחום:nahum נחמני:nahmani סבג:sabag סגל:segal סלומון:salomon
סלים:salim ספיר:sapir עזרא:ezra עמרם:amram ענבי:anavi פוגל:fogel פישר:fisher פלד:peled פרנקל:frenkel צדוק:tzadok צור:tzur קדוש:kadosh
קדם:kedem קורן:koren קפלן:kaplan קרמר:kramer רבינוביץ:rabinovich רוזן:rozen רוזנברג:rosenberg רוזנטל:rosenthal רז:raz שגב:segev שוורץ:schwartz
שושן:shoshan שטרן:stern שטיין:stein שלו:shalev שמש:shemesh שעבי:shabi שריקי:sriki ששון:sasson תורגמן:turgeman אזוגי:azugi אטיאס:atias איפרגן:ifergan
אלפסי:alfasi אמויאל:amoyal ארגמן:argaman בוסקילה:buskila ביבי:bibi בן־נון:ben-nun ברדה:barda גואטה:guetta דדון:dadon וענונו:vanunu זגורי:zaguri
חגג:hagag טביב:tabib כדורי:kaduri לוגסי:lugasi מדמון:madmon נסים:nissim סעדה:saada עטיה:atia פחימה:fahima צרפתי:tzarfati קזז:kazaz רביבו:revivo
אדם:adam ליבנה:livne שחם:shaham נאמן:neeman בירנבאום:birnbaum פלדמן:feldman קופרמן:kuperman שרעבי:sharabi עובדיה:ovadia אבישי:avishai אביטל:avital
`;
const HE_NAMES = new Map(NAMES.trim().split(/\s+/).map(p => p.split(':')));

const VOWEL = /^[aeiou]/;
// consonants and vowels of one word; a short vowel is guessed ('a') between two consonants that stand together
function join(parts, endsInA) {
  let out = '', guessed = false;
  parts.forEach((p, i) => {
    out += p;
    const next = parts[i + 1];
    if (!next || VOWEL.test(next) || VOWEL.test(p.slice(-1))) { guessed = false; return; }
    // a word ending in -a (מלכה, גליה) gets one guessed vowel, then the consonants may stand together
    if (endsInA && guessed) return;
    out += 'a'; guessed = true;
  });
  return out;
}

const HE_MAP = { א: 'a', ב: 'v', ג: 'g', ד: 'd', ה: 'h', ז: 'z', ח: 'ch', ט: 't', כ: 'ch', ך: 'ch', ל: 'l', מ: 'm', ם: 'm', נ: 'n', ן: 'n', ס: 's', ע: 'a', פ: 'f', ף: 'f', צ: 'tz', ץ: 'tz', ק: 'k', ר: 'r', ש: 'sh', ת: 't' };
function hebrewWord(w) {
  const known = HE_NAMES.get(w) || HE_NAMES.get(w.replace(/-/g, '־')); if (known) return known;
  const c = [...w], parts = [];
  for (let i = 0; i < c.length; i++) {
    const x = c[i], first = i === 0, last = i === c.length - 1;
    if (c[i + 1] === "'" && 'גצז'.includes(x)) { parts.push(x === 'ג' ? 'j' : x === 'צ' ? 'ch' : 'zh'); i++; continue; }
    if (x === 'ו') parts.push(c[i + 1] === 'ו' ? (i++, 'v') : first ? 'v' : 'o');
    else if (x === 'י') parts.push(c[i + 1] === 'י' ? (i++, first ? 'y' : 'ei') : first ? 'y' : 'i');
    else if (x === 'ה' && last) parts.push('a');
    else if (x === 'ב' && first) parts.push('b');
    else if (x === 'כ' && first) parts.push('k');
    else if (x === 'פ' && first) parts.push('p');
    else if (HE_MAP[x]) parts.push(HE_MAP[x]);
  }
  return join(parts, /a$/.test(parts[parts.length - 1] || ''));
}

const AR_MAP = { ا: 'a', أ: 'a', إ: 'i', آ: 'a', ء: '', ؤ: 'u', ئ: 'i', ب: 'b', پ: 'p', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'u', ي: 'i', ى: 'a', ڤ: 'v', گ: 'g', چ: 'ch' };
function arabicWord(w) {
  let pre = '';
  if (w.startsWith('ال') && w.length > 3) { pre = 'al-'; w = w.slice(2); }
  const c = [...w];
  const parts = c.map((x, i) => (x === 'و' && i === 0 ? 'w' : x === 'ي' && i === 0 ? 'y' : AR_MAP[x] || '')).filter(Boolean);
  return pre + join(parts, /a$/.test(parts[parts.length - 1] || ''));
}

const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'yo', є: 'ye', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'yi', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const LATIN = { ß: 'ss', ø: 'o', ł: 'l', æ: 'ae', œ: 'oe', đ: 'd', þ: 'th', ð: 'd', ı: 'i' };

// every letter of a name in Latin, lower case; words stay apart
export function latin(name) {
  return String(name || '').normalize('NFC').toLowerCase()
    .replace(/[а-яёєіїґ]/g, x => CYR[x] ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf-\u05c2\u05c4-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u0640\u200e\u200f]/g, '')
    .replace(/[׳’‘`]/g, "'").replace(/[״"]/g, '')
    .replace(/[א-ת][א-ת'־-]*/g, w => HE_NAMES.get(w.replace(/-/g, '־')) || w.split(/[-־]/).map(hebrewWord).join('-'))
    .replace(/[\u0621-\u064a\u067e\u06a4\u06af\u0686\u0654\u0655]+/g, arabicWord)
    .replace(/[ßøłæœđþðı]/g, x => LATIN[x]);
}

export const RESERVED = new Set(['artist', 'artists', 'admin', 'api', 'by', 's', 'studio', 'my-studio', 'open-studio', 'openstudio', 'open-studio-desk', 'open-studio-lab', 'desk', 'lab', 'new', 'edit', 'me', 'you', 'settings', 'account', 'welcome', 'login', 'signin', 'signup', 'help', 'about', 'support', 'official', 'www', 'home', 'exhibition', 'exhibitions', 'show', 'shows', 'work', 'works', 'map', 'place', 'museum', 'object', 'guest', 'inspect', 'privacy', 'terms', 'accessibility', 'data', 'null', 'undefined']);

const tidy = (s, n) => s.replace(/-+/g, '-').slice(0, n).replace(/^-+|-+$/g, '');
// the address a new page gets: 3-50 characters, never reserved; 'artist' only when nothing of the name is left
export function slugFromName(name) {
  let s = tidy(latin(name).replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '-'), 50);
  if (!s) return 'artist';
  if (s.length < 3 || RESERVED.has(s)) s = tidy(s + '-art', 50);
  return s;
}
// the n-th try when the address is taken (n from 2)
export const numbered = (base, n) => `${tidy(base, 49 - String(n).length)}-${n}`;
// an address typed by the artist: '' when it will do, else 'chars' | 'length' | 'reserved'
export function slugProblem(s) {
  if (!/^[a-z0-9-]*$/.test(s) || /^-|-$/.test(s)) return 'chars';
  if (s.length < 3 || s.length > 50) return 'length';
  return RESERVED.has(s) || /^artist-\d+$/.test(s) ? 'reserved' : '';
}
