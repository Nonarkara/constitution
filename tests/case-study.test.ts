import assert from "node:assert/strict";
import { test } from "node:test";
import corpus from "../data/constitution.json" with { type: "json" };
import { caseClauses } from "../lib/case-study-sources.ts";
import { caseForSections, caseStudies } from "../lib/case-study.ts";
import { nextReviewAt, nextStage, parseCaseProgress, type Response } from "../lib/case-study-progress.ts";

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
  assert.equal(caseForSections([133, 131])?.id, "sponsors");
  assert.equal(caseForSections([133, 256])?.id, "signatures");
  assert.equal(caseForSections([212])?.id, "court");
  assert.equal(caseForSections([27]), undefined);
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
