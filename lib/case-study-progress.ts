import { caseStudies, type CaseId } from "./case-study.ts";

export const CASE_PROGRESS_PREFIX = "constitution-case-study-v1-";
export const CASE_PROGRESS_EVENT = "constitution-case-study-change";
const DAY = 86_400_000;

export type Stage = "first" | "changed" | "day2" | "day7";
export type Response = {
  choice: number;
  reason: number | null;
  answeredAt: number;
  elapsedMs: number;
};
export type CaseProgress = {
  comparisonAt?: number;
  orderBits?: number;
} & Partial<Record<Stage, Response>>;

const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 8e14;
const isChoice = (value: unknown): value is number => value === 0 || value === 1;

export function parseCaseProgress(raw: string | null): CaseProgress {
  try {
    if (!raw) return {};
    const source = JSON.parse(raw);
    const record: CaseProgress = {};
    if (Number.isInteger(source.orderBits) && source.orderBits >= 0 && source.orderBits < 16) record.orderBits = source.orderBits;
    if (isTime(source.comparisonAt)) record.comparisonAt = source.comparisonAt;
    for (const stage of ["first", "changed", "day2", "day7"] as const) {
      const answer = source[stage];
      if (!answer || !isChoice(answer.choice) || !isTime(answer.answeredAt) || !isTime(answer.elapsedMs)) continue;
      const delayed = stage === "day2" || stage === "day7";
      if (delayed ? !isChoice(answer.reason) : answer.reason !== null) continue;
      if ((stage === "changed" && record.first && answer.answeredAt < record.first.answeredAt) || nextStage(record, answer.answeredAt) !== stage) continue;
      record[stage] = {
        choice: answer.choice,
        reason: answer.reason,
        answeredAt: answer.answeredAt,
        elapsedMs: answer.elapsedMs,
      };
    }
    return record;
  } catch {
    return {};
  }
}

export function reviewStart(record: CaseProgress) {
  return record.comparisonAt ?? record.changed?.answeredAt;
}

export function nextStage(record: CaseProgress, now: number): Stage | "waiting" | "done" {
  const start = reviewStart(record);
  if (start === undefined) return record.first ? "changed" : "first";
  if (record.day7) return "done";
  if (now >= start + 7 * DAY) return "day7";
  if (now >= start + 2 * DAY && !record.day2) return "day2";
  return "waiting";
}

export function nextReviewAt(record: CaseProgress) {
  const start = reviewStart(record);
  return start === undefined || record.day7 ? undefined : start + (record.day2 ? 7 : 2) * DAY;
}

export function readCaseProgress(id: CaseId): CaseProgress {
  return parseCaseProgress(localStorage.getItem(CASE_PROGRESS_PREFIX + id));
}

/** Due day-two probes expire when day seven opens. List those first. */
export function scheduledCases(now: number, read = readCaseProgress) {
  const due = [];
  const unfinished = [];
  for (const item of caseStudies) {
    const record = read(item.id);
    const stage = nextStage(record, now);
    if (stage === "day2" || stage === "day7") {
      const start = reviewStart(record)!;
      due.push({ item, stage, opens: start + (stage === "day2" ? 2 : 7) * DAY });
    } else if (stage === "changed") {
      unfinished.push(item);
    }
  }
  due.sort((a, b) => Number(a.stage === "day7") - Number(b.stage === "day7") || a.opens - b.opens);
  return { due, unfinished };
}

export function caseOptionOrder(bits: number, stage: "day2" | "day7", field: "decision" | "reason") {
  const bit = (stage === "day7" ? 2 : 0) + (field === "reason" ? 1 : 0);
  return bits & (1 << bit) ? [1, 0] : [0, 1];
}

export async function updateCaseProgress(id: CaseId, update: (current: CaseProgress) => CaseProgress) {
  const key = CASE_PROGRESS_PREFIX + id;
  const write = () => {
    const current = readCaseProgress(id);
    const record = update(current);
    if (record === current) return current;
    localStorage.setItem(key, JSON.stringify(record));
    window.dispatchEvent(new Event(CASE_PROGRESS_EVENT));
    return record;
  };
  return navigator.locks ? navigator.locks.request(key, write) : write();
}
