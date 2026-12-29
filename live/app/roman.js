/* Hindi letters -> Latin letters for the question on the screen: English words heard in Hindi letters come back as English words.
 * The same rules and words as the Windows app (roman.py, english_in_hindi.py). Loaded only when such a question is heard. */

const VOWELS = {"अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e"};
const MATRAS = {"ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e"};
const CONSONANTS = {"क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "ळ": "l", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f"};
const SIGNS = {"ं": "n", "ँ": "n", "ः": "h", "ऽ": "", "।": ".", "॥": ".", "़": ""};
const DIGITS = {"०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9"};
const VIRAMA = "्", NUKTA = "\u093c";
const HINDI = /[\u0900-\u097f]/;
const WORDS = /([\p{L}\p{N}_\u0900-\u0963\u0971-\u097f\u200c\u200d]+)/u;
const NEEDS_CONTEXT = new Set(["a", "an", "and", "are", "as", "at", "do", "for", "if", "is", "it", "me", "of", "on", "or", "our", "the", "to", "we", "you"]);
const NEEDS_BOTH = new Set(["I", "in"]);

function wordToLatin(word) {
  const parts = [], inherent = [];
  const add = (text, own = false) => { parts.push(text); inherent.push(own); };
  let i = 0;
  while (i < word.length) {
    const ch = word[i], next = word[i + 1] || "";
    if (ch in CONSONANTS) {
      if (next === NUKTA && (ch + next) in CONSONANTS) { add(CONSONANTS[ch + next]); i += 2; } else { add(CONSONANTS[ch]); i += 1; }
      const after = word[i] || "";
      if (after in MATRAS) {
        const nasal = word[i + 1] || "";
        if (after === "\u0947" && (nasal === "\u0902" || nasal === "\u0901")) { add(word.slice(i + 2).replace(/^[.,!?;:]+|[.,!?;:]+$/g, "") ? "en" : "ein"); i += 2; continue; }
        add(MATRAS[after]); i += 1;
      } else if (after === VIRAMA) i += 1;
      else add("a", true);
      continue;
    }
    if (ch in VOWELS) add(VOWELS[ch]);
    else if (ch in MATRAS) add(MATRAS[ch]);
    else if (ch in SIGNS) add(SIGNS[ch]);
    else if (ch in DIGITS) add(DIGITS[ch]);
    else add(ch === VIRAMA ? "" : ch);
    i += 1;
  }
  for (let k = parts.length - 1; k >= 0; k--) { if (!/\p{L}$/u.test(parts[k])) continue; if (inherent[k]) parts[k] = ""; break; }
  const vowels = parts.map((p, k) => (p && "aeiou".includes(p[0]) ? k : -1)).filter((k) => k >= 0);
  if (vowels.length >= 3 && inherent[vowels[vowels.length - 2]]) parts[vowels[vowels.length - 2]] = "";
  return parts.join("").replace(/([aeiou])aa\b/g, "$1a").replace(/([a-z])aa\b/g, "$1a")
    .replace(/ee\b/g, "i").replace(/oo\b/g, "u").replace(/([aeiou])\1{2,}/g, "$1$1");
}

const plain = (text) => (HINDI.test(text) ? text.split(/(\s+)/).map((x) => (HINDI.test(x) ? wordToLatin(x) : x)).join("") : text);

export function toLatin(text) {
  if (!HINDI.test(text)) return text;
  const parts = String(text).normalize("NFC").split(WORDS), out = [];
  const isEnglish = (w) => ENGLISH.has(w) || /^[a-z]+$/i.test(w);
  let start = 0;
  for (let i = 1; i < parts.length; i += 2) {
    const word = ENGLISH.get(parts[i]);
    if (!word) continue;
    const before = i >= 3 && isEnglish(parts[i - 2]), after = i + 2 < parts.length && isEnglish(parts[i + 2]);
    if (NEEDS_BOTH.has(word) ? !(after && (before || (word === "I" && i === 1))) : NEEDS_CONTEXT.has(word) && !(before || after)) continue;
    if (word === "am" && (i < 3 || ENGLISH.get(parts[i - 2]) !== "I")) continue;
    out.push(plain(parts.slice(start, i).join("")), word);
    start = i + 1;
  }
  out.push(plain(parts.slice(start).join("")));
  return out.join("");
}

const ENGLISH = new Map(`
what व्हाट वॉट व्हॉट
when व्हेन
where व्हेयर वेयर व्हेर
which व्हिच
why व्हाई वाई व्हाय
how हाउ हाऊ
who व्हू
what's व्हाट्स वॉट्स व्हॉट्स
that's दैट्स
how's हाउज़ हाउज
whose हूज़ हूज
whether वेदर व्हेदर
whatever व्हाटएवर वॉटएवर
whenever व्हेनेवर वेनेवर
is इज इज़
the द
are आर
was वॉज वाज़ वॉज़ वाज
become बिकम
being बीइंग बीईंग
have हैव हेव
has हैज हैज़ हैस
had हैड
having हैविंग
do डू
does डज डज़
did डिड
done डन
doing डूइंग डूईंग
can कैन
could कुड
would वुड
should शुड
will विल
might माइट
must मस्ट
need नीड
needs नीड्स
want वांट वॉन्ट वॉंट वान्ट
wanted वांटेड वॉन्टेड
like लाइक लाईक
prefer प्रेफर प्रिफर प्रेफ़र
preferred प्रेफर्ड प्रिफर्ड
please प्लीज प्लीज़ प्लीस
tell टेल
me मी
myself माइसेल्फ माईसेल्फ मायसेल्फ
your योर युअर यूअर यौर
yours योर्स
yourself योरसेल्फ योरसेल्फ़ युअरसेल्फ
we वी
our ऑवर आवर
there देयर
these दीज़ दीज
those दोज़
this दिस
that दैट दॅट
it इट
its इट्स
therefore देयरफोर
and एंड ऐंड एण्ड एन्ड ऐन्ड
or ऑर
if इफ इफ़
because बिकॉज बिकॉज़ बिकोज
since सिंस सिन्स
while वाइल व्हाइल
also ऑल्सो आल्सो
only ओनली ओन्ली
just जस्ट
even ईवन इवन
already ऑलरेडी आलरेडी
still स्टिल
really रियली रिअली
actually एक्चुअली ऐक्चुअली अक्चुअली
basically बेसिकली
usually यूजुअली यूज़ुअली
generally जनरली जेनरली
normally नॉर्मली नार्मली
mostly मोस्टली
often ऑफन ऑफ़न ऑफ्टन
always ऑलवेज ऑलवेज़ आलवेज
never नेवर
sometimes समटाइम्स
yes येस
okay ओके ओकेय
right राइट राईट
sure श्योर शुअर
thanks थैंक्स थैन्क्स
thank थैंक थैन्क
very वेरी
many मेनी मैनी
most मोस्ट
less लेस
few फ्यू
any एनी ऐनी
another अनदर अनादर
others अदर्स
both बोथ
each ईच
every एवरी एव्री
all ऑल
anything एनीथिंग एनीथींग
something समथिंग
everything एवरीथिंग एव्रीथिंग
nothing नथिंग
anyone एनीवन
someone समवन
everyone एवरीवन
different डिफरेंट डिफरन्ट डिफ्रेंट डिफ़रेंट
difference डिफरेंस डिफरन्स डिफ़रेंस डिफ्रेंस डिफरेन्स डिफरंस डिफ़्रेंस डिफ़रन्स
differences डिफरेंसेस डिफरेंसेज़ डिफरेंसेज
between बिटवीन बिट्वीन बिटविन बिट्विन बटवीन
about अबाउट अबाऊट
to टू
of ऑफ ऑफ़ ऑव
for फॉर
from फ्रॉम फ्राम फ़्रॉम
with विथ विद
without विदाउट विथाउट
into इंटू इनटू
out आउट
over ओवर
under अंडर अन्डर
through थ्रू थ्रु
across अक्रॉस अक्रास
during ड्यूरिंग डूरिंग
before बिफोर बिफ़ोर बिफॉर
after आफ्टर आफ़्टर
until अन्टिल अंटिल
against अगेंस्ट अगेन्स्ट
around अराउंड अराउन्ड
within विदिन विथिन
instead इंस्टेड इन्स्टेड
as ऐज़ ऐज एज़
at ऐट एट
not नॉट
don't डोंट डोन्ट
can't कैन्ट कांट
here हियर
now नाउ
today टुडे टुडेय
tomorrow टुमॉरो टुमारो
yesterday येस्टरडे यस्टरडे
currently करंटली करेंटली
presently प्रेजेंटली प्रेज़ेंटली
present प्रेजेंट प्रेज़ेंट
past पास्ट
recent रीसेंट रिसेंट
latest लेटेस्ट
exactly एग्जैक्टली एक्जैक्टली
especially एस्पेशली इस्पेशली
particularly पर्टिकुलरली
specifically स्पेसिफिकली स्पेसिफ़िकली
probably प्रॉबेबली प्रॉबब्ली
definitely डेफिनेटली डेफिनिटली
maybe मेबी
however हाउएवर
overall ओवरऑल ओवरआल
apart अपार्ट
above अबव
below बिलो बिलोव
inside इनसाइड इंसाइड
outside आउटसाइड
along अलॉन्ग अलांग
together टुगेदर
separate सेपरेट
several सेवरल
enough इनफ इनफ़
little लिटल लिटिल
recently रीसेंटली रिसेंटली
earlier अर्लियर
again अगेन
next नेक्स्ट नेक्सट
last लास्ट
first फर्स्ट फ़र्स्ट फस्ट
second सेकंड सेकेण्ड सेकेंड सेकेन्ड
third थर्ड
three थ्री
four फोर
five फाइव फ़ाइव
six सिक्स
nine नाइन
ten टेन
start स्टार्ट
started स्टार्टेड स्टार्टिड
starting स्टार्टिंग
finish फिनिश फ़िनिश
continue कंटिन्यू कन्टिन्यू कंटीन्यू
stop स्टॉप स्टाप
try ट्राइ ट्राई
trying ट्राइंग ट्राईंग
help हेल्प
helped हेल्प्ड
learn लर्न
learned लर्न्ड लर्न्ट
learning लर्निंग
understand अंडरस्टैंड अंडरस्टैण्ड अंडरस्टेंड
understanding अंडरस्टैंडिंग अंडरस्टेंडिंग
think थिंक थिन्क
thinking थिंकिंग
feel फील फ़ील
believe बिलीव बिलिव
looking लुकिंग
find फाइंड फाइन्ड फ़ाइंड
found फाउंड फाउन्ड
get गेट
getting गेटिंग
got गॉट
give गिव गीव
given गिवन गिवेन
taking टेकिंग
make मेक
makes मेक्स
making मेकिंग
bring ब्रिंग
going गोइंग
went वेंट
let's लेट्स
saying सेइंग
talk टॉक
talking टॉकिंग
ask आस्क
provide प्रोवाइड प्रोवाईड
provided प्रोवाइडेड
include इंक्लूड इन्क्लूड
includes इंक्लूड्स इन्क्लूड्स
including इंक्लूडिंग इन्क्लूडिंग
consider कंसिडर कंसीडर
considered कंसिडर्ड
identify आइडेंटिफाई आइडेंटिफाइ
imagine इमैजिन इमेजिन
suppose सपोज सपोज़
happen हैपन हैप्पन
happens हैपन्स हैपंस
happened हैपन्ड हैपंड
depend डिपेंड डिपेन्ड
depends डिपेंड्स डिपेन्ड्स
allow अलाउ अलाऊ
avoid अवॉइड अवॉयड
expect एक्सपेक्ट
achieving अचीविंग
explainable एक्सप्लेनेबल
asked आस्क्ड
asking आस्किंग
show शो
share शेयर शेअर
describe डिस्क्राइब डिस्क्राईब डेस्क्राइब
explain एक्सप्लेन एक्स्प्लेन एक्सप्लैन एक्सप्लैइन
explanation एक्सप्लेनेशन एक्सप्लनेशन
define डिफाइन डिफाईन डिफ़ाइन डेफाइन
definition डेफिनिशन डेफ़िनिशन डेफीनेशन
compare कंपेयर कम्पेयर कम्पेअर
comparison कंपैरिजन कंपैरिज़न कम्पैरिजन
differentiate डिफरेंशिएट डिफरेंशियेट डिफ्रेंशिएट
discuss डिस्कस
discussion डिस्कशन
mention मेंशन मेन्शन
elaborate एलैबोरेट इलैबोरेट एलबोरेट
introduce इंट्रोड्यूस इंट्रोड्युस
introduction इंट्रोडक्शन इन्ट्रोडक्शन
walk वॉक
brief ब्रीफ ब्रीफ़
briefly ब्रीफली ब्रीफ़ली
example एग्जांपल एग्जाम्पल एग्ज़ाम्पल एग्जामपल एक्जाम्पल एग्ज़ांपल
examples एग्जांपल्स एग्जाम्पल्स एग्जामपल्स
question क्वेश्चन क्वेस्चन क्वेश्चिन क्वेशचन
questions क्वेश्चन्स क्वेश्चंस
answer आंसर आन्सर
answers आंसर्स आन्सर्स
point पॉइंट पॉइण्ट प्वाइंट
points पॉइंट्स प्वाइंट्स
reason रीजन रीज़न
reasons रीजन्स रीज़न्स रीजंस
means मीन्स मींस
meaning मीनिंग
important इंपोर्टेंट इम्पोर्टेन्ट इम्पोर्टेंट इंपॉर्टेंट
importance इंपोर्टेंस इम्पोर्टेंस
main मेन
basic बेसिक
basics बेसिक्स
simple सिंपल सिम्पल
easy ईजी ईज़ी
difficult डिफिकल्ट डिफ़िकल्ट
good गुड
better बेटर
best बेस्ट
great ग्रेट
big बिग
biggest बिगेस्ट बिग्गेस्ट
small स्मॉल स्माल
large लार्ज
high हाई हाइ
long लॉन्ग लाँग
short शॉर्ट शार्ट
new न्यू
old ओल्ड
specific स्पेसिफिक स्पेसिफ़िक स्पेसिफीक
common कॉमन
similar सिमिलर
possible पॉसिबल पासिबल
correct करेक्ट
wrong रॉन्ग रॉंग
available अवेलेबल
required रिक्वायर्ड
interview इंटरव्यू इन्टरव्यू इंटरवियू
interviews इंटरव्यूज इंटरव्यूज़
interviewer इंटरव्यूअर इंटरव्यूवर
candidate कैंडिडेट कैन्डिडेट कैंडीडेट
candidates कैंडिडेट्स कैन्डिडेट्स
job जॉब
jobs जॉब्स
position पोजीशन पोजिशन पोज़िशन पोज़ीशन
role रोल
roles रोल्स
responsibility रिस्पॉन्सिबिलिटी रिस्पांसिबिलिटी रिस्पॉन्सिबिलिटि
responsibilities रिस्पॉन्सिबिलिटीज रिस्पांसिबिलिटीज रिस्पॉन्सिबिलिटीज़
profile प्रोफाइल प्रोफ़ाइल प्रोफाईल
resume रेज़ुमे रिजुमे रेजूमे रिज्यूमे रेज्यूमे रेज़्यूमे रिज़्यूमे रेजुमे रिजूमे
CV सीवी
HR एचआर
JD जेडी
application एप्लीकेशन एप्लिकेशन ऐप्लिकेशन अप्लिकेशन एप्पलीकेशन
apply अप्लाई अप्लाइ एप्लाई
applied अप्लाइड अप्लाईड
hire हायर हाइयर
hiring हायरिंग हाइरिंग
recruitment रिक्रूटमेंट रिक्रूटमेन्ट रिक्रुटमेंट
recruiter रिक्रूटर रिक्रुटर
selection सेलेक्शन सिलेक्शन
selected सेलेक्टेड सिलेक्टेड
round राउंड राउन्ड
rounds राउंड्स
screening स्क्रीनिंग
technical टेक्निकल टेकनिकल
managerial मैनेजेरियल मैनेजिरियल
behavioral बिहेवियरल
assessment असेसमेंट असेस्मेंट
aptitude एप्टीट्यूड ऐप्टिट्यूड एप्टिट्यूड
qualification क्वालिफिकेशन क्वॉलिफिकेशन क्वालिफ़िकेशन
qualifications क्वालिफिकेशंस क्वालिफिकेशन्स
education एजुकेशन
educational एजुकेशनल
background बैकग्राउंड बैकग्राउन्ड
degree डिग्री
diploma डिप्लोमा
graduate ग्रेजुएट ग्रैजुएट
graduation ग्रेजुएशन ग्रैजुएशन
college कॉलेज कालेज
university यूनिवर्सिटी युनिवर्सिटी
school स्कूल
course कोर्स
courses कोर्सेज कोर्सेज़
certificate सर्टिफिकेट सर्टिफ़िकेट
certification सर्टिफिकेशन सर्टिफ़िकेशन
certified सर्टिफाइड सर्टिफ़ाइड
engineering इंजीनियरिंग इंजिनियरिंग इन्जीनियरिंग
science साइंस सायंस साइन्स
commerce कॉमर्स कामर्स
MBA एमबीए
B.Tech बीटेक
BCA बीसीए
MCA एमसीए
B.Com बीकॉम बीकाम
percentage परसेंटेज पर्सेंटेज
intern इंटर्न इन्टर्न
internship इंटर्नशिप इन्टर्नशिप
fresher फ्रेशर फ़्रेशर
freshers फ्रेशर्स
experience एक्सपीरियंस एक्सपीरिएंस एक्सपीरियन्स एक्सपेरियंस एक्सपिरियंस एक्सपीरिएन्स एक्सपीरियेंस एक्सपेरिएंस
experienced एक्सपीरियंस्ड एक्सपीरिएंस्ड
previous प्रीवियस प्रिवियस प्रीविअस
current करंट करेंट करेन्ट
total टोटल
relevant रेलेवेंट रेलिवेंट रेलेवंट रिलेवेंट
professional प्रोफेशनल प्रोफ़ेशनल प्रफेशनल
profession प्रोफेशन प्रोफ़ेशन
designated डेजिग्नेटेड डेज़िग्नेटेड
designation डेजिग्नेशन डेज़िग्नेशन डेसिग्नेशन
onboarding ऑनबोर्डिंग
probation प्रोबेशन
payroll पेरोल पेरॉल
allowance अलाउंस अलाउन्स
attendance अटेंडेंस
retention रिटेंशन रिटेन्शन
attrition एट्रिशन अट्रिशन
vacancy वैकेंसी वेकेंसी
opening ओपनिंग
reference रेफरेंस रेफरेन्स रेफ़रेंस रेफरन्स
referred रेफर्ड रेफ़र्ड
referral रेफरल रेफ़रल
personal पर्सनल परसनल
career करियर कैरियर करिअर
goals गोल्स
future फ्यूचर फ़्यूचर
plan प्लान प्लैन
plans प्लान्स प्लैन्स
planning प्लानिंग प्लैनिंग
ambition एंबिशन एम्बिशन
interest इंटरेस्ट इन्टरेस्ट इंट्रेस्ट
interested इंटरेस्टेड इंट्रेस्टेड
passion पैशन
hobby हॉबी हाबी
hobbies हॉबीज हॉबीज़
family फैमिली फ़ैमिली फैमली
location लोकेशन
based बेस्ड
willing विलिंग
relocate रिलोकेट रीलोकेट
relocation रिलोकेशन रीलोकेशन
travel ट्रैवल ट्रेवल
comfortable कंफर्टेबल कम्फर्टेबल कंफर्टबल कंफ़र्टेबल
flexible फ्लेक्सिबल फ्लेक्सीबल
flexibility फ्लेक्सिबिलिटी
ready रेडी
immediate इमीडिएट इमिडिएट
immediately इमीडिएटली इमिडिएटली
join जोइन जॉइन ज्वाइन ज्वॉइन
joined जॉइन्ड ज्वाइंड जॉइंड
joining जॉइनिंग जोइनिंग ज्वाइनिंग ज्वॉइनिंग
notice नोटिस नोटीस
period पीरियड पिरियड
serving सर्विंग
offer ऑफर ऑफ़र
letter लेटर लैटर
salary सैलरी सेलरी सैलेरी
salaries सैलरीज सैलरीज़
expected एक्सपेक्टेड एक्सपेक्टिड
expectation एक्सपेक्टेशन
expectations एक्सपेक्टेशंस एक्सपेक्टेशन्स
compensation कंपनसेशन कम्पनसेशन कॉम्पेंसेशन कंपेंसेशन
package पैकेज पैकिज
CTC सीटीसी
LPA एलपीए
fixed फिक्स्ड फ़िक्स्ड
variable वेरिएबल वैरिएबल वेरियेबल वेरियबल
increment इंक्रीमेंट इन्क्रीमेंट
hike हाइक हाईक
bonus बोनस
incentive इंसेंटिव इन्सेन्टिव
benefits बेनिफिट्स बेनेफिट्स
negotiable नेगोशिएबल निगोशिएबल
negotiation नेगोशिएशन निगोशिएशन
promotion प्रमोशन प्रोमोशन
appraisal अप्रेजल अप्रेज़ल अपरेजल
growth ग्रोथ
opportunity अपॉर्चुनिटी अपॉर्च्युनिटी ऑपर्चुनिटी
opportunities अपॉर्चुनिटीज अपॉर्चुनिटीज़ ऑपर्चुनिटीज
switch स्विच
change चेंज चेन्ज
changing चेंजिंग
leaving लीविंग
leave लीव
resign रिजाइन रिज़ाइन
resignation रेजिग्नेशन रिजाइनेशन रेज़िग्नेशन
gap गैप
break ब्रेक
bond बॉन्ड बांड
contract कॉन्ट्रैक्ट कांट्रैक्ट कॉन्ट्रेक्ट
permanent परमानेंट पर्मानेंट
temporary टेम्परेरी टेंपररी
full फुल फ़ुल
part पार्ट
time टाइम टाईम
times टाइम्स
day डे
days डेज डेज़
week वीक
weeks वीक्स
month मन्थ मंथ
months मंथ्स मन्थ्स
year ईयर इयर
years इयर्स ईयर्स ईयर्ज़
hours आवर्स ऑवर्स
minute मिनट मिनिट
minutes मिनट्स मिनिट्स
shift शिफ्ट शिफ़्ट
night नाइट नाईट
weekend वीकेंड वीकेन्ड
remote रिमोट
hybrid हाइब्रिड हाईब्रिड
office ऑफिस ऑफ़िस आफिस
onsite ऑनसाइट आनसाइट
online ऑनलाइन आनलाइन ऑनलाईन
offline ऑफलाइन ऑफ़लाइन ऑफलाईन
work वर्क
works वर्क्स
worked वर्क्ड
working वर्किंग
workplace वर्कप्लेस
environment एनवायरनमेंट एनवायरमेंट इनवायरमेंट एन्वायरमेंट एनवायरनमेन्ट
company कंपनी कम्पनी
companies कंपनियां कम्पनियां कंपनीज कंपनीज़
organization ऑर्गेनाइजेशन ऑर्गनाइजेशन ऑर्गनाइज़ेशन ऑर्गेनाइज़ेशन
startup स्टार्टअप
culture कल्चर
department डिपार्टमेंट डिपार्टमेन्ट
employee एम्प्लॉई एम्प्लोयी एम्प्लॉयी एंप्लॉई
employees एम्प्लॉइज एम्प्लॉईज एम्प्लॉइज़ एंप्लॉइज
employer एम्प्लॉयर एंप्लॉयर
team टीम
teams टीम्स
teamwork टीमवर्क
member मेंबर मेम्बर
members मेंबर्स मेम्बर्स
person पर्सन परसन
individual इंडिविजुअल इंडिविज्युअल
group ग्रुप ग्रूप
colleague कलीग कॉलीग
colleagues कलीग्स कॉलीग्स
senior सीनियर सिनियर
junior जूनियर जुनियर
lead लीड
leader लीडर
leadership लीडरशिप
leading लीडिंग
manager मैनेजर मेनेजर मैनेज़र
managers मैनेजर्स मेनेजर्स
management मैनेजमेंट मैनेजमेन्ट मेनेजमेंट
manage मैनेज मेनेज
managed मैनेज्ड मेनेज्ड
managing मैनेजिंग मेनेजिंग
director डायरेक्टर डाइरेक्टर
supervisor सुपरवाइजर सुपरवाइज़र सुपरवाईजर
executive एग्जीक्यूटिव एक्जीक्यूटिव एग्जीक्युटिव
associate एसोसिएट असोसिएट
consultant कंसल्टेंट कन्सल्टेन्ट
mentor मेंटर मेन्टर
owner ओनर
ownership ओनरशिप
stakeholder स्टेकहोल्डर
stakeholders स्टेकहोल्डर्स
client क्लाइंट क्लायंट क्लाइण्ट
clients क्लाइंट्स क्लायंट्स
project प्रोजेक्ट प्रॉजेक्ट
projects प्रोजेक्ट्स प्रॉजेक्ट्स प्रोजेक्टस
task टास्क
tasks टास्क्स टास्कस
assignment असाइनमेंट असाइनमेन्ट
deadline डेडलाइन डेडलाईन
deadlines डेडलाइन्स डेडलाइंस
timeline टाइमलाइन टाइमलाईन
schedule शेड्यूल शेडूल स्केड्यूल
priority प्रायोरिटी प्रायॉरिटी प्रायोरिटि
priorities प्रायोरिटीज प्रायोरिटीज़
prioritize प्रायोरिटाइज प्रायोरिटाइज़
pressure प्रेशर
stress स्ट्रेस
situation सिचुएशन सिचुवेशन
challenge चैलेंज चेलेंज चैलेंज़
challenges चैलेंजेस चैलेंजेज चैलेंजेज़ चेलेंजेस
challenging चैलेंजिंग चेलेंजिंग
face फेस फ़ेस
faced फेस्ड फ़ेस्ड
facing फेसिंग फ़ेसिंग
handle हैंडल हैण्डल हैंडिल हैन्डल
handled हैंडल्ड हैन्डल्ड
handling हैंडलिंग हैण्डलिंग हैन्डलिंग
deal डील
conflict कॉन्फ्लिक्ट कन्फ्लिक्ट
conflicts कॉन्फ्लिक्ट्स कन्फ्लिक्ट्स
resolve रिजॉल्व रिजोल्व रिज़ॉल्व रिसॉल्व
resolved रिजॉल्व्ड रिसॉल्व्ड
resolution रिजॉल्यूशन रेजोल्यूशन रेज़ोल्यूशन
problem प्रॉब्लम प्राब्लम प्रोब्लम प्रॉबलम
problems प्रॉब्लम्स प्रोब्लम्स
solve सॉल्व साल्व सोल्व
solved सॉल्व्ड सोल्व्ड
solving सॉल्विंग सोल्विंग
solution सॉल्यूशन सोल्यूशन सलूशन
solutions सॉल्यूशंस सॉल्यूशन्स सोल्यूशंस
approach अप्रोच एप्रोच
decision डिसीजन डिसीज़न डिसीशन
decisions डिसीजन्स डिसीज़न्स डिसीजंस
choose चूज़
choice चॉइस
option ऑप्शन आप्शन
options ऑप्शंस ऑप्शन्स
risk रिस्क
risks रिस्क्स
mistake मिस्टेक
failure फेलियर फेल्योर फेल्यर फ़ेल्योर
success सक्सेस
successful सक्सेसफुल सक्सेसफ़ुल
achievement अचीवमेंट अचीवमेन्ट
achievements अचीवमेंट्स
achieve अचीव
achieved अचीव्ड
result रिजल्ट रिज़ल्ट
results रिजल्ट्स रिज़ल्ट्स
impact इंपैक्ट इम्पैक्ट
improve इंप्रूव इम्प्रूव
improvement इंप्रूवमेंट इम्प्रूवमेंट
performance परफॉर्मेंस परफॉरमेंस परफार्मेंस परफ़ॉर्मेंस परफॉर्मेन्स
perform परफॉर्म परफार्म
feedback फीडबैक फ़ीडबैक
review रिव्यू रीव्यू
strength स्ट्रेंथ स्ट्रेन्थ
strengths स्ट्रेंथ्स स्ट्रेन्थ्स
positive पॉजिटिव पॉज़िटिव
negative नेगेटिव नेगटिव
attitude एटीट्यूड ऐटिट्यूड
personality पर्सनैलिटी पर्सनालिटी
potential पोटेंशियल पोटेन्शियल
ability एबिलिटी अबिलिटी
capability कैपेबिलिटी केपेबिलिटी
adapt अडैप्ट एडाप्ट
adaptability अडैप्टेबिलिटी एडाप्टेबिलिटी
multitasking मल्टीटास्किंग मल्टिटास्किंग
punctual पंक्चुअल
dedication डेडिकेशन
hardworking हार्डवर्किंग
smart स्मार्ट
hard हार्ड
soft सॉफ्ट सॉफ़्ट
quick क्विक
learner लर्नर
weakness वीकनेस वीक्नेस
weaknesses वीकनेसेस वीकनेसेज वीकनेसेज़
strong स्ट्रॉन्ग स्ट्रांग स्ट्रोंग
skills स्किल्स
skill स्किल
communication कम्युनिकेशन कम्यूनिकेशन
communicate कम्युनिकेट कम्यूनिकेट
collaboration कोलैबोरेशन कोलैबरेशन
motivation मोटिवेशन
motivate मोटिवेट
motivated मोटिवेटेड
confidence कॉन्फिडेंस कांफिडेंस कॉन्फिडेन्स
confident कॉन्फिडेंट कांफिडेंट
independent इंडिपेंडेंट इंडिपेन्डेन्ट
responsible रिस्पॉन्सिबल रिस्पांसिबल
contribution कंट्रीब्यूशन कॉन्ट्रिब्यूशन कंट्रिब्यूशन
contribute कंट्रीब्यूट कंट्रिब्यूट
support सपोर्ट
training ट्रेनिंग
trained ट्रेंड ट्रेन्ड
meeting मीटिंग मिटिंग
meetings मीटिंग्स
daily डेली
weekly वीकली
monthly मंथली
report रिपोर्ट
reports रिपोर्ट्स
reporting रिपोर्टिंग
status स्टेटस स्टैटस
progress प्रोग्रेस
update अपडेट अप्डेट
updates अपडेट्स
presentation प्रेजेंटेशन प्रेजेन्टेशन प्रेज़ेंटेशन
document डॉक्यूमेंट डॉक्युमेंट डाक्यूमेंट
documents डॉक्यूमेंट्स डॉक्युमेंट्स
documentation डॉक्यूमेंटेशन डॉक्युमेंटेशन
requirement रिक्वायरमेंट रिक्वायरमेन्ट रिक्वायर्मेंट
requirements रिक्वायरमेंट्स रिक्वायर्मेंट्स रिक्वायरमेन्ट्स
details डिटेल्स डीटेल्स
detail डिटेल डीटेल
process प्रोसेस प्रॉसेस
processes प्रोसेसेस प्रोसेसेज़ प्रोसेसेज
step स्टेप
steps स्टेप्स
complete कंप्लीट कम्प्लीट
completed कंप्लीटेड कम्प्लीटेड
delivery डिलीवरी डिलिवरी
deliver डिलीवर डिलिवर
quality क्वालिटी क्वॉलिटी क्वालिटि
ensure एन्श्योर इंश्योर एंश्योर
maintain मेंटेन मेन्टेन
follow फॉलो फालो फ़ॉलो
focus फोकस फ़ोकस
strategy स्ट्रेटेजी स्ट्रैटेजी स्ट्रेटजी
strategies स्ट्रेटेजीज स्ट्रैटेजीज़
method मेथड मैथड
methods मेथड्स मैथड्स
type टाइप टाईप
types टाइप्स टाईप्स
kind काइंड काइन्ड
level लेवल लेवेल
size साइज साइज़
range रेंज
area एरिया
field फील्ड फ़ील्ड
domain डोमेन
industry इंडस्ट्री इन्डस्ट्री
expertise एक्सपर्टीज एक्सपर्टीज़
knowledge नॉलेज नालेज नॉलेज़
practical प्रैक्टिकल प्रेक्टिकल
hands हैंड्स हैण्ड्स
real रियल रिअल
life लाइफ लाइफ़
scenario सिनेरियो सीनारियो सिनारियो सीनैरियो
scenarios सिनेरियोज सिनेरियोज़ सीनारियोज
case केस
cases केसेस केसेज़ केसेज
use यूज यूज़ यूस
used यूज्ड यूज़्ड
using यूजिंग यूज़िंग
uses यूजेस यूज़ेस यूजेज
useful यूजफुल यूज़फुल
purpose पर्पस परपस
advantage एडवांटेज एडवांटिज
advantages एडवांटेजेस एडवांटेजेज एडवांटेजेज़
disadvantage डिसएडवांटेज डिसएडवांटिज
disadvantages डिसएडवांटेजेस डिसएडवांटेजेज
feature फीचर फ़ीचर
features फीचर्स फ़ीचर्स
functionality फंक्शनैलिटी फंक्शनालिटी फंक्शनलिटी
particular पर्टिकुलर पर्टीकुलर
special स्पेशल
multiple मल्टीपल मल्टिपल
single सिंगल
business बिजनेस बिज़नेस बिजनस बिज़नस
customer कस्टमर
customers कस्टमर्स कस्टमरस
service सर्विस
services सर्विसेज सर्विसेज़ सर्विसेस
sales सेल्स
sale सेल
selling सेलिंग
product प्रोडक्ट प्रॉडक्ट प्राडक्ट
products प्रोडक्ट्स प्रॉडक्ट्स
target टारगेट टार्गेट
targets टारगेट्स टार्गेट्स
market मार्केट मार्किट
marketing मार्केटिंग मार्किटिंग
digital डिजिटल डिजीटल
campaign कैंपेन कैम्पेन
brand ब्रांड ब्रैन्ड ब्रैंड
retail रिटेल रीटेल
leads लीड्स
generate जनरेट जेनरेट
generation जनरेशन जेनेरेशन
conversion कन्वर्जन कन्वर्शन कंवर्जन
relationship रिलेशनशिप
build बिल्ड
building बिल्डिंग
trust ट्रस्ट
convince कन्विंस कन्विन्स
satisfaction सैटिस्फैक्शन सेटिस्फेक्शन
complaint कंप्लेंट कम्प्लेंट कंप्लेन कम्प्लेन
complaints कंप्लेंट्स कम्प्लेंट्स
angry एंग्री एन्ग्री
unhappy अनहैप्पी
escalation एस्केलेशन एस्कलेशन
escalate एस्केलेट
call कॉल
calls कॉल्स
calling कॉलिंग
phone फोन फ़ोन
email ईमेल इमेल
message मैसेज मेसेज मैसेज़
chat चैट
voice वॉइस वॉयस
non नॉन
BPO बीपीओ
KPO केपीओ
inbound इनबाउंड इनबाउन्ड
outbound आउटबाउंड आउटबाउन्ड
international इंटरनेशनल इन्टरनेशनल
domestic डोमेस्टिक
center सेंटर सेन्टर
agent एजेंट एजेन्ट
English इंग्लिश इंगलिश
language लैंग्वेज लैंग्विज लैंगुएज लेंग्वेज
languages लैंग्वेजेस लैंग्वेजेज लैंग्वेजेज़
fluent फ्लुएंट फ्लूएंट
listen लिसन
listening लिसनिंग लिस्निंग
speaking स्पीकिंग
conversation कन्वर्सेशन कन्वर्जेशन
response रिस्पॉन्स रिस्पांस रेस्पॉन्स
reply रिप्लाई रिप्लाइ
request रिक्वेस्ट रिक्वैस्ट
requests रिक्वेस्ट्स
order ऑर्डर आर्डर
orders ऑर्डर्स
purchase परचेज पर्चेज पर्चेज़
vendor वेंडर वेन्डर
supplier सप्लायर सप्लाइयर
supply सप्लाई सप्लाइ
chain चेन
logistics लॉजिस्टिक्स लोजिस्टिक्स
inventory इन्वेंटरी इन्वेन्टरी इन्वेंट्री
warehouse वेयरहाउस वेअरहाउस
stock स्टॉक स्टाक
store स्टोर
operations ऑपरेशंस ऑपरेशन्स
operation ऑपरेशन आपरेशन
manufacturing मैन्युफैक्चरिंग मैनुफैक्चरिंग
plant प्लांट प्लान्ट
maintenance मेंटेनेंस मेंटेनन्स मेन्टेनेंस
mechanical मैकेनिकल मेकेनिकल
electrical इलेक्ट्रिकल इलेक्ट्रीकल
civil सिविल
design डिजाइन डिज़ाइन डिज़ाईन
safety सेफ्टी सेफ़्टी
standard स्टैंडर्ड स्टैण्डर्ड
standards स्टैंडर्ड्स
policy पॉलिसी पालिसी
policies पॉलिसीज पॉलिसीज़
procedure प्रोसीजर प्रोसीज़र प्रोसीड्योर
control कंट्रोल कन्ट्रोल
check चेक
checking चेकिंग
verification वेरिफिकेशन वेरीफिकेशन वेरिफ़िकेशन
bank बैंक बैन्क
banks बैंक्स
banking बैंकिंग बैन्किंग
branch ब्रांच ब्रान्च
account अकाउंट अकाउन्ट एकाउंट
accounts अकाउंट्स एकाउंट्स अकाउन्ट्स
accounting अकाउंटिंग एकाउंटिंग
accountant अकाउंटेंट अकाउन्टेन्ट एकाउंटेंट
audit ऑडिट आडिट
auditor ऑडिटर
finance फाइनेंस फाइनान्स फाइनेन्स फ़ाइनेंस
financial फाइनेंशियल फाइनेंशिअल फ़ाइनेंशियल
payment पेमेंट पेमेन्ट
payments पेमेंट्स
transaction ट्रांजैक्शन ट्रांजेक्शन ट्रांज़ैक्शन ट्रांसेक्शन ट्रांज़ेक्शन
transactions ट्रांजैक्शंस ट्रांजैक्शन्स ट्रांजेक्शन्स ट्रांजेक्शंस
deposit डिपॉजिट डिपॉज़िट डिपोजिट
savings सेविंग्स
credit क्रेडिट क्रेडीट
debit डेबिट
card कार्ड
balance बैलेंस बॅलेंस बैलेन्स
sheet शीट
statement स्टेटमेंट स्टेटमेन्ट
ledger लेजर लेज़र
journal जर्नल
entry एंट्री एन्ट्री
entries एंट्रीज एंट्रीज़
reconciliation रिकंसिलिएशन रिकॉन्सिलिएशन
asset एसेट
assets एसेट्स असेट्स
liability लायबिलिटी लाइबिलिटी
liabilities लायबिलिटीज लाइबिलिटीज लाइबिलिटीज़
capital कैपिटल केपिटल
income इनकम इन्कम
expense एक्सपेंस एक्सपेन्स
expenses एक्सपेंसेस एक्सपेंसेज
revenue रेवेन्यू रेवेन्यु
profit प्रॉफिट प्रोफिट प्रॉफ़िट
loss लॉस
cost कॉस्ट कोस्ट
price प्राइस प्राईस
pricing प्राइसिंग
budget बजट
discount डिस्काउंट डिस्काउन्ट
billing बिलिंग
invoice इनवॉइस इनवॉयस इन्वॉइस
amount अमाउंट अमाउन्ट
rate रेट
tax टैक्स टेक्स
taxation टैक्सेशन
return रिटर्न रीटर्न
returns रिटर्न्स
insurance इंश्योरेंस इन्श्योरेंस इंश्योरन्स
investment इन्वेस्टमेंट इनवेस्टमेंट
fund फंड फ़ंड
mutual म्यूचुअल म्युचुअल
compliance कंप्लायंस कम्प्लायंस कंप्लायन्स
regulatory रेगुलेटरी रेग्युलेटरी
fraud फ्रॉड फ्राड
KYC केवाईसी
GST जीएसटी
TDS टीडीएस
EMI ईएमआई
UPI यूपीआई
ATM एटीएम
PIN पिन
RBI आरबीआई
PAN पैन
CA सीए
P&L पीएंडएल पीएनएल
nurse नर्स
nursing नर्सिंग
patient पेशेंट पेशेन्ट पेशन्ट पेशंट
patients पेशेंट्स पेशेन्ट्स पेशंट्स
hospital हॉस्पिटल हास्पिटल हॉस्पीटल
doctor डॉक्टर डाक्टर
staff स्टाफ स्टाफ़
ward वार्ड
care केयर केअर
health हेल्थ
healthcare हेल्थकेयर
medical मेडिकल मेडीकल
medicine मेडिसिन मेडिसीन
medication मेडिकेशन
emergency इमरजेंसी इमर्जेंसी इमरजेन्सी
critical क्रिटिकल
clinical क्लिनिकल क्लीनिकल
treatment ट्रीटमेंट ट्रीटमेन्ट
diagnosis डायग्नोसिस डाइग्नोसिस
symptoms सिम्पटम्स सिंप्टम्स सिम्प्टम्स
disease डिजीज डिज़ीज़ डिजीज़
infection इन्फेक्शन इंफेक्शन इंफ़ेक्शन
injection इंजेक्शन इन्जेक्शन
dose डोज़ डोज
dosage डोसेज डोजेज
blood ब्लड
sugar शुगर
temperature टेम्परेचर टेंपरेचर
oxygen ऑक्सीजन आक्सीजन
monitor मॉनिटर मॉनीटर मानिटर
monitoring मॉनिटरिंग मॉनीटरिंग
record रिकॉर्ड रिकार्ड
records रिकॉर्ड्स रिकार्ड्स
history हिस्ट्री हिस्टरी
lab लैब
equipment इक्विपमेंट इक्विपमेन्ट
surgery सर्जरी
ICU आईसीयू
OPD ओपीडी
BP बीपी
CPR सीपीआर
software सॉफ्टवेयर साफ्टवेयर सॉफ्टवेर सॉफ़्टवेयर सॉफ्टवेअर
hardware हार्डवेयर हार्डवेर
computer कंप्यूटर कम्प्यूटर कंप्युटर कम्प्युटर
system सिस्टम सिस्टेम
systems सिस्टम्स
engineer इंजीनियर इंजिनियर इन्जीनियर
developer डेवलपर डेवेलपर डिवेलपर
developers डेवलपर्स डेवेलपर्स
development डेवलपमेंट डेवेलपमेंट डिवेलपमेंट डेवलपमेन्ट
develop डेवलप डेवेलप डिवेलप
developed डेवलप्ड डेवेलप्ड
architecture आर्किटेक्चर आर्कीटेक्चर
architect आर्किटेक्ट
technology टेक्नोलॉजी टेक्नोलोजी टेक्नॉलजी टेक्नालॉजी
technologies टेक्नोलॉजीज टेक्नोलॉजीज़ टेक्नोलोजीज
stack स्टैक स्टेक
frontend फ्रंटएंड फ्रंटएन्ड फ्रण्टएंड फ्रंटेंड
backend बैकएंड बैकएन्ड बैकेंड
fullstack फुलस्टैक फुलस्टेक
front फ्रंट फ्रन्ट
back बैक
web वेब
website वेबसाइट वेबसाईट
app ऐप एप ऐप्प
apps ऐप्स एप्स
applications एप्लीकेशंस एप्लिकेशन्स एप्लीकेशन्स एप्लिकेशंस
mobile मोबाइल मोबाईल
platform प्लेटफॉर्म प्लेटफार्म प्लेटफ़ॉर्म
framework फ्रेमवर्क फ़्रेमवर्क
frameworks फ्रेमवर्क्स फ़्रेमवर्क्स
library लाइब्रेरी लाईब्रेरी
libraries लाइब्रेरीज लाइब्रेरीज़
tool टूल
tools टूल्स टुल्स
program प्रोग्राम प्रोग्रैम
programming प्रोग्रामिंग प्रोग्रैमिंग
code कोड
coding कोडिंग
writing राइटिंग राईटिंग
written रिटन रिटेन
read रीड
reading रीडिंग
file फाइल फ़ाइल फाईल
files फाइल्स फ़ाइल्स
folder फोल्डर फ़ोल्डर
directory डायरेक्टरी डिरेक्टरी
path पाथ
command कमांड कमान्ड
line लाइन लाईन
syntax सिंटैक्स सिन्टैक्स सिंटेक्स
logic लॉजिक लोजिक लाजिक
logical लॉजिकल लोजिकल
implement इंप्लीमेंट इम्प्लीमेंट इम्प्लिमेंट इंप्लिमेंट
implementation इंप्लीमेंटेशन इम्प्लीमेंटेशन इम्प्लिमेंटेशन इंप्लिमेंटेशन
implemented इंप्लीमेंटेड इम्प्लीमेंटेड इंप्लिमेंटेड
create क्रिएट क्रियेट
created क्रिएटेड क्रियेटेड
creating क्रिएटिंग क्रियेटिंग
add ऐड एड
remove रिमूव रीमूव
delete डिलीट डिलिट
insert इंसर्ट इन्सर्ट
replace रिप्लेस रीप्लेस
copy कॉपी कापी
print प्रिंट प्रिन्ट
input इनपुट इन्पुट
output आउटपुट
value वैल्यू वैल्यु वेल्यू
values वैल्यूज वैल्यूज़ वैल्यूस
variables वेरिएबल्स वैरिएबल्स वेरियेबल्स
constant कॉन्स्टेंट कांस्टेंट कॉन्स्टेन्ट
integer इंटीजर इन्टीजर इंटिजर
float फ्लोट फ़्लोट
double डबल
boolean बूलियन बुलियन
string स्ट्रिंग स्ट्रिन्ग
strings स्ट्रिंग्स
character कैरेक्टर कैरक्टर करैक्टर
number नंबर नम्बर
numbers नंबर्स नम्बर्स
array एरे एर्रे
arrays एरेज एरेज़ ऐरेज
list लिस्ट
lists लिस्ट्स लिस्टस
tuple टपल ट्यूपल ट्युपल टूपल टप्ल
tuples टपल्स ट्यूपल्स टूपल्स
dictionary डिक्शनरी
dictionaries डिक्शनरीज डिक्शनरीज़
set सेट
sets सेट्स
map मैप मेप
hash हैश
hashing हैशिंग
HashMap हैशमैप हैशमेप
ArrayList एरेलिस्ट ऐरेलिस्ट
linked लिंक्ड लिंकड
tree ट्री
binary बाइनरी बायनरी
graph ग्राफ ग्राफ़
node नोड
nodes नोड्स
edge एज
pointer पॉइंटर प्वाइंटर
index इंडेक्स इन्डेक्स
object ऑब्जेक्ट ऑब्जैक्ट आब्जेक्ट ऑबजेक्ट
objects ऑब्जेक्ट्स आब्जेक्ट्स
oriented ओरिएंटेड ओरियेंटेड ओरिएन्टेड
class क्लास
classes क्लासेस क्लासेज क्लासेज़
instance इंस्टेंस इन्स्टेंस इंस्टेन्स
constructor कंस्ट्रक्टर कन्स्ट्रक्टर कंस्ट्रकटर
interface इंटरफेस इन्टरफेस इंटरफ़ेस
interfaces इंटरफेसेस इंटरफेसेज
abstract एब्स्ट्रैक्ट ऐब्स्ट्रैक्ट एब्सट्रैक्ट
abstraction एब्स्ट्रैक्शन ऐब्स्ट्रैक्शन एब्सट्रैक्शन
inheritance इनहेरिटेंस इन्हेरिटेंस इनहेरिटेन्स इनहेरिटन्स इन्हेरिटेन्स
polymorphism पॉलीमॉर्फिज्म पॉलीमॉर्फिज़्म पॉलिमॉर्फिज्म पॉलिमॉर्फिज़्म पोलीमॉर्फिज्म
encapsulation एनकैप्सुलेशन एन्कैप्सुलेशन इनकैप्सुलेशन एनकैप्स्यूलेशन
overloading ओवरलोडिंग
overriding ओवरराइडिंग ओवरराईडिंग
static स्टैटिक स्टेटिक
dynamic डायनामिक डाइनामिक डायनेमिक
public पब्लिक
private प्राइवेट प्राईवेट
protected प्रोटेक्टेड
final फाइनल फ़ाइनल
finally फाइनली फ़ाइनली
function फंक्शन फंकशन फन्क्शन फ़ंक्शन
functions फंक्शंस फंक्शन्स फ़ंक्शन्स
functional फंक्शनल फ़ंक्शनल
parameter पैरामीटर पैरामिटर
parameters पैरामीटर्स पैरामिटर्स
argument आर्गुमेंट आर्ग्यूमेंट आर्गुमेन्ट आर्ग्युमेंट
arguments आर्गुमेंट्स आर्ग्यूमेंट्स
lambda लैम्ब्डा लैम्डा लैंब्डा
anonymous एनोनिमस अनॉनिमस
scope स्कोप
global ग्लोबल
block ब्लॉक ब्लाक
dependency डिपेंडेंसी डिपेन्डेन्सी
dependencies डिपेंडेंसीज डिपेंडेंसीज़
singleton सिंगलटन सिंगलटोन
factory फैक्ट्री फ़ैक्ट्री
adapter एडाप्टर अडैप्टर
controller कंट्रोलर कन्ट्रोलर
layer लेयर
layers लेयर्स
route राउट
routing राउटिंग रूटिंग
middleware मिडलवेयर मिडलवेअर
stateful स्टेटफुल
stateless स्टेटलेस
payload पेलोड
header हेडर
headers हेडर्स
closure क्लोजर क्लोज़र
callback कॉलबैक कालबैक
promise प्रॉमिस प्रोमिस
promises प्रॉमिसेस प्रोमिसेस
async एसिंक असिंक ऐसिंक
await अवेट अवैट
synchronous सिंक्रोनस सिन्क्रोनस सिंक्रनस
asynchronous एसिंक्रोनस असिंक्रोनस एसिंक्रनस
loop लूप
loops लूप्स
condition कंडीशन कंडिशन कन्डीशन
conditions कंडीशंस कंडीशन्स
else एल्स
operator ऑपरेटर ओपरेटर
operators ऑपरेटर्स
true ट्रू
false फॉल्स फाल्स
default डिफॉल्ट डिफाल्ट डीफॉल्ट
empty एम्प्टी एंप्टी
mutable म्यूटेबल म्युटेबल
immutable इम्यूटेबल इम्म्यूटेबल इम्युटेबल
collection कलेक्शन
collections कलेक्शंस कलेक्शन्स
iterator इटरेटर इट्रेटर
generator जनरेटर जेनेरेटर
decorator डेकोरेटर डेकॉरेटर
module मॉड्यूल मॉड्युल माड्यूल
import इंपोर्ट इम्पोर्ट
exception एक्सेप्शन एक्सेपशन
exceptions एक्सेप्शंस एक्सेप्शन्स
error एरर
errors एरर्स
debug डीबग डिबग
debugging डीबगिंग डिबगिंग डिबग्गिंग
compiler कंपाइलर कम्पाइलर कंपाईलर
interpreter इंटरप्रेटर इन्टरप्रेटर
compile कंपाइल कम्पाइल
runtime रनटाइम रनटाईम
running रनिंग रन्निंग
execute एक्जीक्यूट एग्जीक्यूट एग्जिक्यूट एक्सीक्यूट
execution एग्जीक्यूशन एक्जीक्यूशन एक्सीक्यूशन एग्जिक्यूशन
thread थ्रेड
threads थ्रेड्स
multithreading मल्टीथ्रेडिंग मल्टिथ्रेडिंग
concurrency कंकरेंसी कन्करेंसी कंकरन्सी
parallel पैरेलल पैरलल
synchronization सिंक्रोनाइजेशन सिंक्रोनाइज़ेशन सिंक्रोनाईजेशन
lock लॉक
deadlock डेडलॉक डेडलाक
memory मेमोरी मेमरी
heap हीप
garbage गार्बेज गारबेज
algorithm एल्गोरिदम एल्गोरिथम अल्गोरिदम एल्गोरिथ्म एल्गोरिद्म एल्गोरिथिम
algorithms एल्गोरिदम्स एल्गोरिथम्स
structure स्ट्रक्चर स्ट्रकचर
structures स्ट्रक्चर्स
complexity कॉम्प्लेक्सिटी कंप्लेक्सिटी कम्प्लेक्सिटी
space स्पेस
sort सॉर्ट सोर्ट
sorting सॉर्टिंग सोर्टिंग
search सर्च
searching सर्चिंग
linear लीनियर लिनियर
recursion रिकर्शन रिकर्सन रीकर्शन
recursive रिकर्सिव रीकर्सिव
reverse रिवर्स रीवर्स
duplicate डुप्लीकेट डुप्लिकेट
duplicates डुप्लीकेट्स डुप्लिकेट्स
unique यूनिक यूनीक
maximum मैक्सिमम मैक्जिमम
minimum मिनिमम
count काउंट काउन्ट
average एवरेज ऐवरेज
pattern पैटर्न
patterns पैटर्न्स
concept कॉन्सेप्ट कंसेप्ट कांसेप्ट
concepts कॉन्सेप्ट्स कंसेप्ट्स
principles प्रिंसिपल्स प्रिन्सिपल्स
components कंपोनेंट्स कम्पोनेंट्स
component कंपोनेंट कम्पोनेंट कॉम्पोनेंट
state स्टेट
props प्रॉप्स प्रोप्स
hooks हुक्स
render रेंडर रेन्डर
rendering रेंडरिंग रेन्डरिंग
virtual वर्चुअल
page पेज
browser ब्राउजर ब्राउज़र
event इवेंट इवेन्ट
events इवेंट्स
button बटन
form फॉर्म फार्म
validation वैलिडेशन वेलिडेशन
session सेशन सेसन
cookie कुकी
cookies कुकीज कुकीज़
local लोकल
storage स्टोरेज स्टोरेज़
style स्टाइल स्टाईल
responsive रिस्पॉन्सिव रिस्पांसिव
screen स्क्रीन
display डिस्प्ले
user यूजर यूज़र युजर
users यूजर्स यूज़र्स
access एक्सेस ऐक्सेस
permission परमिशन परमीशन
permissions परमिशन्स परमिशंस
security सिक्योरिटी सिक्युरिटी
secure सिक्योर सिक्युर
authentication ऑथेंटिकेशन ऑथेन्टिकेशन ऑथेंटिकेसन आथेंटिकेशन
authorization ऑथराइजेशन ऑथोराइजेशन ऑथराइज़ेशन ऑथोराइज़ेशन
token टोकन
login लॉगिन लॉगइन
password पासवर्ड
encryption एन्क्रिप्शन इंक्रिप्शन एनक्रिप्शन
protocol प्रोटोकॉल प्रोटोकाल
bandwidth बैंडविड्थ बैंडविथ
firewall फायरवॉल फ़ायरवॉल
router राउटर
wireless वायरलेस
address एड्रेस अड्रेस
resource रिसोर्स रीसोर्स
resources रिसोर्सेज रिसोर्सेस
internal इंटरनल इन्टरनल
external एक्सटर्नल
central सेंट्रल सेन्ट्रल
port पोर्ट
network नेटवर्क
networking नेटवर्किंग
connection कनेक्शन
connect कनेक्ट
connected कनेक्टेड
socket सॉकेट
server सर्वर
servers सर्वर्स
endpoint एंडपॉइंट एन्डपॉइंट एंडपॉइन्ट
endpoints एंडपॉइंट्स
RESTful रेस्टफुल रेस्टफ़ुल
microservice माइक्रोसर्विस माईक्रोसर्विस
microservices माइक्रोसर्विसेज माइक्रोसर्विसेज़ माइक्रोसर्विसेस माईक्रोसर्विसेज
distributed डिस्ट्रिब्यूटेड डिस्ट्रिब्युटेड डिस्ट्रीब्यूटेड
scalable स्केलेबल स्कैलेबल
scalability स्केलेबिलिटी स्कैलिबिलिटी
scale स्केल
scaling स्केलिंग
load लोड
balancer बैलेंसर बैलेन्सर
balancing बैलेंसिंग बैलेन्सिंग
traffic ट्रैफिक ट्रैफ़िक
cache कैश कैचे कैशे
caching कैशिंग
latency लेटेंसी लेटेन्सी लैटेंसी
throughput थ्रूपुट थ्रुपुट
availability अवेलेबिलिटी अवेलिबिलिटी
timeout टाइमआउट
retry रिट्राई रीट्राई
data डेटा डाटा डैटा
database डेटाबेस डाटाबेस डैटाबेस
databases डेटाबेसेस डाटाबेसेस डेटाबेसेज डाटाबेसेज डेटाबेसेज़ डाटाबेसेज़
dataset डेटासेट डाटासेट
datasets डेटासेट्स डाटासेट्स
table टेबल टेबिल
tables टेबल्स टेबिल्स
column कॉलम कालम
columns कॉलम्स कालम्स
schema स्कीमा स्किमा
relational रिलेशनल रीलेशनल
relation रिलेशन
primary प्राइमरी प्रायमरी
foreign फॉरेन फ़ॉरेन फारिन
keys कीज़
constraint कंस्ट्रेंट कन्स्ट्रेन्ट
constraints कंस्ट्रेंट्स कन्स्ट्रेंट्स
query क्वेरी क्वैरी
queries क्वेरीज क्वेरीज़ क्वैरीज
joins जॉइन्स जॉइंस ज्वाइन्स
inner इनर इन्नर
outer आउटर
left लेफ्ट लेफ़्ट
cross क्रॉस क्रास
union यूनियन युनियन
select सेलेक्ट सिलेक्ट
drop ड्रॉप ड्राप
truncate ट्रंकेट ट्रन्केट
clause क्लॉज क्लॉज़
filter फिल्टर फ़िल्टर
aggregate एग्रीगेट एग्रिगेट
aggregation एग्रीगेशन एग्रिगेशन
window विंडो विन्डो
rank रैंक
view व्यू व्यु
stored स्टोर्ड
trigger ट्रिगर
indexes इंडेक्सेस इन्डेक्सेस
indexing इंडेक्सिंग इन्डेक्सिंग
normalization नॉर्मलाइजेशन नॉर्मलाइज़ेशन नार्मलाइजेशन
optimize ऑप्टिमाइज ऑप्टिमाइज़
optimization ऑप्टिमाइजेशन ऑप्टिमाइज़ेशन ऑप्टिमाईजेशन
partition पार्टिशन पार्टीशन
partitioning पार्टिशनिंग पार्टीशनिंग
replication रेप्लिकेशन रिप्लिकेशन
sharding शार्डिंग
consistency कंसिस्टेंसी कन्सिस्टेन्सी
commit कमिट
rollback रोलबैक
backup बैकअप
restore रिस्टोर रीस्टोर
recovery रिकवरी
migration माइग्रेशन माईग्रेशन
processing प्रोसेसिंग प्रॉसेसिंग
batch बैच
stream स्ट्रीम
streaming स्ट्रीमिंग
pipeline पाइपलाइन पाईपलाइन पाइपलाईन
pipelines पाइपलाइन्स पाइपलाइंस
source सोर्स
transform ट्रांसफॉर्म ट्रांसफार्म
transformation ट्रांसफॉर्मेशन ट्रांसफार्मेशन
format फॉर्मेट फॉर्मैट फार्मेट
cleaning क्लीनिंग
missing मिसिंग
analysis एनालिसिस अनालिसिस ऐनालिसिस
analyst एनालिस्ट एनलिस्ट ऐनालिस्ट
analytics एनालिटिक्स ऐनालिटिक्स
analyze एनालाइज एनालाइज़
dashboard डैशबोर्ड डेशबोर्ड
visualization विजुअलाइजेशन विज़ुअलाइज़ेशन विजुअलाइज़ेशन
chart चार्ट
pivot पिवट पिवोट
formula फॉर्मूला फार्मूला
lookup लुकअप
VLOOKUP वीलुकअप
power पावर
BI बीआई
metric मेट्रिक
metrics मेट्रिक्स
statistics स्टैटिस्टिक्स स्टेटिस्टिक्स
median मीडियन
mode मोड
variance वेरिएंस वैरिएंस वेरियंस
deviation डेविएशन डिविएशन
correlation कोरिलेशन कॉरिलेशन
probability प्रोबेबिलिटी प्रॉबेबिलिटी
sample सैंपल सैम्पल
model मॉडल मोडल
models मॉडल्स माडल्स
modeling मॉडलिंग माडलिंग
machine मशीन
deep डीप
artificial आर्टिफिशियल आर्टिफ़िशियल
intelligence इंटेलिजेंस इंटेलिजेन्स इन्टेलिजेंस
supervised सुपरवाइज्ड सुपरवाइज़्ड
unsupervised अनसुपरवाइज्ड अनसुपरवाइज़्ड
train ट्रेन
prediction प्रेडिक्शन प्रिडिक्शन
classification क्लासिफिकेशन क्लासिफ़िकेशन
regression रिग्रेशन रीग्रेशन
logistic लॉजिस्टिक लोजिस्टिक
clustering क्लस्टरिंग
random रैंडम रैन्डम
forest फॉरेस्ट फ़ॉरेस्ट
accuracy एक्यूरेसी एक्युरेसी
precision प्रिसिजन प्रिसिज़न प्रिसिशन
recall रिकॉल रीकॉल
overfitting ओवरफिटिंग
neural न्यूरल न्युरल
natural नेचुरल नैचुरल
generative जेनेरेटिव जनरेटिव
prompt प्रॉम्प्ट प्रॉम्पट
vector वेक्टर
embedding एम्बेडिंग एंबेडिंग
embeddings एम्बेडिंग्स एंबेडिंग्स
transformer ट्रांसफॉर्मर ट्रांसफार्मर
cloud क्लाउड क्लाऊड
infrastructure इंफ्रास्ट्रक्चर इन्फ्रास्ट्रक्चर इंफ़्रास्ट्रक्चर
computing कंप्यूटिंग कम्प्यूटिंग
container कंटेनर कन्टेनर कंटैनर
containers कंटेनर्स कन्टेनर्स
cluster क्लस्टर
image इमेज इमेज़
images इमेजेस इमेजेज
deploy डिप्लॉय डिप्लोय डेप्लॉय
deployed डिप्लॉयड डिप्लॉइड
deployment डिप्लॉयमेंट डिप्लोयमेंट डिप्लॉयमेन्ट डेप्लॉयमेंट
deployments डिप्लॉयमेंट्स
production प्रोडक्शन प्रॉडक्शन
staging स्टेजिंग
release रिलीज रिलीज़
version वर्जन वर्ज़न वर्शन
configuration कॉन्फिगरेशन कॉन्फ़िगरेशन कन्फिगरेशन
configure कॉन्फिगर कन्फिगर
setup सेटअप
install इंस्टॉल इंस्टाल
installation इंस्टॉलेशन इंस्टालेशन
continuous कंटीन्यूअस कंटिन्यूअस
integration इंटीग्रेशन इंटिग्रेशन
repository रिपॉजिटरी रिपोजिटरी रिपॉज़िटरी रेपोजिटरी
push पुश
logging लॉगिंग
logs लॉग्स
alert अलर्ट
incident इंसिडेंट इन्सिडेंट
issue इश्यू इशू इशु इश्यु
issues इश्यूज इश्यूज़ इशूज इशूज़
fix फिक्स फ़िक्स
troubleshoot ट्रबलशूट
root रूट
cause कॉज कॉज़
test टेस्ट
tests टेस्ट्स टेस्टस
tester टेस्टर
testing टेस्टिंग
manual मैनुअल मैन्युअल
automation ऑटोमेशन आटोमेशन
automated ऑटोमेटेड
automate ऑटोमेट
unit यूनिट युनिट
smoke स्मोक
sanity सैनिटी
bug बग
bugs बग्स
defect डिफेक्ट डीफेक्ट
severity सिवेरिटी सेवेरिटी
script स्क्रिप्ट
scripts स्क्रिप्ट्स
scripting स्क्रिप्टिंग
agile एजाइल ऐजाइल एजाईल
scrum स्क्रम
sprint स्प्रिंट स्प्रिन्ट
story स्टोरी
backlog बैकलॉग
cycle साइकिल सायकल
lifecycle लाइफसाइकिल लाइफ़साइकिल
Python पाइथन पायथन पाईथन पाइथॉन पायथॉन पाइथोन
Java जावा
JavaScript जावास्क्रिप्ट जावास्क्रिपट
TypeScript टाइपस्क्रिप्ट टाईपस्क्रिप्ट
C++ सीप्लसप्लस
C# सीशार्प
.NET डॉटनेट डाटनेट
PHP पीएचपी
Golang गोलैंग गोलांग
Kotlin कोटलिन कॉटलिन
Swift स्विफ्ट स्विफ़्ट
Bash बैश
Linux लिनक्स लीनक्स
Unix यूनिक्स युनिक्स
Ubuntu उबंटू उबुन्टु
Windows विंडोज विंडोज़ विन्डोज
Android एंड्रॉइड एंड्रॉयड एन्ड्रॉइड एंड्राइड
iOS आईओएस
React रिएक्ट रिऐक्ट रीएक्ट रियेक्ट
ReactJS रिएक्टजेएस रिएक्टजेस
Redux रिडक्स रेडक्स
Angular एंगुलर एंग्युलर
Vue.js व्यूजेएस
Node.js नोडजेएस नोडजेस नोडजस
Express एक्सप्रेस
Django जैंगो जांगो डीजैंगो जेंगो
Flask फ्लास्क फ्लैस्क फ़्लास्क
FastAPI फास्टएपीआई फ़ास्टएपीआई
Spring स्प्रिंग
Boot बूट
Hibernate हाइबरनेट हाईबरनेट
Maven मेवन मावेन
Gradle ग्रेडल ग्रैडल
Jenkins जेनकिंस जेनकिन्स जेंकिंस
Git गिट
GitHub गिटहब गिथब
GitLab गिटलैब
Confluence कॉन्फ्लुएंस कॉन्फ्लुएन्स
Selenium सेलेनियम सेलेनिअम सिलेनियम
Postman पोस्टमैन पोस्टमेन
Cypress साइप्रेस
JUnit जेयूनिट
TestNG टेस्टएनजी
Kafka काफ्का काफका काफ़्का काफ़का
Redis रेडिस रेडीस रैडिस
Docker डॉकर डोकर डाकर
Kubernetes कुबेरनेट्स क्यूबर्नेट्स कुबर्नेट्स कुबरनेट्स कुबेरनेटीस कुबरनेटिस कुबर्नेटीस कुबेरनेटिस कुबेरनिटीज कुबरनेटीज क्यूबरनेट्स क्यूबरनेटीज कुबेरनेटीज़ कुबेरनेटीज कुबेरनेटेस
Terraform टेराफॉर्म टेराफार्म
Ansible एंसिबल ऐन्सिबल
Azure एज़्योर एज्योर अज्योर अजूर एज़्यूर एजूर अज़्योर एज़ूर अज़ूर अज़्यूर
Google गूगल गुगल
Microsoft माइक्रोसॉफ्ट माइक्रोसॉफ़्ट माईक्रोसॉफ्ट
Amazon अमेजन अमेज़न अमेजॉन अमेज़ॉन
Oracle ओरेकल ऑरेकल ओरैकल
MySQL मायएसक्यूएल माईएसक्यूएल माइएसक्यूएल मायसीक्वल माईसीक्वल
PostgreSQL पोस्टग्रेएसक्यूएल पोस्टग्रेसक्यूएल पोस्टग्रेएसक्युएल
Postgres पोस्टग्रेस पोस्टग्रेज
MongoDB मोंगोडीबी मॉन्गोडीबी मोंगोडिबी मॉंगोडीबी
Cassandra कैसेंड्रा कैसांद्रा कैसंड्रा
Elasticsearch इलास्टिकसर्च एलास्टिकसर्च
Hadoop हडूप हडुप
Spark स्पार्क
PySpark पायस्पार्क पाईस्पार्क पाइस्पार्क
Scala स्काला स्कैला
Snowflake स्नोफ्लेक स्नोफ्लैक
Databricks डेटाब्रिक्स डाटाब्रिक्स
Airflow एयरफ्लो
Pandas पांडास पैंडास पांडाज पांडाज़
NumPy नमपाई नम्पाई नंपाइ नंपाई
TensorFlow टेंसरफ्लो टेन्सरफ्लो
PyTorch पाइटॉर्च पायटॉर्च
Excel एक्सेल एक्सल एक्सैल
word वर्ड
PowerPoint पावरपॉइंट पावरप्वाइंट
Power_BI पावरबीआई
Tableau टैब्लो टेबलो टैबलो
Tally टैली
Salesforce सेल्सफोर्स सेल्सफ़ोर्स
ServiceNow सर्विसनाउ सर्विसनाऊ
Figma फिग्मा फ़िग्मा
ChatGPT चैटजीपीटी
SQL एसक्यूएल एसक्यूल एसक्युएल एसक्यूअल सीक्वल
SQLite एसक्यूएललाइट सीक्वेलाइट
PL/SQL पीएलएसक्यूएल
NoSQL नोएसक्यूएल नोएसक्यूल नोएसक्युएल नोसीक्वल
DB डीबी
DBMS डीबीएमएस
RDBMS आरडीबीएमएस
ACID एसिड ऐसिड
CRUD क्रड सीआरयूडी
API एपीआई एपीआइ एपिआई
APIs एपीआईज एपीआईज़ एपीआईस एपीआइज एपीआइज़
REST रेस्ट
SOAP सोप
JSON जेसन जेसॉन जेएसओएन
XML एक्सएमएल
CSV सीएसवी
HTML एचटीएमएल
CSS सीएसएस
JS जेएस
DOM डॉम डीओएम
UI यूआई युआई
UX यूएक्स
HTTP एचटीटीपी
HTTPS एचटीटीपीएस
URL यूआरएल
IP आईपी
TCP टीसीपी
DNS डीएनएस
VPN वीपीएन
JWT जेडब्ल्यूटी जेडब्लूटी
MVC एमवीसी
OOP ओओपी
OOPs ऊप्स ओओपीएस ओप्स
DSA डीएसए
JVM जेवीएम
JDK जेडीके
JRE जेआरई
IDE आईडीई
OS ओएस
CPU सीपीयू
GPU जीपीयू
RAM रैम
IT आईटी
AWS एडब्ल्यूएस एडब्लूएस एडब्ल्युएस एडबल्यूएस एडब्लुएस
GCP जीसीपी
EC2 ईसीटू
S3 एसथ्री
VM वीएम
DevOps डेवऑप्स डेवओप्स डेवॉप्स डेवोप्स देवऑप्स
CI सीआई
CD सीडी
CICD सीआईसीडी
QA क्यूए क्युए
UAT यूएटी
SDLC एसडीएलसी
STLC एसटीएलसी
AI एआई एआइ
ML एमएल
NLP एनएलपी
LLM एलएलएम
LLMs एलएलएम्स एलएलएमएस
GPT जीपीटी
ETL ईटीएल
KPI केपीआई
KRA केआरए
SLA एसएलए
SOP एसओपी
CRM सीआरएम
ERP ईआरपी
SAP एसएपी सैप
B2B बीटूबी
B2C बीटूसी
MIS एमआईएस
CEO सीईओ
MNC एमएनसी
ROI आरओआई
you यू यु
I आई
in इन
on ऑन
a अ ए
an एन
am एम
my माय
them देम
but बट
up अप
down डाउन
same सेम
other अदर
least लीस्ट
almost ऑलमोस्ट
nearly नियरली
closely क्लोजली
actual ऐक्चुअल एक्चुअल
alright ऑलराइट
versus वर्सेस वर्सस
things थिंग्स
people पीपल पीपुल
half हाफ
seven सेवन
zero जीरो ज़ीरो
thousand थाउजेंड थाउज़ेंड
send सेंड
begin बिगिन
turn टर्न
keep कीप
kill किल
move मूव
moved मूव्ड
pick पिक
split स्प्लिट
merge मर्ज
detect डिटेक्ट
decide डिसाइड
defend डिफेंड
prevent प्रिवेंट
produce प्रोड्यूस
reduce रिड्यूस
investigate इन्वेस्टिगेट
estimate एस्टिमेट एस्टीमेट
added एडेड ऐडेड
built बिल्ट
failed फेल्ड
missed मिस्ड
shared शेयर्ड
detected डिटेक्टेड
mentored मेंटोर्ड
disagreed डिसअग्रीड
assistant असिस्टेंट असिस्टंट
engineers इंजीनियर्स
designer डिजाइनर डिज़ाइनर
teammate टीममेट
consumer कंज्यूमर
bachelor बैचलर
human ह्यूमन
tenant टेनेंट
reliability रिलायबिलिटी
deterministic डिटरमिनिस्टिक डिटर्मिनिस्टिक
structured स्ट्रक्चर्ड
advanced एडवांस्ड
encrypted एनक्रिप्टेड
normalized नॉर्मलाइज्ड नॉर्मलाइज़्ड
persistent परसिस्टेंट पर्सिस्टेंट
incremental इनक्रिमेंटल
quantitative क्वांटिटेटिव
semantic सिमेंटिक
vertical वर्टिकल
horizontal हॉरिजॉन्टल
infinite इंफिनिट
balanced बैलेंस्ड
impactful इंपैक्टफुल
agentic एजेंटिक
securely सिक्योरली सेक्योरली
invalid इनवैलिड
valid वैलिड
risky रिस्की
major मेजर
extra एक्स्ट्रा
proud प्राउड
safe सेफ
slow स्लो
cold कोल्ड
bright ब्राइट
nice नाइस
open ओपन
context कॉन्टेक्स्ट कॉन्टेक्सट
text टेक्स्ट
content कंटेंट
controls कंट्रोल्स
vectors वेक्टर्स
tokens टोकंस टोकन्स
outputs आउटपुट्स
agents एजेंट्स
prompts प्रॉम्प्ट्स
dashboards डैशबोर्ड्स
engine इंजन
similarity सिमिलरिटी
detection डिटेक्शन
direction डायरेक्शन
limitation लिमिटेशन
limits लिमिट्स
isolation आइसोलेशन
extraction एक्सट्रैक्शन
retrieval रिट्रीवल
allocation एलोकेशन
profiling प्रोफाइलिंग
filtering फिल्टरिंग
ranking रैंकिंग
tracking ट्रैकिंग
sharing शेयरिंग
shipping शिपिंग
trading ट्रेडिंग
trade ट्रेड
overlap ओवरलैप
metadata मेटाडेटा
drift ड्रिफ्ट
delay डिले
flow फ्लो
frequency फ्रीक्वेंसी
tolerance टॉलरेंस
discovery डिस्कवरी
matrix मैट्रिक्स
scheduler स्केडुलर शेड्यूलर
activity एक्टिविटी
research रिसर्च
enterprise एंटरप्राइज एंटरप्राइज़
hallucinations हेलोसिनेशंस हैलुसिनेशन्स
invoices इनवॉइसस इनवॉइसेस
summaries समरीज
articles आर्टिकल्स
emails ईमेल्स
offers ऑफर्स ऑफ़र्स
notes नोट्स
note नोट
words वर्ड्स
post पोस्ट
posts पोस्ट्स
video वीडियो
vision विजन विज़न
frame फ्रेम
core कोर
side साइड
self सेल्फ
sense सेंस
term टर्म
truth ट्रूथ
matter मैटर
matters मैटर्स
grade ग्रेड
gross ग्रोस
gold गोल्ड
churn चर्न
bill बिल
bills बिल्स
hub हब
PDF पीडीएफ
RAG आरएजी रैग
GenAI जेनेआई जेनएआई
OpenAI ओपनएआई
real-time रियलटाइम रीयलटाइम
`.trim().split("\n").flatMap((row) => { const [word, ...forms] = row.split(" "); return forms.map((f) => [f, word.replaceAll("_", " ")]); }));
