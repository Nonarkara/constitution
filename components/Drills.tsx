"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { makeDrill, drillNames, drillId, DRILL_COUNT } from "@/lib/drills";
import { prioritizedReview } from "@/lib/review-queue";
import { useStudy } from "./Provider";
import { tr } from "@/lib/i18n";
import { StudyArt } from "./StudyArt";
const Quiz = dynamic(() => import("./Quiz").then((m) => m.Quiz));
export function Drills() {
  const { lang, progress, ready } = useStudy();
  const [active, setActive] = useState<number[] | null>(null);
  if (active)
    return (
      <Quiz supplied={active.map(makeDrill)} onExit={() => setActive(null)} />
    );
  const records = Array.from({ length: DRILL_COUNT }, (_, i) => ({
    id: drillId(i),
    i,
  }));
  const due = records.filter(
    (q) => progress.questions[q.id]?.due <= Date.now(),
  );
  return (
    <section>
      <div className="intro-copy">
        <StudyArt scene="drills" />
        <div className="intro-text">
          <h1>
            {tr(
              lang,
              "แบบฝึกตัวเลข",
              "Number drills",
              "数字练习",
          )}
          </h1>
          <p>
            {tr(
              lang,
              "ลองเปลี่ยนตัวเลข แล้วใช้กฎเดิมตอบทีละ 5 ข้อ",
              "Change the numbers and apply the same rule in a five-question round.",
              "更换数字，用同一条规则练习，每轮五题。",
          )}
          </p>
        </div>
      </div>
      {/* One thing to do. Ten equal family buttons used to sit here, and the
          only review button was disabled whenever nothing was due — so on a
          fresh account the page had nothing to press at all. */}
      <div className="action-panel">
        {due.length ? (
          <button
            className="primary action-panel-cta"
            disabled={!ready}
            onClick={() =>
              setActive(
                prioritizedReview(due, progress, Date.now(), 5).map((q) => q.i),
              )
            }
          >
            {tr(
              lang,
              `ทบทวนโจทย์ถึงเวลา ${due.length} ข้อ`,
              `Review ${due.length} due drills`,
              `复习${due.length}道到期题`,
            )}{" "}
            →
          </button>
        ) : (
          <button
            className="primary action-panel-cta"
            disabled={!ready}
            onClick={() => {
              const own = records.slice(0, 423);
              setActive(
                prioritizedReview(own, progress, Date.now(), 5).map((q) => q.i),
              );
            }}
          >
            {tr(lang, "ลองห้าข้อ", "Try five", "试五题")} →
          </button>
        )}
        <p className="micro action-panel-reason">
          {due.length
            ? tr(
                lang,
                "ห้าข้อแรกเป็นโจทย์ที่พลาดมากที่สุดก่อน แล้วค่อยไปหมวดอื่น",
                "The five you missed most come first; the rest wait their turn.",
                "先做错得最多的五题，其余的按顺序来。",
              )
            : tr(
                lang,
                "ยังไม่มีโจทย์ถึงเวลาทบทวน เริ่มจากห้าข้อแรกของชุดแรก แล้วค่อยเลือกชุดอื่นด้านล่าง",
                "Nothing is due for review yet. Start with the first five of the first set, then pick another set below.",
                "还没有到期的复习题。先做第一组的前五题，再从下面选其他组。",
              )}
        </p>
      </div>
      <p className="notice">
        {tr(
          lang,
          "ตัวเลขสมาชิกเป็นสมมติ เช็กเฉพาะเกณฑ์ที่ถาม ไม่สรุปว่าขั้นตอนทั้งกฎหมายจบแล้ว ความก้าวหน้าของโจทย์ชุดนี้แยกจากเกณฑ์ผ่านหมวดเดิม",
          "Membership numbers are fictional. Check the gate asked about, not completion of the entire legal process. Drill progress does not enlarge your existing chapter mastery requirement.",
          "成员人数是假设值，只检查题目所问门槛，不代表整个法律程序完成。这组进度不会提高原有章节掌握要求。",
        )}
      </p>
      <details className="drill-method">
        <summary>{tr(lang, "ที่มาของโจทย์", "Where the questions come from", "题目从哪里来")}</summary>
        <p className="micro">{tr(lang,
          "ในสมุดนี้มีข้อฝึกที่เขียนขึ้น 470 ข้อ และชุดเปลี่ยนตัวเลขจากสูตร 4,230 ข้อ ข้อที่สร้างจากสูตรมีป้ายกำกับ ทุกข้อใช้ฝึกเตรียมสอบ",
          "The notebook contains 470 authored questions and 4,230 marked variations generated from legal formulas. They are written for practice.",
          "本笔记有470道编写的练习题，以及4,230道按法律公式变换数字的练习。系统会标明生成题，供备考练习。",
        )}</p>
      </details>
      <h2 className="hub-others-title">
        {tr(lang, "หรือเลือกชุดอื่น", "Or pick another set", "或选择其他组")}
      </h2>
      <nav className="hub-list">
        {drillNames.map((name, f) => (
          <button
            key={f}
            disabled={!ready}
            onClick={() => {
              const own = records.slice(f * 423, (f + 1) * 423);
              setActive(
                prioritizedReview(own, progress, Date.now(), 5).map((q) => q.i),
              );
            }}
          >
            <strong>{name[lang]}</strong>
            <span className="micro">
              423 {tr(lang, "เงื่อนไขตัวเลข", "numerical cases", "数字情境")} ·{" "}
              {tr(lang, "ลอง 5 ข้อ", "Try five", "试五题")}
            </span>
          </button>
        ))}
      </nav>
      <p>
        <Link href="/bible/">
          {tr(
            lang,
            "กลับไปเข้าใจเรื่องก่อน",
            "Understand the idea first",
            "先理解概念",
          )}{" "}
          →
        </Link>{" "}
        ·{" "}
        <Link href="/exam/">
          {tr(lang, "30 ชุดข้อสอบฝึก", "30 study exam papers", "30套练习卷")} →
        </Link>
      </p>
    </section>
  );
}
