"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { questionIndex } from "@/lib/outline";
import { continueTarget, missCount, weakSection } from "@/lib/continue";
import { GUIDE } from "@/lib/nav";
import { guidePaths } from "@/lib/guide-path";
import { useStudy } from "./Provider";
import { sectionLabel, tr } from "@/lib/i18n";
import { knowSummary, sectionSignals } from "@/lib/knowledge";
import { RIGHT_GROUPS } from "@/lib/rights";
import { caseHref } from "@/lib/case-study";
import { scheduledCases } from "@/lib/case-study-progress";
import { useCaseClock } from "./useCaseProgress";
import { dueStudyItems, REVIEW_BATCH } from "@/lib/review-queue";
import { StudyArt } from "./StudyArt";
import { MIXED_CHECKPOINT, MIXED_RESUME_LABEL, parseMixedRound } from "@/lib/practice-session";

// Counted from the data, never typed in. These were both wrong as literals
// once: the homepage said 10 guide chapters (there are 13) and 22 civic
// rights (there are 15), while the README already had 13 right.
const GUIDE_CHAPTERS = GUIDE.length;
const RIGHTS_COUNT = RIGHT_GROUPS.reduce((n, g) => n + g.ids.length, 0);

export function Home() {
  const { lang, progress, read, annotations, marks, ready } = useStudy();
  const caseClock = useCaseClock(ready);
  const cases = useMemo(() => {
    try { return caseClock ? scheduledCases(caseClock) : undefined; }
    catch { return undefined; }
  }, [caseClock]);
  const dueCase = cases?.due[0];
  const [resumable, setResumable] = useState<{ question: number; total: number } | null>(null);
  useEffect(() => {
    if (!ready) return;
    let generation = 0;
    const refresh = async () => {
      const current = ++generation;
      try {
        const raw = localStorage.getItem(MIXED_CHECKPOINT);
        if (raw === null) {
          setResumable(null);
          return;
        }
        const [{ default: bank }, { MIXED_DRILLS }] = await Promise.all([
          import("@/data/questions.json"),
          import("@/lib/mixed"),
        ]);
        const saved = parseMixedRound(raw, [...bank, ...MIXED_DRILLS]);
        if (current === generation)
          setResumable(saved ? { question: saved.index + 1, total: saved.queue.length } : null);
      } catch {
        if (current === generation) setResumable(null);
      }
    };
    const sync = (event: StorageEvent) => {
      if (event.key === MIXED_CHECKPOINT || event.key === null) void refresh();
    };
    void refresh();
    window.addEventListener("storage", sync);
    return () => {
      generation++;
      window.removeEventListener("storage", sync);
    };
  }, [ready]);
  const plan = useMemo(() => {
    const last = Object.entries(read).sort((a, b) => b[1] - a[1])[0];
    const due = dueStudyItems(questionIndex, progress, caseClock).length;
    const weak = weakSection(questionIndex, progress);
    const target = continueTarget({
      due,
      weak,
      lastSection: last ? Number(last[0]) : null,
    });
    const misses = target.section ? missCount(questionIndex, progress, target.section) : 0;
    return { target, due, misses, lastSection: last ? Number(last[0]) : null };
  }, [progress, read, caseClock]);

  const known = useMemo(() => {
    const now = Date.now();
    return knowSummary(sectionSignals({ progress, marks, annotations, read, questions: questionIndex, now }));
  }, [progress, marks, annotations, read]);

  const notesCount = useMemo(() => Object.keys(annotations).length, [annotations]);

  const showPulse = known.met > 0 || notesCount > 0;

  const { target } = plan;
  const guide = GUIDE.find((item) => target.href.endsWith(`/${item.slug}/`)) ?? GUIDE[0];
  const guideIndex = GUIDE.indexOf(guide) + 1;
  const inProgressCase = resumable ? undefined : cases?.unfinished[0];
  const nextCase = dueCase?.item ?? inProgressCase;
  const batch = Math.min(plan.due, REVIEW_BATCH);
  const subject = nextCase ? nextCase.title[lang]
    : resumable ? tr(lang, "รอบฝึกผสม", "Mixed practice", "混合练习")
    : target.kind === "review" ? tr(lang, "ทบทวนข้อเก่า", "Review due", "到期复习")
    : target.section ? sectionLabel(lang, target.section)
    : guide.slug === "history" ? tr(lang, "ประวัติรัฐธรรมนูญ", "Thai constitutions", "宪法史")
    : guide.title[lang];

  const label = dueCase
    ? tr(lang, `ทบทวนวันที่ ${dueCase.stage === "day2" ? 2 : 7}`, `Day ${dueCase.stage === "day2" ? 2 : 7} review`, `第${dueCase.stage === "day2" ? 2 : 7}天复习`)
    : resumable || inProgressCase ? tr(lang, "ทำต่อ", "Resume", "继续")
    : target.kind === "review"
      ? tr(lang, `ทบทวน ${batch} ข้อ`, `Review ${batch} ${batch === 1 ? "question" : "questions"}`, `复习 ${batch} 道题`)
      : target.kind === "drill"
        ? tr(lang, "ฝึกมาตรานี้", "Practise this section", "练习本条")
        : tr(lang, `อ่านบทที่ ${guideIndex}`, `Read chapter ${guideIndex}`, `阅读第 ${guideIndex} 章`);
  const topic = nextCase ? tr(lang, "โจทย์ของติ๊กกี้", "Tikki’s case", "蒂基的案例")
    : resumable ? tr(lang, `ข้อ ${resumable.question} จาก ${resumable.total}`, `Question ${resumable.question} of ${resumable.total}`, `第 ${resumable.question} 题，共 ${resumable.total} 题`)
    : target.kind === "review"
      ? tr(lang, `ถึงเวลาทบทวนทั้งหมด ${plan.due} ข้อ`, `${plan.due} due in total`, `共有 ${plan.due} 道到期题`)
    : target.kind === "drill"
      ? tr(lang, `เคยตอบผิด ${plan.misses} ข้อ`, `${plan.misses} missed ${plan.misses === 1 ? "question" : "questions"}`, `答错过 ${plan.misses} 道题`)
      : guidePaths[guide.slug].question[lang];

  return (
    <div className="home-dashboard">
      <section className="home-cover">
        <div className="home-cover-art">
          <StudyArt scene="reading" />
        </div>
        <div className="home-cover-content">
          <h1 data-rank="1">{subject}</h1>
          <Link className="primary hero-cta" data-rank="2" href={nextCase ? caseHref(nextCase.id) : resumable ? "/practice/" : target.href} aria-describedby="cover-topic">
            {label}
            <span aria-hidden="true">→</span>
          </Link>
          <p className="home-cover-topic" data-rank="3" id="cover-topic">{topic}</p>
          {dueCase && <Link className="micro home-review-link" href={resumable ? "/practice/" : "/review/"}>
            {resumable ? MIXED_RESUME_LABEL[lang] : tr(lang, "ดูรายการทบทวน", "See review list", "查看复习列表")}
          </Link>}
        </div>
      </section>
      {showPulse && (
        <section className="home-pulse" aria-label={tr(lang, "สรุปการเรียนของคุณ", "Your study progress", "学习进度")}>
          {known.met > 0 && <Link className="pulse-item" href="/notes/">
            <span className="mono pulse-num">{known.met}<b>/279</b></span>
            <span className="pulse-label micro">{tr(lang, "เริ่มแล้ว", "explored", "已接触")}</span>
          </Link>}
          {notesCount > 0 && <Link className="pulse-item" href="/notes/">
            <span className="mono pulse-num">{notesCount}</span>
            <span className="pulse-label micro">{tr(lang, "โน้ต", "notes", "笔记")}</span>
          </Link>}
        </section>
      )}

      <section className="home-architecture" aria-label={tr(lang, "เส้นทางการเรียน", "Study routes", "学习路径")}>
        <div className="home-anchor">
          <h2>{tr(lang, "อ่านและจดโน้ต", "Read and annotate", "阅读与批注")}</h2>

          <div className="anchor-actions">
            {plan.lastSection && <Link href={`/section/?n=${plan.lastSection}`}>
              {tr(lang, "อ่านต่อ", "Resume reading", "继续阅读")} · {sectionLabel(lang, plan.lastSection)}
            </Link>}
            <Link href="/section/">{tr(lang, "ค้นมาตรา", "Find a section", "查找条文")}</Link>
            <Link href="/notebook/">{tr(lang, "สมุดสองหน้า", "Two-page notebook", "双页笔记")}</Link>
            <Link href="/read/">{tr(lang, "อ่านทั้งฉบับ", "Read the whole text", "阅读全文")}</Link>
          </div>
        </div>

        <div className="home-engines">
          <div className="engine-column">
            <h2>{tr(lang, "ฝึกทำข้อสอบ", "Exam practice", "备考练习")}</h2>
            <div className="engine-links">
              <Link href="/practice/">{tr(lang, "รอบฝึกผสม", "Mixed practice", "混合练习")}</Link>
              <Link href="/exam/">{tr(lang, "สอบจับเวลา 30 ชุด", "30 timed exams", "30套计时模拟卷")}</Link>
              <Link href="/along/">{tr(lang, "แนวข้อสอบนายอำเภอ", "District-chief exam practice", "县长考试练习")}</Link>
            </div>
          </div>
          <div className="engine-column">
            <h2>{tr(lang, "ฝึกความจำ", "Recall", "回忆练习")}</h2>
            <div className="engine-links">
              <Link href="/memory/">{tr(lang, "บ้านความจำ 16 ห้อง", "16-room memory house", "16间房的记忆屋")}</Link>
              <Link href="/cram/">{tr(lang, "สูตรตัวเลข 79 ค่า", "79 key numbers", "79个关键数字")}</Link>
              <Link href="/flashcards/">{tr(lang, "การ์ดความจำ", "Flashcards", "记忆闪卡")}</Link>
            </div>
          </div>
        </div>

        <div className="home-reference">
          <h2>{tr(lang, "คู่มือและหลักการ", "Guides and reference", "导读与参考")}</h2>
          <div className="reference-nav">
            <Link href="/bible/">{tr(lang, `คู่มือ ${GUIDE_CHAPTERS} บท`, `${GUIDE_CHAPTERS}-chapter study guide`, `${GUIDE_CHAPTERS}章学习指南`)}</Link>
            <Link href="/rights/">{tr(lang, `สิทธิพลเมือง ${RIGHTS_COUNT} ด้าน`, `${RIGHTS_COUNT} civic rights`, `${RIGHTS_COUNT}项公民权利`)}</Link>
            <Link href="/cheatsheet/">{tr(lang, "แผ่นสรุปสูตร", "Formula sheet", "公式速查表")}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
