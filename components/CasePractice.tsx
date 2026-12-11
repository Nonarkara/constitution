"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { caseHref, caseStudies, type CaseStudy } from "@/lib/case-study";
import { CASE_PROGRESS_EVENT, caseOptionOrder, nextReviewAt, nextStage, readCaseProgress, reviewStart, updateCaseProgress, type CaseProgress, type Stage } from "@/lib/case-study-progress";
import { sectionLabel, tr, type Lang, type Text } from "@/lib/i18n";
import { plateSize } from "@/lib/plate";
import { useStudy } from "./Provider";
import { useCaseClock } from "./useCaseProgress";

type Clause = { section: number; excerpt: string; url: string };

export function CasePractice({ clauses }: { clauses: Clause[][] }) {
  const { lang, ready } = useStudy();
  const now = useCaseClock(ready);
  const [destination, setDestination] = useState("");
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("case");
    if (selected) setDestination(selected);
  }, []);
  useEffect(() => {
    if (destination) article.current?.querySelector("h1")?.focus();
  }, [destination]);
  const selectedCase = caseStudies.find(study => study.id === destination.replace(/^compare-/, ""));
  const comparison = Boolean(selectedCase && destination.startsWith("compare-"));
  const item = selectedCase ?? caseStudies[0];
  let record: CaseProgress = {};
  try {
    if (now) record = readCaseProgress(item.id);
  } catch {
    // A blocked read still allows the learner to see the case and its source.
  }
  const stage = nextStage(record, now);

  return (
    <article className="case-practice" ref={article}>
      <CaseRound key={item.id} {...{ item, lang, record, stage, comparison }} ready={Boolean(now)} clauses={clauses[caseStudies.indexOf(item)]} />
      <nav className="case-links" aria-label={tr(lang, "โจทย์ติ๊กกี้", "Tikki’s cases", "蒂基的案例")}>
        {caseStudies.filter(study => study.id !== item.id).map(study =>
          <a key={study.id} href={caseHref(study.id)}>{study.action[lang]}</a>
        )}
      </nav>
    </article>
  );
}

function CaseRound({ item, lang, record, stage, ready, comparison, clauses }: {
  item: CaseStudy;
  lang: Lang;
  record: CaseProgress;
  stage: Stage | "waiting" | "done";
  ready: boolean;
  comparison: boolean;
  clauses: Clause[];
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const [storageError, setStorageError] = useState(false);
  const [stageChanged, setStageChanged] = useState(false);
  const delayed = stage === "day2" || stage === "day7";
  const followup = stage === "waiting" || stage === "done";
  useEffect(() => {
    if (!ready || !delayed || record.orderBits !== undefined) return;
    const orderBits = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    void updateCaseProgress(item.id, current => current.orderBits === undefined
      ? { ...current, orderBits }
      : current).catch(() => setStorageError(true));
  }, [ready, delayed, item.id, record.orderBits]);
  const comparing = comparison && stage === "first";
  const before = stage === "first";
  const after = stage === "changed";
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    title.current?.focus();
  }, [stage]);

  const save = async (update: Parameters<typeof updateCaseProgress>[1]) => {
    moveFocus.current = true;
    try {
      setStorageError(false);
      setStageChanged(false);
      await updateCaseProgress(item.id, current => {
        const result = update(current);
        if (result === current) {
          setStageChanged(true);
          window.dispatchEvent(new Event(CASE_PROGRESS_EVENT));
        }
        return result;
      });
    } catch {
      setStorageError(true);
    }
  };

  const question = before ? item.lesson[0] : after ? item.lesson[1] : item.probes[stage === "day7" ? 1 : 0];
  const start = reviewStart(record);
  const nextDate = nextReviewAt(record);
  const scored = record.day7 ?? record.day2;
  const scoredPrompt = record.day7 ? item.probes[1] : item.probes[0];
  const progressCaption = delayed && (stage === "day7"
    ? tr(lang, "โจทย์วันที่ 7", "Day 7 case", "第7天案例")
    : tr(lang, "โจทย์วันที่ 2", "Day 2 case", "第2天案例"));
  return (
    <>
      <div className="case-opening">
        {!delayed && !followup && !comparing && (
          <figure className="case-figure">
            <Image src={item.art} alt="" {...plateSize(item.art)} sizes="(max-width: 720px) 125px, 245px" />
            <figcaption>
              <span className="micro">{item.constant[lang]}</span>
              <strong className="case-sheet">{item.cards[after ? 1 : 0][lang]}</strong>
            </figcaption>
          </figure>
        )}
        <div className="case-task">
          <h1 ref={title} tabIndex={-1}>{progressCaption || item.title[lang]}</h1>
          {storageError && <p role="alert">{tr(lang, "บันทึกคำตอบไม่ได้ ตรวจการตั้งค่าพื้นที่จัดเก็บในเบราว์เซอร์ แล้วลองอีกครั้ง", "Your answer couldn’t be saved. Check your browser’s storage settings and try again.", "无法保存答案。请检查浏览器的存储设置后重试。")}</p>}
          {stageChanged && <p role="status">{tr(lang, "โจทย์เปลี่ยนแล้ว โปรดดูโจทย์ที่เปิดอยู่", "This step changed. Continue with the case now shown.", "当前步骤已变化，请继续页面上的案例。")}</p>}
          {comparing ? (
            <div className="case-question">
              <p>{tr(lang, "สำหรับกลุ่มเปรียบเทียบ เมื่อฝึกเรื่องนี้ตามที่ผู้จัดการทดลองกำหนดแล้ว ให้กดบันทึกเพื่อเริ่มนับวัน", "For the comparison group. Once you finish the assigned practice, mark it complete to start the review schedule.", "供对照组使用。完成指定练习后，请点击记录完成，开始计算复测日期。")}</p>
              <button className="primary" disabled={!ready} onClick={() => void save(current =>
                nextStage(current, Date.now()) === "first" ? { ...current, comparisonAt: Date.now() } : current
              )}>{tr(lang, "บันทึกว่าฝึกเสร็จแล้ว", "Mark practice complete", "记录完成练习")}</button>
            </div>
          ) : followup ? (
            <div className="case-question">
              {scored ? <p role="status">{tr(lang, "บันทึกคำตอบครั้งแรกแล้ว", "First response saved.", "首次作答已保存。")}{" "}
                {item.choices[scored.choice][lang]} · {item.reasons[scored.reason ?? 0][lang]}
                <br />
                {tr(lang, "คำตอบตามตัวบท", "Answer under the law", "依据条文的答案")}{" "}
                <strong>{item.choices[scoredPrompt.correct][lang]} · {item.reasons[item.reason][lang]}</strong>
              </p> : record.comparisonAt === undefined && <p role="status">
                {tr(lang, "คำตอบของคุณ", "Your decisions", "你的选择")}{" "}
                {item.choices[record.first!.choice][lang]} → {item.choices[record.changed!.choice][lang]}
                <br />
                {tr(lang, "คำตอบตามตัวบท", "Answers under the law", "依据条文的答案")}{" "}
                <strong>{item.choices[item.lesson[0].correct][lang]} → {item.choices[item.lesson[1].correct][lang]}</strong>
              </p>}
              {!scored && record.comparisonAt === undefined && <p>
                {tr(lang, "สิ่งที่เปลี่ยน", "What changed", "变了什么")}{" "}
                <strong>{item.cards[0][lang]} → {item.cards[1][lang]}</strong>
              </p>}
              {(record.comparisonAt === undefined || scored) && <CaseSources {...{ item, clauses, lang }} />}
              {stage === "done" && !record.day2 && <p className="micro">{tr(lang, "ไม่ได้ทำโจทย์วันที่ 2", "Day 2 was missed.", "第2天案例未完成。")}</p>}
              <p>
                {stage === "done"
                  ? tr(lang, "จบโจทย์วันที่ 7 แล้ว", "Day 7 complete.", "第7天案例已完成。")
                  : <>{tr(lang, "โจทย์ใหม่เปิด", "Next case opens", "下一个案例开放时间")}{" "}
                    <time dateTime={new Date(nextDate!).toISOString()}>{new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : lang, { dateStyle: "medium", timeStyle: "short" }).format(nextDate)}</time></>}
              </p>
              <button onClick={() => downloadResults(item, record, start!)}>{tr(lang, "ดาวน์โหลดผลของโจทย์นี้", "Download case results", "下载本案例结果")}</button>
            </div>
          ) : (
            <>
              {before && <p>{item.setup[lang]}</p>}
              {after && <p>{tr(lang, "เปลี่ยนอย่างเดียว ลองตอบอีกครั้ง", "One fact changed. Decide again.", "只改了一处。再判断一次。")}</p>}
              <CaseQuestion key={stage} question={question.text[lang]} {...{ item, lang, stage, ready: ready && (!delayed || record.orderBits !== undefined), orderBits: record.orderBits ?? 0 }} submit={(choice, reason, elapsedMs) => save(current => {
                const answeredAt = Date.now();
                return nextStage(current, answeredAt) === stage
                  ? { ...current, [stage]: { choice, reason, answeredAt, elapsedMs } }
                  : current;
              })} />
            </>
          )}
        </div>
      </div>
    </>
  );
}

function CaseQuestion({ question, item, lang, stage, ready, orderBits, submit }: {
  question: string;
  item: CaseStudy;
  lang: Lang;
  stage: Stage;
  ready: boolean;
  orderBits: number;
  submit: (choice: number, reason: number | null, elapsedMs: number) => Promise<void>;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [reason, setReason] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const started = useRef(0);
  useEffect(() => {
    if (ready) started.current = performance.now();
  }, [ready]);
  const needsReason = stage === "day2" || stage === "day7";
  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (choice === null || (needsReason && reason === null) || !ready || saving) return;
    setSaving(true);
    try {
      await submit(choice, reason, Math.round(performance.now() - started.current));
    } finally {
      setSaving(false);
    }
  };

  const options = (items: readonly Text[], value: number | null, choose: (n: number) => void, name: string, legend: string, order = [0, 1]) => (
    <fieldset disabled={!ready || saving}>
      <legend>{legend}</legend>
      {order.map(index =>
        <label key={items[index].en}>
          <input name={name} type="radio" checked={value === index} onChange={() => choose(index)} />
          {items[index][lang]}
        </label>
      )}
    </fieldset>
  );

  return (
    <form className="case-question" onSubmit={check}>
      {options(item.choices, choice, setChoice, "decision", question, needsReason ? caseOptionOrder(orderBits, stage, "decision") : undefined)}
      {needsReason && options(item.reasons, reason, setReason, "reason", tr(lang, "ข้อเท็จจริงไหนชี้ขาด", "Which fact decides it?", "哪个事实决定结果？"), caseOptionOrder(orderBits, stage, "reason"))}
      <button className="primary" disabled={!ready || saving || choice === null || (needsReason && reason === null)}>
        {stage === "first"
          ? tr(lang, "ตอบแล้วเปลี่ยนโจทย์", "Answer and change one fact", "提交并改变一个事实")
          : tr(lang, "ส่งคำตอบ", "Submit answer", "提交答案")}
      </button>
    </form>
  );
}

function CaseSources({ item, clauses, lang }: { item: CaseStudy; clauses: Clause[]; lang: Lang }) {
  return (
    <div className="case-rule">
      <p>{item.rule[lang]}</p>
      <details>
        <summary>{tr(lang, "ดูข้อความในรัฐธรรมนูญ", "Read the constitutional clauses", "查看宪法原文")}</summary>
        {clauses.map(({ section, excerpt, url }) => (
          <div key={section}>
            <blockquote lang="th">{excerpt}</blockquote>
            <Link href={`/section/?n=${section}`}>{sectionLabel(lang, section)}</Link>{" · "}
            <a href={url}>{tr(lang, "เอกสารต้นฉบับ", "Official Thai PDF", "泰文原件")}</a>
          </div>
        ))}
      </details>
    </div>
  );
}

function downloadResults(item: CaseStudy, record: CaseProgress, start: number) {
  const results = ([2, 7] as const).map((day, index) => {
    const answer = day === 2 ? record.day2 : record.day7;
    return {
      day,
      returned: Boolean(answer),
      status: answer ? "answered" : (day === 2 && Date.now() >= start + 7 * 86_400_000) ? "missed" : "pending",
      due: Date.now() >= start + day * 86_400_000,
      decisionCorrect: answer ? answer.choice === item.probes[index].correct : null,
      reasonCorrect: answer ? answer.reason === item.reason : null,
      responseSeconds: answer ? Math.round(answer.elapsedMs / 1000) : null,
      hoursAfterStudy: answer ? Math.round((answer.answeredAt - start) / 3_600_000) : null,
    };
  });
  const blob = new Blob([JSON.stringify({ case: item.id, group: record.comparisonAt === undefined ? "illustrated case" : "existing practice", results }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tikki-${item.id}-results.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
