import type { Progress, Question } from "./learning.ts";
import type { UserAnnotations } from "./annotations.ts";
import outlineData from "../data/outline.json" with { type: "json" };
import { fisherYates } from "./shuffle.ts";

const chapters = outlineData.chapters;

export type ChapterAnalysis = {
  chapter: number;
  title: { th: string; en: string; zh: string };
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  errorCount: number;
  accuracy: number;
  priorityScore: number; // Higher means user needs more work here
};

export type UserLearningProfile = {
  weakestChapters: number[];
  annotatedSectionsCount: number;
  recommendation: {
    th: string;
    en: string;
    zh: string;
  };
};

// No exam-frequency weights. Without a verified past-paper corpus per exam
// type they would be invented (context.md), and the corpora the site actually
// has cannot produce them: data/pokklong/questions.json is organised by the
// twelve administrative STEPS, not by constitution chapter, and
// data/exam-topics.json covers 8 of the 16 chapters and is topical rather
// than a frequency-verified paper set. Priority therefore comes only from the
// learner's own answers.
export function analyzeUserLearning(
  questions: Pick<Question, "id" | "chapter">[],
  progress: Progress,
  annotations: UserAnnotations,
): UserLearningProfile {
  const chapterStats: Record<
    number,
    { total: number; answered: number; correct: number; errors: number }
  > = {};

  for (const c of chapters) {
    chapterStats[c.number] = { total: 0, answered: 0, correct: 0, errors: 0 };
  }

  for (const q of questions) {
    const stats = chapterStats[q.chapter];
    if (!stats) continue;
    stats.total += 1;

    const record = progress.questions[q.id];
    if (record) {
      stats.answered += 1;
      if (record.correct) {
        stats.correct += 1;
      } else {
        stats.errors += 1;
      }
    }
  }

  const analysis: ChapterAnalysis[] = chapters.map((c) => {
    const stats = chapterStats[c.number];
    const accuracy =
      stats.answered > 0 ? Math.round((stats.correct / stats.answered) * 100) : 0;
    // Priority score: higher when accuracy is low or errors are high.
    const errorWeight = stats.errors * 2.5;
    const unmasteredWeight = (stats.total - stats.correct) * 1.2;
    const priorityScore = errorWeight + unmasteredWeight;

    return {
      chapter: c.number,
      title: c.title,
      totalQuestions: stats.total,
      answeredCount: stats.answered,
      correctCount: stats.correct,
      errorCount: stats.errors,
      accuracy,
      priorityScore,
    };
  });

  // Sort by priorityScore descending
  analysis.sort((a, b) => b.priorityScore - a.priorityScore);

  const answeredTotal = analysis.reduce((sum, row) => sum + row.answeredCount, 0);
  // An empty profile has no errors to explain. Naming the largest chapter
  // (Parliament) would be a guess, not an insight.
  const weakestChapters =
    answeredTotal === 0
      ? []
      : analysis
          .filter((row) => row.errorCount > 0)
          .sort((a, b) => b.errorCount - a.errorCount || b.priorityScore - a.priorityScore)
          .slice(0, 3)
          .map((row) => row.chapter);

  const annotatedSectionsCount = Object.keys(annotations).length;

  // Build adaptive recommendations in 3 languages
  let recTh = "เริ่มจากตรงไหนก็ได้ หมวดที่ตอบพลาดจะขึ้นมาให้เลือกตรงนี้";
  let recEn = "Start anywhere. Chapters where you miss a question will appear here.";
  let recZh = "从哪里开始都可以。答错过的章节会出现在这里。";

  if (weakestChapters.length > 0) {
    const topWeak = analysis.find((row) => row.chapter === weakestChapters[0])!;
    const topChapterTitle = topWeak.title.th;
    recTh = `ตอบพลาดมากที่สุดใน "${topChapterTitle}"${topWeak.chapter === 17 ? "" : ` (หมวด ${topWeak.chapter})`} ลองกลับไปทวนอีกรอบ`;
    recEn = `You have missed the most in ${topWeak.chapter === 17 ? topWeak.title.en : `Chapter ${topWeak.chapter} (${topWeak.title.en})`}.`;
    recZh = `你在${topWeak.chapter === 17 ? topWeak.title.zh : `第${topWeak.chapter}章（${topWeak.title.zh}）`}答错最多，可以再复习一遍。`;
  }

  if (annotatedSectionsCount > 0) {
    recTh += ` มี ${annotatedSectionsCount} มาตราที่คุณจดโน้ตไว้ เปิดทวนในการ์ดความจำได้`;
    recEn += ` Your notes on ${annotatedSectionsCount} ${annotatedSectionsCount === 1 ? "section" : "sections"} are in your flashcards too.`;
    recZh += ` 你做过笔记的${annotatedSectionsCount}条条文，也可以用闪卡复习。`;
  }

  return {
    weakestChapters,
    annotatedSectionsCount,
    recommendation: {
      th: recTh,
      en: recEn,
      zh: recZh,
    },
  };
}

export function buildPracticeQueue(
  allQuestions: Question[],
  progress: Progress,
  mode: "competition" | "weak" | "sprint" | "real-life" | "endless" | "chapter",
  chapterNum?: number
): Question[] {
  if (mode === "chapter" && chapterNum) {
    return allQuestions.filter((q) => q.chapter === chapterNum);
  }

  if (mode === "competition") {
    // Priority to comp-* and constitutional court / procedure questions
    const compList = allQuestions.filter((q) => q.id.startsWith("comp-"));
    const related = allQuestions.filter(
      (q) => !q.id.startsWith("comp-") && (q.chapter === 11 || q.chapter === 8 || q.chapter === 15)
    );
    const shuffledRelated = fisherYates(related);
    return [...compList, ...shuffledRelated].slice(0, 30);
  }

  if (mode === "weak") {
    // Questions answered with errors first, then unmastered questions from weakest chapters
    const errorQuestions: Question[] = [];
    const unmastered: Question[] = [];
    for (const q of allQuestions) {
      const rec = progress.questions[q.id];
      if (rec && !rec.correct) {
        errorQuestions.push(q);
      } else if (!rec) {
        unmastered.push(q);
      }
    }
    const combined = [...errorQuestions, ...fisherYates(unmastered)];
    return combined.slice(0, 20);
  }

  if (mode === "real-life") {
    // Chapters 3 (Rights), 5 (Duties of State), and sections on citizen standing
    const scenarioSections = new Set([25, 26, 27, 28, 29, 32, 33, 34, 41, 42, 43, 47, 50, 51, 54, 59, 212, 213]);
    const matches = allQuestions.filter((q) => q.sections.some((s) => scenarioSections.has(s)));
    return fisherYates(matches).slice(0, 20);
  }

  if (mode === "sprint") {
    return fisherYates(allQuestions).slice(0, 10);
  }

  // Endless / all
  return fisherYates(allQuestions);
}

