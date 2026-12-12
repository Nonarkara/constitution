import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preparePracticeQuestion, practiceSessionScore } from "../lib/practice-session.ts";
import { createBackup, parseBackup } from "../lib/backup.ts";
import { persistImport } from "../lib/import-storage.ts";
import { emptyMarks } from "../lib/marks.ts";
import vm from "node:vm";
import ts from "typescript";
const adaptiveModule = { exports: {} as { buildPracticeQueue: (bank: any[], progress: ReturnType<typeof defaultProgress>, mode: "weak") => any[] } };
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../lib/adaptive.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  module: adaptiveModule, exports: adaptiveModule.exports,
  require: (name: string) => {
    if (name === "./outline" || name === "../data/outline.json") {
      const data = JSON.parse(readFileSync(new URL("../data/outline.json", import.meta.url), "utf8"));
      return { default: data, ...data };
    }
    if (name === "./shuffle.ts" || name === "./shuffle") {
      return { fisherYates: (items: unknown[]) => items.slice() };
    }
    throw Error(name);
  },
});
const { buildPracticeQueue } = adaptiveModule.exports;
import { defaultProgress } from "../lib/learning.ts";
const bank = JSON.parse(readFileSync(new URL("../data/questions.json", import.meta.url), "utf8"));

test("every competition answer remains correct in all languages after shuffling and its position varies", () => {
  const originals = bank.filter((q: {id: string}) => q.id.startsWith("comp-"));
  assert.equal(originals.length, 30);
  for (const original of originals) {
    const before = JSON.stringify(original), positions = new Set<number>();
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) {
      const draws = [(a + 0.1) / 4, (b + 0.1) / 3, (c + 0.1) / 2];
      const presented = preparePracticeQuestion(original, () => draws.shift()!);
      assert.equal(presented.id, original.id);
      for (const lang of ["th", "en", "zh"])
        assert.equal(presented.choices[presented.answer][lang], original.choices[original.answer][lang]);
      positions.add(presented.answer);
    }
    assert.equal(positions.size, 4);
    assert.equal(JSON.stringify(original), before);
  }
});

test("arena accuracy includes the just-submitted answer and never counts an unknown question", () => {
  const queue = [{id:"first",answer:2},{id:"second",answer:1}];
  assert.deepEqual(practiceSessionScore(queue, {}), {correct:0,answered:0,percentage:0});
  assert.deepEqual(practiceSessionScore(queue, {first:2}), {correct:1,answered:1,percentage:100});
  assert.deepEqual(practiceSessionScore(queue, {first:2,second:1}), {correct:2,answered:2,percentage:100});
  assert.deepEqual(practiceSessionScore(queue, {first:0,second:1,unknown:1}), {correct:1,answered:2,percentage:50});
});

test("fully mastered weak mode has no repair queue", () => {
  const progress = defaultProgress();
  for (const q of bank) progress.questions[q.id] = {correct:true,level:1,due:0};
  assert.equal(buildPracticeQueue(bank, progress, "weak").length, 0);
});

test("mixed practice restores question order, option order, score and an unsubmitted choice", async () => {
  const { encodeMixedRound, parseMixedRound } = await import("../lib/practice-session.ts");
  const { MIXED_DRILLS } = await import("../lib/mixed.ts");
  const originals = [bank[0], MIXED_DRILLS[0]];
  const queue = originals.map((q) => preparePracticeQuestion(q, () => 0));
  const answers = { [queue[0].id]: queue[0].answer };
  const raw = encodeMixedRound(originals, queue, 1, answers, 2);
  assert.deepEqual(parseMixedRound(raw, originals), { queue, index: 1, answers, selected: 2 });
  assert.equal(parseMixedRound(raw, [{ ...bank[0], answer: 1 - bank[0].answer }, MIXED_DRILLS[0]]), null);
  const corrupted = JSON.parse(raw);
  corrupted.order[0][1] = [0, 0, 0, 0];
  assert.equal(parseMixedRound(JSON.stringify(corrupted), originals), null);
});

test("backup transfers an unfinished mixed round, and older files preserve an existing round", async () => {
  const { encodeMixedRound, MIXED_CHECKPOINT, parseMixedRound } = await import("../lib/practice-session.ts");
  const { MIXED_DRILLS } = await import("../lib/mixed.ts");
  const originals = [bank[0], MIXED_DRILLS[0]];
  const queue = originals.map((q) => preparePracticeQuestion(q, () => 0));
  const answers = { [queue[0].id]: queue[0].answer };
  const mixed = encodeMixedRound(originals, queue, 1, answers, 2);
  const backup = createBackup(defaultProgress(), emptyMarks(), {}, null, {}, { mixed });
  const allowed = new Set<string>(originals.map(q => q.id));
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
  const imported = parseBackup(JSON.parse(JSON.stringify(backup)), allowed);
  assert.ok(imported);
  persistImport(storage, imported);
  assert.deepEqual(parseMixedRound(storage.getItem(MIXED_CHECKPOINT)!, originals), { queue, index: 1, answers, selected: 2 });

  const oldBackup = parseBackup({ ...backup, version: 5, mixed: undefined }, allowed);
  assert.ok(oldBackup);
  persistImport(storage, oldBackup);
  assert.equal(storage.getItem(MIXED_CHECKPOINT), mixed);

  const empty = parseBackup({ ...backup, mixed: null }, allowed);
  assert.ok(empty);
  persistImport(storage, empty);
  assert.equal(storage.getItem(MIXED_CHECKPOINT), null);
  assert.equal(parseBackup({ ...backup, mixed: {} }, allowed), null);
  assert.equal(parseBackup({ ...backup, mixed: "x".repeat(100_001) }, allowed), null);
});

test("a section round retains submitted feedback and generated choices while the learner checks the source", async () => {
  const { encodeMixedRound } = await import("../lib/practice-session.ts");
  const { restoreSectionRound } = await import("../lib/mixed.ts");
  const { makeDrill } = await import("../lib/drills.ts");
  const originals = [bank.find((q: { sections: number[] }) => q.sections.includes(256)), makeDrill(18)];
  const queue = originals.map((q) => preparePracticeQuestion(q, () => 0));
  const selected = (queue[1].answer + 1) % queue[1].choices.length;
  const answers = { [queue[0].id]: queue[0].answer, [queue[1].id]: selected };
  const raw = encodeMixedRound(originals, queue, 1, answers, selected);
  const round = restoreSectionRound(raw, bank, 256);
  assert.ok(round);
  assert.equal(round.index, 1);
  assert.equal(round.selected, selected);
  assert.deepEqual(round.answers, answers);
  assert.deepEqual(round.queue, queue);
  assert.equal(encodeMixedRound(round.originals, round.queue, round.index, round.answers, round.selected), raw);
  assert.equal(restoreSectionRound(raw, bank, 1), null);
});
