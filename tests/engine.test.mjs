import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPlan, detectLang, splitSentences, splitCompound, isTask, kindOf,
  findDeadline, estimateMinutes, findMaterials, microSteps,
} from "../js/engine.js";
import { STRINGS } from "../js/i18n.js";

const EN = `History homework, due Friday.
Read pages 45-52 in your textbook and answer questions 1-4 on page 53. Then write a 150-word summary of the main causes of the war. Remember to bring your notebook. Submit the summary on Google Classroom by Thursday at 8 pm. This counts for 10% of your grade.`;
const RU = STRINGS.ru.exampleText;
const KK = STRINGS.kk.exampleText;

test("detects the language of the assignment", () => {
  assert.equal(detectLang(EN), "en");
  assert.equal(detectLang(RU), "ru");
  assert.equal(detectLang(KK), "kk");
});

test("keeps abbreviations and decimals inside one sentence", () => {
  const units = splitSentences("Read p. 45 and e.g. the table. Solve 3.5 + 2. Done!");
  assert.deepEqual(units.map((u) => u.text), ["Read p. 45 and e.g. the table.", "Solve 3.5 + 2.", "Done!"]);
});

test("numbered and bulleted lines become separate units", () => {
  const units = splitSentences("1. Read chapter 2\n- Write notes\n• Bring a pen");
  assert.equal(units.length, 3);
  assert.ok(units.every((u) => u.bullet));
});

test("English plan: compound sentence split, notes kept, materials pulled out", () => {
  const p = buildPlan(EN);
  assert.deepEqual(p.steps.map((s) => s.text), [
    "Read pages 45-52 in your textbook.",
    "Answer questions 1-4 on page 53.",
    "Write a 150-word summary of the main causes of the war.",
    "Submit the summary on Google Classroom by Thursday at 8 pm.",
  ]);
  assert.deepEqual(p.steps.map((s) => s.kind), ["read", "write", "write", "submit"]);
  assert.deepEqual(p.materials, ["your notebook"]);
  assert.deepEqual(p.context, ["History homework, due Friday."]);
  assert.equal(p.deadline, "Friday");
  assert.equal(p.steps[3].deadline, "by Thursday at 8 pm");
  assert.deepEqual(p.steps[3].notes, ["This counts for 10% of your grade."]);
});

test("Russian plan: infinitives, verbs in the middle, split at 'и'", () => {
  const p = buildPlan(RU);
  assert.equal(p.lang, "ru");
  assert.deepEqual(p.steps.map((s) => s.text), [
    "Прочитать параграф 12 (стр. 40-46).",
    "Ответить письменно на вопросы 1-3 после параграфа.",
    "Нарисовать схему строения клетки.",
    "Подписать органоиды.",
    "Работу сдать в четверг.",
  ]);
  assert.equal(p.steps[4].kind, "submit");
  assert.equal(p.steps[4].deadline, "в четверг");
  assert.deepEqual(p.materials, ["цветные карандаши"]);
});

test("Kazakh plan: verb at the end, split at 'және' and 'содан кейін'", () => {
  const p = buildPlan(KK);
  assert.equal(p.lang, "kk");
  assert.deepEqual(p.steps.map((s) => s.text), [
    "Оқулықтың 30-35 бетін оқыңдар.",
    "5 сұраққа жауап беріңдер.",
    "100 сөзден тұратын эссе жазыңдар.",
  ]);
  assert.deepEqual(p.steps.map((s) => s.kind), ["read", "write", "write"]);
  assert.equal(p.deadline, "20 желтоқсанға дейін");
  assert.deepEqual(p.materials, ["Дәптерді"]);
});

test("Kazakh nouns like 'тапсырма' are not mistaken for verbs", () => {
  assert.equal(isTask("Үй тапсырмасы: 20 желтоқсанға дейін.", "kk"), false);
});

test("statements are not tasks, instructions are", () => {
  assert.equal(isTask("This counts for 10% of your grade.", "en"), false);
  assert.equal(isTask("You need to finish the worksheet.", "en"), true);
  assert.equal(isTask("Please read chapter 3.", "en"), true);
  assert.equal(isTask("Нужно выучить стихотворение.", "ru"), true);
});

test("splits only where both sides are instructions", () => {
  assert.deepEqual(splitCompound("Read the poem and answer the questions.", "en"), ["Read the poem.", "Answer the questions."]);
  assert.deepEqual(splitCompound("Compare cats and dogs.", "en"), ["Compare cats and dogs."]);
  assert.deepEqual(splitCompound("Прочитать текст и ответить на вопросы.", "ru"), ["Прочитать текст.", "Ответить на вопросы."]);
  assert.deepEqual(splitCompound("Сравнить кошек и собак.", "ru"), ["Сравнить кошек и собак."]);
});

test("time estimates follow the size of the work", () => {
  assert.equal(estimateMinutes("Read pages 10-19", "read"), 30);
  assert.equal(estimateMinutes("Solve problems 1-6", "solve"), 30);
  assert.equal(estimateMinutes("Answer 5 questions", "write"), 15);
  assert.equal(estimateMinutes("Write a 300-word essay", "write"), 30);
  assert.equal(estimateMinutes("Submit it", "submit"), 5);
  assert.ok(estimateMinutes("Read pages 1-500", "read") <= 120, "estimates are capped");
});

test("deadlines in three languages, but page ranges are not dates", () => {
  assert.equal(findDeadline("Hand it in by next Monday.", "en"), "by next Monday");
  assert.equal(findDeadline("Due Dec 20.", "en"), "Dec 20");
  assert.equal(findDeadline("Сдать до 20 декабря.", "ru"), "до 20 декабря");
  assert.equal(findDeadline("Ертең әкеліңдер.", "kk"), "Ертең");
  assert.equal(findDeadline("Read p. 12.5 today", "en"), "today");
  assert.equal(findDeadline("Read pages 12.14", "en"), null);
});

test("materials in English and Russian", () => {
  assert.deepEqual(findMaterials("Bring a ruler and a pencil.", "en"), ["a ruler and a pencil"]);
  assert.deepEqual(findMaterials("Возьмите калькулятор.", "ru"), ["калькулятор"]);
});

test("'I'm stuck' uses the list inside a step, else kind templates", () => {
  const list = microSteps({ text: "Pack your bag: pencil, ruler and eraser.", kind: "make" }, STRINGS.en.stuckTemplates);
  assert.deepEqual(list, ["Pencil.", "Ruler.", "Eraser."]);
  const write = microSteps({ text: "Write an essay.", kind: "write" }, STRINGS.en.stuckTemplates);
  assert.equal(write[0], STRINGS.en.stuckTemplates.write[0]);
});

test("empty or non-instruction text still gives something to start with", () => {
  const p = buildPlan("Essay about my summer.");
  assert.equal(p.steps.length, 1);
  assert.equal(buildPlan("").steps.length, 0);
  assert.equal(kindOf("Essay about my summer.", "en"), "other");
});

test("every language has the same interface keys", () => {
  const keys = (o, prefix = "") => Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]);
  const en = keys(STRINGS.en).sort();
  assert.deepEqual(keys(STRINGS.ru).sort(), en);
  assert.deepEqual(keys(STRINGS.kk).sort(), en);
});
