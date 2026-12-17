// StepWise engine: turns a teacher's assignment text into small, concrete steps.
// Pure functions only (no DOM), so the same file runs in the browser and in Node tests.
// Everything runs locally: no text ever leaves the device.

// ------------------------------------------------------------------ language

export function detectLang(text) {
  if (/[әғқңөұүһі]/i.test(text)) return "kk";
  if (/[а-яё]/i.test(text)) return "ru";
  return "en";
}

// ------------------------------------------------------------------ sentences

const ABBREVIATIONS = [
  "e.g.", "i.e.", "etc.", "p.", "pp.", "ex.", "no.", "mr.", "mrs.", "ms.", "dr.", "vs.", "fig.", "ch.",
  "стр.", "с.", "упр.", "т.е.", "т.д.", "т.п.", "др.", "им.", "г.", "рис.", "№.", "б.", "ж.", "т.б.",
];
const PLACEHOLDER = "\u0000";

function protect(text) {
  let out = text;
  for (const abbr of ABBREVIATIONS) {
    const re = new RegExp(`(^|[\\s(])(${abbr.replace(/\./g, "\\.")})`, "gi");
    out = out.replace(re, (_, pre, a) => pre + a.replace(/\./g, PLACEHOLDER));
  }
  // decimals and dates like 3.5 or 20.12
  return out.replace(/(\d)\.(\d)/g, `$1${PLACEHOLDER}$2`);
}

const unprotect = (s) => s.replace(new RegExp(PLACEHOLDER, "g"), ".");

const BULLET_RE = /^\s*(?:[-•*–—▪●○]|\(?\d{1,2}[.)]|\(?[a-zа-я][.)])\s+/i;

/** Split into units: every bullet/numbered line is its own unit, prose is split into sentences. */
export function splitSentences(text) {
  const units = [];
  for (const rawLine of text.replace(/\r/g, "").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const isBullet = BULLET_RE.test(line);
    const body = line.replace(BULLET_RE, "");
    const parts = protect(body)
      .split(/(?<=[.!?…;])\s+(?=[\p{Lu}\d"«(])/u)
      .map((s) => unprotect(s).trim())
      .filter(Boolean);
    parts.forEach((p, i) => units.push({ text: p, bullet: isBullet && i === 0 }));
  }
  return units;
}

// ------------------------------------------------------------------ verbs and kinds

const KINDS = ["read", "write", "solve", "memorize", "make", "submit", "review", "other"];

// English imperative base forms, by kind
const EN = {
  read: ["read", "skim", "look", "watch", "listen", "research", "explore", "browse", "scan"],
  write: ["write", "answer", "explain", "describe", "summarize", "summarise", "translate", "list", "note", "respond", "reflect", "compose", "rewrite", "copy"],
  solve: ["solve", "calculate", "compute", "find", "work", "complete", "do", "fill", "measure", "graph", "plot", "simplify", "prove"],
  memorize: ["learn", "memorize", "memorise", "study", "practice", "practise", "rehearse", "revise"],
  make: ["make", "create", "draw", "design", "build", "prepare", "label", "choose", "pick", "select", "compare", "organize", "organise", "plan", "record", "film", "collect", "gather", "sketch"],
  submit: ["submit", "send", "upload", "email", "hand", "turn", "bring", "post", "share", "print", "attach", "return"],
  review: ["check", "review", "proofread", "edit", "correct", "test", "go", "reread", "fix", "finish"],
};
const EN_SKIP = new Set(["please", "also", "then", "first", "firstly", "next", "finally", "lastly", "now", "after", "that", "and", "just", "kindly", "afterwards", "second", "third"]);
const EN_DUTY = /\b(you (?:will )?(?:need|have|must|should|are (?:asked|expected|required)) to|make sure (?:to|you)|don'?t forget to|remember to|be sure to|is due|are due|due (?:on|by|before))\b/i;

// Russian and Kazakh: stems at the start of a word (imperatives and infinitives)
const RU = {
  read: ["прочит", "прочт", "читай", "читать", "просмотр", "посмотр", "изучи", "послуша", "ознаком"],
  write: ["напиш", "написа", "ответ", "объясн", "опиш", "описа", "перескаж", "пересказ", "переведи", "перевест", "перечисл", "составь", "состав", "законспект", "выпиш", "выписа", "запиш", "записа", "сочин"],
  solve: ["реши", "решит", "решай", "вычисл", "посчита", "найди", "найт", "выполн", "заполн", "сделай упражн", "докаж"],
  memorize: ["выучи", "выучит", "учи", "запомн", "повтори", "повторит", "потренир", "отработа"],
  make: ["нарису", "нарисова", "подпиш", "подписа", "создай", "создат", "подготов", "сделай", "сделат", "выбер", "выбра", "сравни", "сравнит", "начерт", "оформ", "собер", "собра", "придума", "сними"],
  submit: ["сдай", "сдайте", "сдат", "отправ", "загруз", "принес", "принест", "распечат", "прикреп", "покаж"],
  review: ["провер", "исправ", "отредакт", "доделай", "доделат", "закончи", "заверш"],
};
const RU_DUTY = /(нужно|необходимо|надо|должн[ыао]?\b|не забуд|обязательно|требуется|задание на дом)/i;

const KK = {
  read: ["оқы", "оқып", "қара", "тыңда", "зертте", "таныс"],
  write: ["жаз", "жауап бер", "түсіндір", "сипатта", "аудар", "мазмұнда", "тізімде", "көшір"],
  solve: ["шеш", "есепте", "орында", "толтыр", "тап", "дәлелде"],
  memorize: ["жатта", "үйрен", "қайтала", "жаттық"],
  make: ["жаса", "сыз", "құрастыр", "дайында", "таңда", "салыстыр", "құр", "ойлап тап", "сал"],
  submit: ["тапсыр", "жібер", "әкел", "жүкте", "басып шығар", "көрсет"],
  review: ["тексер", "түзет", "аяқта"],
};
const KK_DUTY = /(керек|қажет|міндетті|ұмытпа)/i;
const KK_NOT_VERB = /^(тапсырма|тақырып|сабақ|оқулық|жаттығу\b|есеп\b|сұрақ)/i;

const words = (s) => s.toLowerCase().match(/[\p{L}\d'’-]+/gu) || [];

function enVerbKind(word) {
  for (const k of KINDS.slice(0, 7)) if (EN[k].includes(word)) return k;
  return null;
}

function stemKind(word, table, restOfText = "") {
  const w = (word + (restOfText ? " " + restOfText : "")).toLowerCase();
  for (const k of KINDS.slice(0, 7)) {
    for (const stem of table[k]) if (w.startsWith(stem)) return k;
  }
  return null;
}

/** If the word starts an instruction, return its kind. */
export function verbKind(word, lang, next = "") {
  const w = word.toLowerCase();
  if (lang === "en") return enVerbKind(w);
  if (lang === "ru") return stemKind(w, RU, next);
  if (KK_NOT_VERB.test(w)) return null;
  return stemKind(w, KK, next);
}

function firstVerb(text, lang) {
  const ws = words(text);
  let i = 0;
  if (lang === "en") while (i < ws.length && EN_SKIP.has(ws[i])) i++;
  if (lang === "ru") while (i < ws.length && ["пожалуйста", "также", "затем", "потом", "сначала", "далее", "и", "ещё", "еще"].includes(ws[i])) i++;
  if (lang === "kk") while (i < ws.length && ["сондай-ақ", "содан", "кейін", "алдымен", "және", "өтінемін"].includes(ws[i])) i++;
  return ws[i] ? verbKind(ws[i], lang, ws[i + 1] || "") : null;
}

/** The main kind of a step: its first verb, else any verb in it, else "other". */
export function kindOf(text, lang) {
  const first = firstVerb(text, lang);
  if (first) return first;
  const ws = words(text);
  for (let i = 0; i < ws.length; i++) {
    const k = verbKind(ws[i], lang, ws[i + 1] || "");
    if (k) return k;
  }
  return "other";
}

const RU_VERB_END = /(ть|ти|чь|ться|ите|йте|ьте|и|й|ь)$/;
const KK_VERB_END = /(ңдар|ңдер|ңыздар|ңіздер|ңыз|ңіз|ыңдар|іңдер|у|ю|ың|ің)$/;

/** Russian and Kazakh put the verb anywhere (Kazakh: at the end), so look at every word. */
export function hasVerb(text, lang) {
  const ws = words(text);
  for (let i = 0; i < ws.length; i++) {
    const k = verbKind(ws[i], lang, ws[i + 1] || "");
    if (!k) continue;
    if (lang === "en") return true;
    if (lang === "ru" && RU_VERB_END.test(ws[i])) return true;
    if (lang === "kk" && (KK_VERB_END.test(ws[i]) || KK_VERB_END.test(ws[i + 1] || ""))) return true;
  }
  return false;
}

export function isTask(text, lang) {
  if (firstVerb(text, lang)) return true;
  if (lang === "en") return EN_DUTY.test(text);
  if (lang === "ru") return RU_DUTY.test(text) || hasVerb(text, lang);
  return KK_DUTY.test(text) || hasVerb(text, lang);
}

// ------------------------------------------------------------------ compound sentences

const CONNECTORS = {
  en: new Set(["and", "then", "after", "afterwards", "next", "also", "finally"]),
  ru: new Set(["и", "затем", "потом", "после", "также", "а", "далее"]),
  kk: new Set(["және", "содан", "кейін", "сосын", "сондай-ақ"]),
};

const SPLIT_RE = {
  ru: /\s*(?:;|,\s*(?:а\s+)?(?:затем|потом|после этого)|\s+и\s+(?:затем|потом)|\s+(?:затем|потом)|,\s+и|\s+и)\s+/i,
  kk: /\s*(?:;|,|\s+(?:және|содан кейін|содан соң|сосын|кейін))\s+/i,
};

/** Split at connectors, but only where both sides are instructions. */
function splitByConnectors(text, lang) {
  const re = new RegExp(SPLIT_RE[lang].source, "gi");
  const parts = [];
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    const left = text.slice(last, m.index);
    const right = text.slice(m.index + m[0].length);
    if (hasVerb(left, lang) && hasVerb(right.split(re)[0], lang)) {
      parts.push(left);
      last = m.index + m[0].length;
    }
  }
  parts.push(text.slice(last));
  return parts.map(cleanStep).filter((p) => p.length > 2);
}

/** "Read pages 4-6 and answer the questions, then write a summary" -> three steps. */
export function splitCompound(text, lang) {
  if (lang !== "en") return splitByConnectors(text, lang);
  const tokens = text.split(/(\s+)/);
  const cuts = [];
  let wordIndex = 0;
  let prevWord = "";
  let prevRaw = "";
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    if (/^\s+$/.test(raw) || !raw) continue;
    const w = raw.toLowerCase().replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "");
    const nextRaw = (tokens.slice(i + 1).find((t) => t && !/^\s+$/.test(t)) || "").toLowerCase();
    const isVerb = verbKind(w, lang, nextRaw.replace(/[^\p{L}\d]+/gu, "")) !== null;
    if (wordIndex > 1 && isVerb && (CONNECTORS[lang].has(prevWord) || /[,;:]$/.test(prevRaw))) {
      // cut before the connector word if there is one
      let cutAt = i;
      if (CONNECTORS[lang].has(prevWord)) {
        for (let j = i - 1; j >= 0; j--) if (tokens[j] && !/^\s+$/.test(tokens[j])) { cutAt = j; break; }
        // "and then": also take the word before
        for (let j = cutAt - 1; j >= 0; j--) {
          if (tokens[j] && !/^\s+$/.test(tokens[j])) {
            const pw = tokens[j].toLowerCase().replace(/[^\p{L}]+/gu, "");
            if (CONNECTORS[lang].has(pw) && !/[,;:]$/.test(tokens[j])) cutAt = j;
            break;
          }
        }
      }
      cuts.push(cutAt);
    }
    prevWord = w;
    prevRaw = raw;
    wordIndex++;
  }
  if (!cuts.length) return [cleanStep(text)];
  const parts = [];
  let start = 0;
  for (const c of cuts) {
    parts.push(tokens.slice(start, c).join(""));
    start = c;
  }
  parts.push(tokens.slice(start).join(""));
  return parts
    .map((p) => cleanStep(p.replace(/^\s*(and then|and|then|after that|и затем|затем|потом|и|а|после этого|және|содан кейін|содан|кейін|сосын)\s+/i, "")))
    .filter((p) => p.length > 2);
}

const LEAD_RE = /^(?:and then|then|and|after that|afterwards|next|finally|also|и затем|затем|потом|после этого|также|и|а|және|содан кейін|содан соң|содан|сосын|кейін)\s*,?\s+/i;

function cleanStep(s) {
  let t = s.trim().replace(/^[,;:\-–—]\s*/, "").replace(/[,;:]\s*$/, "").trim();
  t = t.replace(LEAD_RE, "");
  if (!t) return t;
  t = t[0].toUpperCase() + t.slice(1);
  if (!/[.!?…)]$/.test(t)) t += ".";
  return t;
}

// ------------------------------------------------------------------ deadlines

const EN_DAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun";
const EN_MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec";
const EN_DEADLINE = new RegExp(
  String.raw`\b(?:(?:by|before|due(?: on| by)?|until|till|no later than|on)\s+(?:the\s+)?)?(?:(?:next\s+)?(?:${EN_DAYS})\b|tomorrow|tonight|today|next (?:lesson|class|week)|(?:the )?end of (?:the )?(?:day|week|month)|\d{1,2}(?:st|nd|rd|th)?(?:\s+of)?\s+(?:${EN_MONTHS})\b|(?:${EN_MONTHS})\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?`,
  "i",
);
const RU_DEADLINE = /(?:(?:до|к|не позднее|в срок до|в)\s+)?(?:(?:следующ\S*\s+)?(?:понедельник|вторник|сред[уаы]|четверг|пятниц[уаы]|суббот[уаы]|воскресень[ея])\S*|завтра\S*|сегодня|следующ\S+ урок\S*|на следующем уроке|конц\S* (?:недели|четверти|месяца)|\d{1,2}\s+(?:январ|феврал|март|апрел|ма[яй]|июн|июл|август|сентябр|октябр|ноябр|декабр)\S*|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)(?:\s+в\s+\d{1,2}(?::\d{2})?)?/i;
const KK_DEADLINE = /(?:\d{1,2}\s+(?:қаңтар|ақпан|наурыз|сәуір|мамыр|маусым|шілде|тамыз|қыркүйек|қазан|қараша|желтоқсан)\S*|(?:келесі\s+)?(?:дүйсенбі|сейсенбі|сәрсенбі|бейсенбі|жұма|сенбі|жексенбі)\S*|ертең\S*|бүгін\S*|келесі сабақ\S*|\d{1,2}[./]\d{1,2}(?:[./]\d{2,4})?)(?:\s+(?:дейін|шейін))?/i;

export function findDeadline(text, lang) {
  const base = lang === "en" ? EN_DEADLINE : lang === "ru" ? RU_DEADLINE : KK_DEADLINE;
  const re = new RegExp(base.source, "gi");
  let m;
  while ((m = re.exec(text))) {
    if (!m[0]) { re.lastIndex++; continue; }
    const s = m[0].trim().replace(/[.,;:!?]+$/, "").replace(/^due\s+(?:on\s+|by\s+)?/i, "");
    // a bare "on"/"в" with nothing useful is not a deadline
    if (/^(on|в)$/i.test(s)) continue;
    // a page or exercise number like "p. 12.5" is not a date
    const before = text.slice(0, m.index).toLowerCase();
    if (/\d[./]\d/.test(s) && /(page|pages|p\.|pp\.|стр\.?|с\.|бет|ex\.?|упр\.?|§|№)\s*$/.test(before)) continue;
    return s;
  }
  return null;
}

// ------------------------------------------------------------------ time estimates

const DEFAULT_MINUTES = { read: 15, write: 25, solve: 20, memorize: 15, make: 20, submit: 5, review: 10, other: 10 };

const roundTo5 = (n) => Math.max(5, Math.min(120, Math.round(n / 5) * 5));

/** A rough, honest estimate to help with time blindness. Always shown as "about". */
export function estimateMinutes(text, kind) {
  const t = text.toLowerCase();
  const itemRange = t.match(/(?:questions?|problems?|exercises?|tasks?|вопрос\S*|задач\S*|упр\S*|№|номер\S*|есеп\S*|сұрақ\S*|жаттығу\S*)\s*(\d{1,3})\s*[-–—]\s*(\d{1,3})/);
  if (itemRange) {
    const a = Number(itemRange[1]);
    const b = Number(itemRange[2]);
    const per = /question|вопрос|сұрақ/.test(itemRange[0]) ? 3 : 5;
    if (b >= a) return roundTo5((b - a + 1) * per);
  }
  const range = t.match(/(?:pages?|pp?\.|стр\.?|страниц\S*|с\.)\s*(\d{1,4})\s*[-–—]\s*(\d{1,4})|(\d{1,4})\s*[-–—]\s*(\d{1,4})\s*(?:бет|pages)/);
  if (range) {
    const a = Number(range[1] || range[3]);
    const b = Number(range[2] || range[4]);
    if (b >= a) return roundTo5((b - a + 1) * 3);
  }
  const pages = t.match(/(\d{1,3})\s*(?:pages?|страниц\S*|бет)/);
  if (pages) return roundTo5(Number(pages[1]) * 3);

  const items = t.match(/(\d{1,3})\s*(?:problems?|exercises?|tasks?|questions?|equations?|examples?|задач\S*|упражнен\S*|вопрос\S*|пример\S*|есеп\S*|жаттығу\S*|сұрақ\S*|мысал\S*)/);
  if (items) {
    const n = Number(items[1]);
    const per = /question|вопрос|сұрақ/.test(items[0]) ? 3 : 5;
    return roundTo5(n * per);
  }
  const wordsCount = t.match(/(\d{2,4})\s*(?:-|–)?\s*(?:words?|слов\S*|сөз\S*)/);
  if (wordsCount) return roundTo5(Number(wordsCount[1]) / 10);

  const sentencesCount = t.match(/(\d{1,2})\s*(?:sentences?|предложени\S*|сөйлем\S*)/);
  if (sentencesCount) return roundTo5(Number(sentencesCount[1]) * 2);

  if (/\b(paragraph|chapter|section)\b|параграф|§|глав/.test(t) && kind === "read") return 20;
  return DEFAULT_MINUTES[kind] ?? 10;
}

// ------------------------------------------------------------------ materials

const MATERIAL_RE = {
  en: /\b(?:bring|you(?:'ll| will)? need|materials?:|use your|you will need)\s+([^.;!?]+)/i,
  ru: /(?:принес\S*|понадоб\S*|потребуется|нужн[ыао]\s+(?:будет\s+)?(?:взять|иметь)|возьмите|возьми|используйте)\s+([^.;!?]+)/i,
  kk: /([^.;!?]+?)\s+(?:әкел\S*|алып кел\S*|қажет болады)/i,
};

export function findMaterials(text, lang) {
  const found = [];
  for (const unit of splitSentences(text)) {
    const m = unit.text.match(MATERIAL_RE[lang]);
    if (m) found.push(m[1].trim().replace(/\s+/g, " "));
  }
  return found;
}

// ------------------------------------------------------------------ plan

let counter = 0;
const newId = () => `s${Date.now().toString(36)}${(counter++).toString(36)}`;

/**
 * Build a plan from assignment text.
 * Returns { lang, steps: [{id, text, kind, minutes, deadline, notes, done}], context, deadline, materials, totalMinutes }
 */
export function buildPlan(text, langOverride) {
  const lang = langOverride || detectLang(text);
  const units = splitSentences(text);
  const steps = [];
  const context = [];

  for (const unit of units) {
    const mat = unit.text.match(MATERIAL_RE[lang]);
    if (mat && mat.index <= 24) continue; // shown in "What you need" instead
    const looksLikeTask = isTask(unit.text, lang) || (unit.bullet && kindOf(unit.text, lang) !== "other");
    if (!looksLikeTask) {
      if (steps.length) steps[steps.length - 1].notes.push(unit.text);
      else context.push(unit.text);
      continue;
    }
    for (const part of splitCompound(unit.text, lang)) {
      const kind = kindOf(part, lang);
      if (part.length < 3) continue;
      steps.push({
        id: newId(),
        text: part,
        kind,
        minutes: estimateMinutes(part, kind),
        deadline: findDeadline(part, lang),
        notes: [],
        done: false,
      });
    }
  }

  // Nothing looked like an instruction: still give the student something to start with.
  if (!steps.length && context.length) {
    for (const c of context.splice(0)) {
      const kind = kindOf(c, lang);
      steps.push({ id: newId(), text: cleanStep(c), kind, minutes: estimateMinutes(c, kind), deadline: findDeadline(c, lang), notes: [], done: false });
    }
  }

  const deadline = findDeadline(text, lang);
  return {
    lang,
    steps,
    context,
    deadline,
    materials: findMaterials(text, lang),
    totalMinutes: steps.reduce((sum, s) => sum + s.minutes, 0),
  };
}

// ------------------------------------------------------------------ "I'm stuck"

/**
 * Break one step into tiny actions. Lists inside the step ("a, b and c") become one action each;
 * otherwise a short, kind-specific starter sequence is used (templates come from i18n).
 */
export function microSteps(step, templates) {
  const listMatch = step.text.match(/:\s*(.+)$/);
  const listText = listMatch ? listMatch[1] : null;
  if (listText) {
    const items = listText.split(/\s*(?:,|;|\band\b|\bи\b|\bжәне\b)\s*/i).map((s) => s.replace(/[.]$/, "").trim()).filter((s) => s.length > 1);
    if (items.length >= 2) return items.map((i) => cleanStep(i));
  }
  const seq = templates[step.kind] || templates.other;
  return seq.slice();
}
