import assert from "node:assert/strict";
import { test } from "node:test";
import corpus from "../data/constitution.json" with { type: "json" };
import { caseClauses } from "../lib/case-study-sources.ts";
import { caseForQuestion, caseStudies } from "../lib/case-study.ts";
import { caseOptionOrder, nextReviewAt, nextStage, parseCaseProgress, scheduledCases, type Response } from "../lib/case-study-progress.ts";

import bank from "../data/questions.json" with { type: "json" };
import { comparisonQuestions } from "../lib/case-comparison.ts";
import { defaultProgress } from "../lib/learning.ts";
import { dueStudyItems } from "../lib/review-queue.ts";

const start = 1_800_000_000_000;
const day = 86_400_000;
const answer = (answeredAt: number, reason: number | null = null): Response =>
  ({ choice: 1, reason, answeredAt, elapsedMs: 1200 });

test("the pilot moves from two committed examples to separate day 2 and 7 cases", () => {
  const first = answer(start - 5000);
  const changed = answer(start);
  const round = { first, changed };
  assert.equal(nextStage({}, start), "first");
  assert.equal(nextStage({ first }, start), "changed");
  assert.deepEqual(parseCaseProgress(JSON.stringify(round)), round);
  assert.equal(nextStage(round, start + 2 * day - 1), "waiting");
  assert.equal(nextStage(round, start + 2 * day), "day2");
  const reviewed = { ...round, day2: answer(start + 2 * day, 0) };
  assert.equal(nextStage(reviewed, start + 2 * day), "waiting");
  assert.equal(nextReviewAt(reviewed), start + 7 * day);
  assert.equal(nextStage(reviewed, start + 7 * day), "day7");
  assert.equal(nextStage(round, start + 7 * day), "day7");
  const final = { ...reviewed, day7: answer(start + 7 * day, 1) };
  assert.deepEqual(parseCaseProgress(JSON.stringify(final)), final);
  assert.equal(nextStage(final, start + 8 * day), "done");
});

test("comparison starts the same review clock and keeps a missed return missing", () => {
  const comparison = { comparisonAt: start, day7: answer(start + 7 * day, 0) };
  assert.deepEqual(parseCaseProgress(JSON.stringify(comparison)), comparison);
  assert.equal(nextStage(comparison, start + 7 * day), "done");
  assert.equal(nextStage({ comparisonAt: start }, start + 2 * day), "day2");
});

test("premature, unreasoned and unreadable responses do not become completed pilot steps", () => {
  assert.deepEqual(parseCaseProgress("unreadable"), {});
  assert.deepEqual(parseCaseProgress(JSON.stringify({ changed: answer(start) })), {});
  assert.deepEqual(parseCaseProgress(JSON.stringify({
    comparisonAt: start, day2: answer(start + day, 0), day7: answer(start + 7 * day),
  })), { comparisonAt: start });
});

test("the cases and both unseen probes carry distinct trilingual questions and matching sources", () => {
  assert.equal(caseForQuestion("s131-a")?.id, "sponsors");
  assert.equal(caseForQuestion("civic-11")?.id, "signatures");
  assert.equal(caseForQuestion("c11-05")?.id, "court");
  assert.equal(caseForQuestion("comp-14"), undefined);
  for (const item of caseStudies) {
    for (const clause of caseClauses(item.sections)) {
      assert.ok(corpus.sections[clause.section - 1].th.includes(clause.excerpt));
      assert.match(clause.url, /^https:\/\/www\.senate\.go\.th\/.*#page=\d+$/);
    }
    for (const lang of ["th", "en", "zh"] as const) {
      assert.equal(new Set([...item.lesson, ...item.probes].map(prompt => prompt.text[lang])).size, 4);
    }
  }
});

test("day two is urgent, chronological, and becomes a missed visit at day seven", () => {
  const get = (id: typeof caseStudies[number]["id"]) => ({
    comparisonAt: id === "signatures" ? start - 7 * day : id === "court" ? start - 3 * day : start - 4 * day,
  });
  assert.deepEqual(scheduledCases(start, get).due.map(({ item, stage }) => [item.id, stage]),
    [["sponsors", "day2"], ["court", "day2"], ["signatures", "day7"]]);
  assert.deepEqual(parseCaseProgress(JSON.stringify({
    first: answer(start), changed: answer(start - 1),
  })), { first: answer(start) });
  assert.equal(nextReviewAt({ comparisonAt: start, day7: answer(start + 7 * day, 0) }), undefined);
});

test("all four delayed option positions can vary independently", () => {
  const positions = Array.from({ length: 16 }, (_, seed) => (["day2", "day7"] as const).flatMap(day =>
    (["decision", "reason"] as const).map(field => caseOptionOrder(seed, day, field)[0]),
  ).join(""));
  assert.equal(new Set(positions).size, 16);
  assert.deepEqual(parseCaseProgress(JSON.stringify({ orderBits: 13 })), { orderBits: 13 });
});

test("comparison sets cover each distinction deterministically without mapping unrelated Senate votes", () => {
  for (const item of caseStudies) {
    const questions = comparisonQuestions(item.id, bank);
    assert.equal(questions.length, 2);
    assert.deepEqual(questions, comparisonQuestions(item.id, bank));
    assert.ok(questions.every(q => q.sections.some(section => (item.sections as readonly number[]).includes(section))));
  }
  assert.equal(caseForQuestion("comp-14"), undefined);
});

test("ordinary review counts generated drills, even when no bank question is due", () => {
  const progress = defaultProgress();
  for (const id of ["drill-0000", "drill-4229", "drill-4230", "drill-00000"])
    progress.questions[id] = { due: start, level: 0, correct: false };
  assert.deepEqual(dueStudyItems(bank, progress, start).map(q => q.id), ["drill-0000", "drill-4229"]);
});
