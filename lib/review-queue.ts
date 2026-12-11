import { dueQuestions, type Progress } from "./learning.ts";
import { drillIndex } from "./drills.ts";
export const REVIEW_BATCH = 8;

export function dueStudyItems(questions: readonly { id: string }[], progress: Progress, now: number) {
  const drills = Object.keys(progress.questions).filter(id => drillIndex(id) !== undefined);
  return dueQuestions([...questions, ...drills.map(id => ({ id }))], progress, now);
}

export function prioritizedReview<T extends { id: string }>(
  items: T[],
  progress: Progress,
  now: number,
  count: number,
): T[] {
  const rank = (id: string) => {
    const q = progress.questions[id];
    return q ? (q.due <= now ? 0 : !q.correct ? 1 : 3) : 2;
  };
  return [...items]
    .sort(
      (a, b) =>
        rank(a.id) - rank(b.id) ||
        (progress.questions[a.id]?.due ?? 0) -
          (progress.questions[b.id]?.due ?? 0),
    )
    .slice(0, count);
}

export function attemptedCount(items: { id: string }[], progress: Progress): number {
  return items.filter(item => Boolean(progress.questions[item.id])).length;
}
