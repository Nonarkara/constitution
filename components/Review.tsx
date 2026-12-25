"use client";
import { useEffect, useState, useMemo, useRef } from "react";
import Link from "next/link";
import { questionIndex as questions } from "@/lib/outline";
import { mixedPracticeQueue } from "@/lib/shuffle";
import { prioritizedReview, attemptedCount, dueStudyItems, REVIEW_BATCH } from "@/lib/review-queue";
import { useStudy } from "./Provider";
import { chapterLabel, tr } from "@/lib/i18n";
import { enNoun } from "@/lib/grammar";
import dynamic from "next/dynamic";
const Quiz = dynamic(() => import("./Quiz").then((m) => m.Quiz));
import { analyzeUserLearning } from "@/lib/adaptive";
import { caseHref } from "@/lib/case-study";
import { scheduledCases } from "@/lib/case-study-progress";
import { useCaseClock } from "./useCaseProgress";
import { StudyArt } from "./StudyArt";

export function Review() {
  const { lang, progress, annotations, ready } = useStudy();
  const now = useCaseClock(ready);
  const [active, setActive] = useState<string[] | null>(null);
  const checkedQuery = useRef(false);
  const due = useMemo(() => dueStudyItems(questions, progress, now), [progress, now]);
  const cases = useMemo(() => {
    try { return now ? scheduledCases(now).due : []; }
    catch { return []; }
  }, [now]);

  useEffect(() => {
    if (!now || checkedQuery.current) return;
    checkedQuery.current = true;
    if (new URLSearchParams(window.location.search).get("start") === "due" && due.length) {
      setActive(due.slice(0, REVIEW_BATCH).map(q => q.id));
    }
  }, [due, now]);

  const profile = useMemo(() => {
    return analyzeUserLearning(questions, progress, annotations);
  }, [progress, annotations]);

  const annotatedQuestions = useMemo(() => {
    const annotatedSecs = new Set(Object.keys(annotations).map(Number));
    return questions.filter((q) => q.sections.some((s) => annotatedSecs.has(s)));
  }, [annotations]);

  const weakQuestions = useMemo(() => {
    const weakChs = new Set(profile.weakestChapters);
    return questions.filter((q) => weakChs.has(q.chapter));
  }, [profile.weakestChapters]);

  if (active) return <Quiz ids={active} onExit={() => setActive(null)} />;
  const batch = Math.min(due.length, REVIEW_BATCH);
  const studied = attemptedCount(questions, progress);
  return (
    <>
      <div className="intro-copy">
        <StudyArt scene="review" />
        <div className="intro-text">
          <h1>
            {tr(
              lang,
              "จำได้ดีขึ้น\nเมื่อกลับมาอีกครั้ง",
              "Return to what\nyou’ve learned.",
              "复习巩固",
          )}
          </h1>
        </div>
      </div>

      {cases.length > 0 && <ul className="due-case-list">
        {cases.map(({ item, stage }, index) => (
          <li key={item.id}>
            <Link href={caseHref(item.id)} className={index === 0 ? "primary" : undefined}>
              {tr(lang, `วันที่ ${stage === "day2" ? 2 : 7}`, `Day ${stage === "day2" ? 2 : 7}`, `第${stage === "day2" ? 2 : 7}天`)} · {item.title[lang]} →
            </Link>
          </li>
        ))}
      </ul>}
      <div className="review-primary-actions">
        {batch > 0 && <>
          <button className={cases.length ? undefined : "primary"} onClick={() => setActive(due.slice(0, batch).map(q => q.id))}>
            {tr(lang, `ทบทวน ${batch} ข้อ`, `Review ${batch} ${batch === 1 ? "question" : "questions"}`, `复习 ${batch} 道题`)} →
          </button>
          {due.length > batch && <span className="micro">{tr(lang, `ถึงเวลาทั้งหมด ${due.length} ข้อ`, `${due.length} due in total`, `共有 ${due.length} 道到期题`)}</span>}
        </>}
        {!batch && !cases.length && now > 0 && <p className="review-count-none">
          {tr(lang, "ยังไม่มีข้อถึงเวลาทบทวน", "Nothing is due yet.", "目前没有到期的复习题。")}
        </p>}
        <Link href="/flashcards/" className={batch || cases.length ? "button" : "button primary"}>{tr(lang, "เปิดการ์ดความจำ", "Open flashcards", "打开记忆闪卡")} →</Link>
      </div>
      <p className="micro">{tr(lang,
        "ข้อที่ตอบผิดถึงเวลาทบทวนอีกครั้งใน 10 นาที",
        "Missed questions are due again in 10 minutes.",
        "答错的题会在10分钟后到期。")}</p>

      {/* Adaptive Personalized Study Session */}
      <div className="note" style={{ marginTop: "24px" }}>
        <h2>
          {tr(
            lang,
            "หรือเลือกเรื่องที่อยากฝึก",
            "Or choose what to practise",
            "或选择想练的内容",
          )}
        </h2>
        <p className="micro">{profile.recommendation[lang]}</p>

        <div className="flow-tabs" style={{ marginTop: "14px" }}>
          {annotatedQuestions.length > 0 && (
            <button
              onClick={() => {
                setActive(prioritizedReview(annotatedQuestions, progress, now, REVIEW_BATCH).map(q => q.id));
              }}
            >
              {tr(lang, "มาตราที่จดโน้ตไว้", "Sections I took notes on", "我做过笔记的条文")}
            </button>
          )}

          {weakQuestions.length > 0 && (
            <button
              onClick={() => {
                setActive(prioritizedReview(weakQuestions, progress, now, REVIEW_BATCH).map(q => q.id));
              }}
            >
              {tr(lang, "ข้อที่ตอบพลาดใน", "Missed questions: ", "错题：")}{profile.weakestChapters.map((c) => chapterLabel(lang, c)).join(", ")}
            </button>
          )}

          <button
            onClick={() => {
              setActive(mixedPracticeQueue(questions, REVIEW_BATCH).map(q => q.id));
            }}
          >
            {tr(lang, `สุ่ม ${REVIEW_BATCH} ข้อจากทุกหมวด`, `${REVIEW_BATCH} questions from any chapter`, `从各章随机抽${REVIEW_BATCH}题`)}
          </button>
        </div>
      </div>

      <p className="micro">
        {studied === 0 ? tr(lang,
          "ข้อที่ตอบถูกจะกลับมาให้ทวนในอีก 1, 3, 7 และ 14 วัน",
          "Questions you get right come back after 1, 3, 7 and 14 days.",
          "答对的题会在1、3、7、14天后再次出现。") : tr(
          lang,
          `เคยฝึก ${studied} ข้อ • มีบันทึกช่วยจำ ${Object.keys(annotations).length} มาตรา • ทบทวนหลังตอบถูกที่ 1, 3, 7 และ 14 วัน`,
          `You’ve tried ${studied} questions · ${enNoun(Object.keys(annotations).length, "annotated section", "annotated sections")} · Correct answers return after 1, 3, 7 and 14 days`,
          `已练习${studied}题 · 已做笔记${Object.keys(annotations).length}条 · 答对后按1、3、7、14天间隔复习`,
        )}
      </p>
    </>
  );
}
