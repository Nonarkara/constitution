"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { questionIndex } from "@/lib/outline";
import { continueTarget, missCount, weakSection } from "@/lib/continue";
import { GUIDE } from "@/lib/nav";
import { useStudy } from "./Provider";
import { tr } from "@/lib/i18n";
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
    return { target, due, misses };
  }, [progress, read, caseClock]);

  const known = useMemo(() => {
    const now = Date.now();
    return knowSummary(sectionSignals({ progress, marks, annotations, read, questions: questionIndex, now }));
  }, [progress, marks, annotations, read]);

  const notesCount = useMemo(() => Object.keys(annotations).length, [annotations]);

  const showPulse = known.met > 0 || notesCount > 0;

  const { target } = plan;
  const guide = GUIDE.find((item) => target.href.endsWith(`/${item.slug}/`));
  const guideIndex = guide ? GUIDE.indexOf(guide) + 1 : 1;
  const inProgressCase = resumable ? undefined : cases?.unfinished[0];
  const nextCase = dueCase?.item ?? inProgressCase;
  const batch = Math.min(plan.due, REVIEW_BATCH);
  const label = dueCase
    ? tr(lang, `ทบทวนโจทย์วันที่ ${dueCase.stage === "day2" ? 2 : 7}`, `Take the day ${dueCase.stage === "day2" ? 2 : 7} case`, `做第${dueCase.stage === "day2" ? 2 : 7}天案例`)
    : resumable ? MIXED_RESUME_LABEL[lang]
    : inProgressCase ? tr(lang, "ทำโจทย์ติ๊กกี้ต่อ", "Resume Tikki’s case", "继续蒂基的案例")
    : target.kind === "review"
      ? tr(lang, `ทบทวน ${batch} ข้อ`, `Review ${batch} ${batch === 1 ? "question" : "questions"}`, `复习 ${batch} 道题`)
      : target.kind === "drill"
        ? tr(lang, `ฝึกมาตรา ${target.section}`, `Practise section ${target.section}`, `练习第 ${target.section} 条`)
        : tr(lang, `อ่านบทที่ ${guideIndex}`, `Read chapter ${guideIndex}`, `阅读第 ${guideIndex} 章`);
  const topic = nextCase ? nextCase.title[lang]
    : resumable ? tr(lang, `ข้อ ${resumable.question} จาก ${resumable.total}`, `Question ${resumable.question} of ${resumable.total}`, `第 ${resumable.question} 题，共 ${resumable.total} 题`)
    : target.kind === "review" && plan.due > batch
      ? tr(lang, `ถึงเวลาทบทวนทั้งหมด ${plan.due} ข้อ`, `${plan.due} due in total`, `共有 ${plan.due} 道到期题`)
    : target.kind === "drill"
      ? tr(lang, `เคยตอบผิด ${plan.misses} ข้อ`, `${plan.misses} missed ${plan.misses === 1 ? "question" : "questions"}`, `答错过 ${plan.misses} 道题`)
      : guide?.title[lang];

  return (
    <div className="home-dashboard">
      <section className="home-cover">
        <div className="home-cover-art">
          <StudyArt scene="reading" />
        </div>
        <div className="home-cover-content">
          <span className="page-kicker mono">
            {tr(lang, "สมุดเรียนรัฐธรรมนูญ", "Constitutional Notebook", "宪法学习笔记")}
          </span>
          <h1>{tr(lang, "ค่อย ๆ อ่าน\nค่อย ๆ เข้าใจ", "One section.\nOne small step.", "一条一条读，\n一点一点懂。")}</h1>
          <Link className="primary hero-cta" href={nextCase ? caseHref(nextCase.id) : resumable ? "/practice/" : target.href} aria-describedby={topic ? "cover-topic" : undefined}>
            {label}
            <span aria-hidden="true">→</span>
          </Link>
          {topic && <p className="micro home-cover-topic" id="cover-topic">{topic}</p>}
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

      {/* Editorial Learning Architecture: One Dominant Anchor + Two Engines + Reference Shelf */}
      <section className="home-architecture" aria-label={tr(lang, "เส้นทางการเรียน", "Learning pathways", "学习路径")}>
        {/* Tier 1: Dominant Anchor - Double-Page Notebook */}
        <div className="home-anchor">
          <div className="anchor-content">
            <div className="anchor-copy">
              <h2>

                  {tr(lang, "สมุดสองหน้า", "The two-page notebook", "双页笔记本")}

              </h2>
              <p>
                {tr(
                  lang,
                  "อ่านทีละสองมาตราเหมือนสมุดบนโต๊ะ ระบายสีทั้งมาตรา จดโน้ตที่ขอบ และเทียบสามภาษา โน้ตจะกลับมาในรอบทบทวน",
                  "Two sections at a time, like a book open on the desk. Colour a whole section, write in the margin, compare three languages. Your notes come back in review.",
                  "像摊在桌上的书，每次读两条。给整条上色、在页边写笔记、对照三种语言。笔记会在复习时出现。",
                )}
              </p>
              <div className="anchor-actions">
                {/* Amber marks the one next action (the lesson above); this is a second door, not a second call. */}
                <Link href="/notebook/">
                  {tr(lang, "เปิดสมุดสองหน้า", "Open the notebook", "打开双页笔记")}&nbsp;→
                </Link>
                <Link href="/read/">
                  {tr(lang, "อ่านทั้งฉบับทีละหมวด", "Read the whole text", "阅读全文")}&nbsp;→
                </Link>
              </div>
            </div>
            <div className="anchor-features mono micro">
              <div className="feature-chip">
                <b>279</b> {tr(lang, "มาตราครบถ้วน", "sections", "条宪法全文")}
              </div>
              <div className="feature-chip">
                <b>3</b> {tr(lang, "ภาษาเคียงกัน", "scripts", "三语对照")}
              </div>
              <div className="feature-chip">
                <b>4</b> {tr(lang, "สีไฮไลต์ + โน้ต", "highlighters", "色高亮批注")}
              </div>
            </div>
          </div>
        </div>

        {/* Tier 2: Two Asymmetrical Study Engines - Practice vs Memory */}
        <div className="home-engines">
          {/* Practice Engine */}
          <div className="engine-column">
            <div className="engine-head">
              <span className="engine-tag mono">{tr(lang, "ฝึกทำโจทย์", "DRILL & EXAM", "刷题实战")}</span>
              <span className="mono micro text-muted">4,700 {tr(lang, "ข้อ", "exercises", "题")}</span>
            </div>
            <h3>

                {tr(lang, "สนามฝึกตอบ & ข้อสอบจำลอง", "Practice Arena & Mock Exams", "练习场与模拟考")}

            </h3>
            <p className="micro">
              {tr(
                lang,
                "รอบฝึกผสมแบบปรับตัวตามผู้เรียน เจาะจุดที่พลาดบ่อย และ 30 ชุดข้อสอบจำลองจับเวลาพร้อมตรวจผล",
                "Adaptive mixed practice sessions, targeted weak-point drills, and 30 timed mock papers.",
                "自适应混合练习、错题针对性巩固以及30套计时全真模拟考卷。",
              )}
            </p>
            <div className="engine-links micro">
              <Link href="/practice/">{tr(lang, "เริ่มรอบฝึก", "Start Practice", "开始练习")} →</Link>
              <Link href="/exam/" className="pulse-link">{tr(lang, "ข้อสอบจำลองจับเวลา", "Timed mock exams", "计时模拟考试")}</Link>
              <Link href="/along/" className="pulse-link">{tr(lang, "แนวข้อสอบนายอำเภอ", "District-chief exam practice", "县长考试练习")}</Link>
            </div>
          </div>

          {/* Memory Engine */}
          <div className="engine-column">
            <div className="engine-head">
              <span className="engine-tag mono">{tr(lang, "ความจำเชิงพื้นที่", "RECALL & PALACE", "空间记忆")}</span>
              <span className="mono micro text-muted">16 {tr(lang, "ห้อง", "rooms", "房间")}</span>
            </div>
            <h3>

                {tr(lang, "บ้านความจำและการ์ดช่วยจำ", "The memory house and flashcards", "记忆之屋与闪卡")}

            </h3>
            <p className="micro">
              {tr(
                lang,
                "บ้าน 16 ห้อง ห้องละหนึ่งหมวด การ์ดพลิกทวนความจำ และแผ่นสรุปตัวเลข 79 ค่าที่ข้อสอบถามบ่อย พร้อมกับดัก 7 ข้อ",
                "Sixteen rooms, one per chapter; flip cards to test recall; and a sheet of the 79 numbers the exam asks about, with seven traps.",
                "十六个房间，每章一间；翻转闪卡检验记忆；另有考试常问的79个数字和7个陷阱。",
              )}
            </p>
            <div className="engine-links micro">
              <Link href="/memory/">{tr(lang, "เดินชมวังความจำ", "Memory Palace", "记忆宫殿")} →</Link>
              <Link href="/cram/" className="pulse-link">{tr(lang, "สูตรตัวเลข 79 ค่า", "79 Cram Numbers", "79个考点数字")}</Link>
              <Link href="/flashcards/" className="pulse-link">{tr(lang, "การ์ดความจำ", "Flashcards", "记忆闪卡")}</Link>
            </div>
          </div>
        </div>

        {/* Tier 3: Reference & Civic Knowledge Shelf */}
        <div className="home-reference">
          <div className="reference-lead">
            <span className="reference-tag mono micro">{tr(lang, "คู่มือและหลักการ", "GUIDE & PRINCIPLES", "导读与宪政原则")}</span>
            <h3>

                {tr(lang, `คู่มือเจาะลึก ${GUIDE_CHAPTERS} บท & สิทธิพลเมือง ${RIGHTS_COUNT} ด้าน`, `Study Bible (${GUIDE_CHAPTERS} Chapters) & Civic Rights (${RIGHTS_COUNT})`, `深入指南（${GUIDE_CHAPTERS}章）与公民权利（${RIGHTS_COUNT}项）`)}

            </h3>
            <p className="micro">
              {tr(
                lang,
                `คู่มืออ่านกฎหมาย ${GUIDE_CHAPTERS} บท แผนผังกลไก สิทธิพลเมือง ${RIGHTS_COUNT} ด้าน และ 90 แนวข้อสอบสำคัญระดับอำเภอ`,
                `${GUIDE_CHAPTERS}-chapter study guide, constitutional diagrams, ${RIGHTS_COUNT} civic rights, and 90 district exam topics.`,
                `${GUIDE_CHAPTERS}章法理导读、机构运行图解、${RIGHTS_COUNT}项公民基本权利与90道关键考点。`,
              )}
            </p>
          </div>
          <div className="reference-nav micro">
            <Link href="/bible/">{tr(lang, `อ่านคู่มือ ${GUIDE_CHAPTERS} บท`, `Read ${GUIDE_CHAPTERS} Chapters`, `阅读${GUIDE_CHAPTERS}章指南`)} →</Link>
            <Link href="/rights/" className="pulse-link">{tr(lang, `สิทธิพลเมือง ${RIGHTS_COUNT} ด้าน`, `${RIGHTS_COUNT} Civic Rights`, `${RIGHTS_COUNT}项公民权利`)}</Link>
            <Link href="/cheatsheet/" className="pulse-link">{tr(lang, "แผ่นสรุปสูตร", "Cheat Sheet", "速记表")}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
