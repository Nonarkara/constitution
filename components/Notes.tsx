"use client";
import { ReflectionSummary } from "./ReflectionSummary";
import { useEffect, useMemo, useRef, useState } from "react";
import { DigPanel, DotsMap, Thread } from "./DotsMap";
import { questionIndex } from "@/lib/outline";
import { knowSummary, sectionSignals, stateOf } from "@/lib/knowledge";
import { mostCited, nextDots } from "@/lib/dots";
import Link from "next/link";
import { chapters, readingText, sections } from "@/lib/corpus";
import { anchor } from "@/lib/marks";
import { useStudy } from "./Provider";
import { tr, sectionLabel } from "@/lib/i18n";
import { enNoun } from "@/lib/grammar";
import { StudyArt } from "./StudyArt";
import { PageAction } from "./PageAction";

const where = (n: number) => `/read/?c=${sections[n - 1].chapter}#s-${n}`;

// Everything the learner marked, in constitution order, so their own notebook becomes a study tool.
export function Notes() {
  const { lang, marks, annotations, progress, read, ready } = useStudy();
  const [chapter, setChapter] = useState(0);
  const signals = useMemo(
    () => sectionSignals({ progress, marks, annotations, read, questions: questionIndex, now: Date.now() }),
    [progress, marks, annotations, read],
  );
  // Her dots are what she chose to mark or practise; a passing read lights the map but not the thread.
  const mine = useMemo(() => signals.filter((s) => s.marked || s.answered > 0).map((s) => s.n), [signals]);
  const met = useMemo(() => signals.filter((s) => stateOf(s) !== "unseen").map((s) => s.n), [signals]);
  const next = useMemo(() => nextDots(mine, met), [mine, met]);
  const sum = knowSummary(signals);
  // Where this device left her: the last section she opened or marked. The
  // panel's one action is the way back to it.
  const touched = useMemo(() => {
    const items = [
      ...Object.entries(read).map(([key, at]) => ({ n: Number(key), at })),
      ...marks.marks.map((m) => ({ n: m.section, at: m.createdAt })),
    ]
      .filter((x) => x.at > 0)
      .sort((a, b) => b.at - a.at);
    return items[0] ?? null;
  }, [read, marks.marks]);
  const resume = touched?.n ?? next[0]?.n ?? null;
  const day = touched
    ? new Intl.DateTimeFormat({ th: "th-TH", en: "en-GB", zh: "zh-CN" }[lang], {
        dateStyle: "medium",
      }).format(new Date(touched.at))
    : "";
  const reason = touched
    ? tr(
        lang,
        `มาตรา ${touched.n} คือสิ่งสุดท้ายที่คุณเปิดเมื่อ ${day} — ไปต่อจากตรงนั้น`,
        `Section ${touched.n} was the last thing you opened, on ${day} — carry on from there.`,
        `你最后打开的是第${touched.n}条（${day}）——从那里继续。`,
      )
    : next[0]
      ? tr(
          lang,
          `มาตรา ${next[0].n} เชื่อมกับจุดที่คุณจดไว้ — อ่านต่อจากตรงนั้น`,
          `Section ${next[0].n} connects to a dot you marked — read it next.`,
          `第${next[0].n}条与你标记的点相连——接着读它。`,
        )
      : tr(
          lang,
          "อ่านแล้วไฮไลต์มาตราที่อยากจำ ครั้งหน้าจะได้กลับมาอ่านต่อจากตรงนั้น",
          "Highlight a section worth keeping, and next time you can pick up from there.",
          "标记想记住的条文，下次就能从那里接着读。",
        );
  const [selected, setSelected] = useState(0);
  const dig = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ready) return; // choose only once her own marks have loaded
    const fromLink = Number(location.hash.match(/^#dot-(\d+)$/)?.[1]);
    const latest = [...marks.marks].sort((a, b) => b.createdAt - a.createdAt)[0]?.section;
    setSelected((current) => current || (fromLink >= 1 && fromLink <= 279 ? fromLink : latest ?? mine[mine.length - 1] ?? mostCited(1)[0].n));
  }, [mine, ready]);
  const go = (n: number) => {
    setSelected(n);
    history.replaceState(null, "", `#dot-${n}`);
    dig.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const inChapter = (n: number) => !chapter || sections[n - 1].chapter === chapter;
  const highlights = marks.marks
    .filter((m) => inChapter(m.section))
    .sort((a, b) => a.section - b.section || a.start - b.start);
  const bookmarks = marks.bookmarks.filter(inChapter);
  const sectionNotes = Object.values(annotations)
    .filter((a) => inChapter(a.section))
    .sort((a, b) => a.section - b.section);
  const empty = !highlights.length && !bookmarks.length && !sectionNotes.length;
  return (
    <>
      <div className="study-opening notes-opening">
        <StudyArt scene="notes" />
        <div className="study-opening-copy">
          <h1>{tr(lang, "ความคืบหน้า", "Your progress", "你的进度")}</h1>
          <p>
            {sum.met === 0 ? tr(lang,
              "ยังไม่ได้เริ่ม วันนี้อ่านมาตราเดียวก็พอ",
              "Not started yet. One section is enough for today.",
              "还没开始。今天读一条就够了。") : tr(
              lang,
              `รู้จักแล้ว ${sum.met} จาก 279 มาตรา จดไว้ ${sum.marked} มาตรา มั่นใจ ${sum.known} มาตรา`,
              `You have met ${sum.met} of 279 sections, marked ${sum.marked} and are confident in ${sum.known}.`,
              `你已接触 279 条中的 ${sum.met} 条，标记了 ${sum.marked} 条，掌握了 ${sum.known} 条。`,
          )}
          </p>
        </div>
      </div>
      {/* One thing to do. The map, the dig panel and the thread all sat here
          at the same weight, so the page showed her progress without offering
          a way back into it. The one action is the way back. */}
      <PageAction
        href={resume ? where(resume) : "/read/"}
        label={
          resume
            ? tr(lang, "อ่านต่อ", "Continue reading", "继续阅读")
            : tr(lang, "เริ่มอ่าน", "Start reading", "开始阅读")
        }
        reason={reason}
      />
      <h2 className="notes-all">{tr(lang, "บันทึกทั้งหมดของคุณ", "Everything you wrote", "你写下的全部")}</h2>
      <p className="micro">
        {!marks.marks.length && !marks.bookmarks.length ? tr(lang,
          "สิ่งที่จดจะเก็บไว้ในเครื่องนี้ สำรองได้ที่หน้าตั้งค่า",
          "What you write stays on this device. Back it up in Settings.",
          "你写下的内容保存在本设备，可在“设置”中备份。") : tr(
          lang,
          `ไฮไลต์ ${marks.marks.length} จุด · คั่นหน้า ${marks.bookmarks.length} มาตรา · เก็บไว้ในเครื่องนี้ สำรองได้ที่หน้าตั้งค่า`,
          `${enNoun(marks.marks.length, "highlight", "highlights")} · ${enNoun(marks.bookmarks.length, "bookmark", "bookmarks")} · Kept on this device; back them up in Settings.`,
          `${marks.marks.length}处标记 · ${marks.bookmarks.length}条收藏 · 保存在本设备，可在“设置”中备份。`,
        )}
      </p>
      {!empty || chapter > 0 ? <div className="notes-filter-row"><label className="micro" htmlFor="notes-chapter">
        {tr(lang, "กรองตามหมวด", "Filter by chapter", "按章节筛选")}
      </label>
      <select
        id="notes-chapter"
        className="notes-filter"
        value={chapter}
        onChange={(e) => setChapter(Number(e.target.value))}
      >
        <option value={0}>{tr(lang, "ทุกหมวด", "All chapters", "全部章节")}</option>
        {chapters.map((c) => (
          <option key={c.number} value={c.number}>
            {c.number === 17 ? "" : `${c.number} · `}{c.title[lang]}
          </option>
        ))}
      </select></div> : null}

      {empty && (
        <div className="note">
          <strong>{tr(lang, "ยังไม่มีบันทึกมาตรา", "No section notes yet", "尚无法条笔记")}</strong>
          <p>
            {tr(
              lang,
              "เปิดหน้าอ่านทั้งฉบับ ลากเลือกข้อความที่อยากจำ แล้วกดไฮไลต์",
              "Open the whole text, select words worth remembering and press Highlight.",
              "打开全文阅读，选中想记住的文字，然后点“标记”。",
            )}
          </p>
        </div>
      )}

      {bookmarks.length > 0 && (
        <section>
          <h2>{tr(lang, "คั่นหน้า", "Bookmarks", "收藏")}</h2>
          <div>
            {bookmarks.map((n) => (
              <Link className="citation" key={n} href={where(n)}>
                {sectionLabel(lang, n)} →
              </Link>
            ))}
          </div>
        </section>
      )}

      {highlights.length > 0 && (
        <section>
          <h2>{tr(lang, "ไฮไลต์และโน้ต", "Highlights and notes", "标记与笔记")}</h2>
          {highlights.map((m) => {
            const detached = anchor(readingText(m.section, m.lang), m) === null;
            return (
              <article className="reading-excerpt" key={m.id}>
                <Link href={where(m.section)}>
                  {sectionLabel(lang, m.section)} · {m.lang.toUpperCase()} →
                </Link>
                <blockquote lang={m.lang}>{m.quote}</blockquote>
                {m.note && <p className="notes-note">{m.note}</p>}
                {detached && (
                  <p className="micro">
                    {tr(
                      lang,
                      "ตัวบทช่วงนี้ถูกแก้ไขแล้ว ไฮไลต์จึงไม่ได้ปรากฏในหน้าอ่าน",
                      "The text here was corrected, so this highlight no longer appears on the page.",
                      "此处条文已更正，该标记不再显示在阅读页中。",
                    )}
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}

      {sectionNotes.length > 0 && (
        <section>
          <h2>{tr(lang, "โน้ตจากสมุดสองหน้า", "From the double-page notebook", "双页笔记中的记录")}</h2>
          {sectionNotes.map((a) => (
            <article className="reading-excerpt" key={a.section}>
              <Link href={where(a.section)}>{sectionLabel(lang, a.section)} →</Link>
              {a.note ? <p className="notes-note">{a.note}</p> : <p className="micro">{tr(lang, "ไฮไลต์ทั้งมาตรา", "Whole section highlighted", "整条已标记")}</p>}
            </article>
          ))}
        </section>
      )}
      <ReflectionSummary />
      <section className="notes-map-region" aria-labelledby="notes-map-title">
        <h2 id="notes-map-title">{tr(lang, "แผนที่การเรียน", "Study map", "学习地图")}</h2>
        <p className="micro">{tr(lang,
          "แตะจุดเพื่อเปิดมาตรา จุดสีเหลืองคือมาตราที่คุณจดไว้หรือฝึกแล้ว",
          "Pick a dot to explore a section. Amber marks sections you saved or practised.",
          "点选圆点查看条文。琥珀色表示你收藏或练习过的条文。",
        )}</p>
      <DotsMap signals={signals} mine={mine} next={next} selected={selected} onSelect={go} />
      <div className="dots-body">
        <div ref={dig}>{selected > 0 && <DigPanel n={selected} signals={signals} onGo={go} />}</div>
        <Thread mine={mine} next={next} onGo={go} />
      </div>
      </section>
    </>
  );
}
