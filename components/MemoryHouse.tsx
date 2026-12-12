"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { palace } from "@/lib/palace";
import { rulesInChapter } from "@/lib/rules";
import { chapters, questionIndex } from "@/lib/outline";
import { lessonQueue } from "@/lib/learning";
import { toggleBookmark } from "@/lib/marks";
import { sectionLabel, tr } from "@/lib/i18n";
import { useStudy } from "./Provider";
import { PalacePicture } from "./MemoryCue";
const Quiz = dynamic(() => import("./Quiz").then((m) => m.Quiz));

/**
 * The numbers a room holds.
 *
 * The room is a place; the numbers in it are the objects a learner has to
 * pick up. Before this, a room carried a § label and a joke, and the
 * numbers the exam asks about lived on a separate sheet with no picture and
 * no handle — so the house taught no number at all. Each entry here names
 * the number, the rule it decides, and the image that carries it.
 */
function RuleShelf({ chapter }: { chapter: number }) {
  const { lang } = useStudy();
  const held = rulesInChapter(chapter).filter((r) => r.number);
  if (!held.length) return null;
  const title = tr(
    lang,
    `ตัวเลขในห้องนี้ (${held.length})`,
    `The numbers in this room (${held.length})`,
    `本房间的数字（${held.length}）`,
  );
  // A room with a dozen numbers would push the sections off the screen, so a
  // long shelf stays closed until asked. Each row is the number and what it
  // decides; the handle for it is on the cram sheet.
  const rows = (
    <ul>
      {held.map((rule) => (
        <li key={rule.id}>
          <span className="palace-shelf-number">{rule.number?.[lang]}</span>
          <span>{rule.label[lang]}</span>
        </li>
      ))}
    </ul>
  );
  return chapter <= 16 || held.length > 8 ? (
    <details className="palace-shelf">
      <summary>{title}</summary>
      {rows}
    </details>
  ) : (
    <section className="palace-shelf" aria-label={title}>
      <h3>{title}</h3>
      {rows}
    </section>
  );
}

export function MemoryHouse() {
  const { lang, marks, saveMarks, progress, ready } = useStudy();
  const [selected, setSelected] = useState(1);
  const [show, setShow] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [exercise, setExercise] = useState<string[] | null>(null);
  useEffect(() => {
    const sync = () => {
      const match = palace.find((room) => location.hash === `#room-${room.chapter}`);
      setSelected(match?.chapter ?? 1);
      setPickerOpen(location.hash === "#memory-rooms");
      setShow(false);
      setExercise(null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const header = useRef<HTMLElement>(null);
  const detail = useRef<HTMLElement>(null);
  const roomPicker = useRef<HTMLElement>(null);
  const pickerToggle = useRef<HTMLButtonElement>(null);
  const recallAction = useRef<HTMLButtonElement>(null);
  const returnFromExercise = useRef(false);
  useEffect(() => {
    if (exercise) return;
    if (returnFromExercise.current) {
      returnFromExercise.current = false;
      recallAction.current?.focus();
    } else if (pickerOpen) {
      roomPicker.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
    } else if (location.hash === `#room-${selected}`) {
      header.current?.scrollIntoView({ block: "nearest" });
      detail.current?.querySelector("h2")?.focus({ preventScroll: true });
    }
  }, [selected, pickerOpen, exercise]);
  const closePicker = (event?: KeyboardEvent<HTMLElement>) => {
    if (event && event.key !== "Escape") return;
    if (location.hash === "#memory-rooms") {
      history.replaceState(null, "", `#room-${selected}`);
    }
    setPickerOpen(false);
    requestAnimationFrame(() => pickerToggle.current?.focus());
  };
  const startExercise = () => {
    const queue = lessonQueue(questionIndex, progress, selected, Date.now(), 5);
    const questions = queue.length ? queue : questionIndex.filter(q => q.chapter === selected).slice(0, 5);
    setExercise(questions.map(q => q.id));
  };
  const p = palace.find((p) => p.chapter === selected)!;
  const chapter = chapters.find((c) => c.number === selected);
  if (exercise) return <Quiz ids={exercise} onExit={() => {
    returnFromExercise.current = true;
    setExercise(null);
  }} />;
  return (
    <section className="memory-house" onKeyDown={pickerOpen ? closePicker : undefined}>
      <header ref={header} className="palace-header">
        <h1>{tr(lang, "บ้านความจำ", "Memory house", "记忆屋")}</h1>
        <button ref={pickerToggle} type="button" className="palace-picker-toggle" aria-expanded={pickerOpen} aria-controls="memory-rooms" onClick={() => {
          if (pickerOpen) closePicker();
          else setPickerOpen(true);
        }}>
          {pickerOpen
            ? tr(lang, "กลับไปที่ห้อง", "Back to room", "返回房间")
            : tr(lang, "เลือกจาก 16 ห้อง", "Choose from 16 rooms", "从16个房间中选择")}
        </button>
      </header>
      <article ref={detail} className="palace-room" id={`room-detail-${selected}`} hidden={pickerOpen}>
        <div className="palace-room-title">
          <h2 tabIndex={-1}>{chapter?.title[lang]}</h2>
          {chapter && <p className="micro palace-extent">{chapter.start === chapter.end
          ? sectionLabel(lang, chapter.start)
          : tr(lang, `มาตรา ${chapter.start}–${chapter.end}`, `Sections ${chapter.start}–${chapter.end}`, `第${chapter.start}–${chapter.end}条`)}</p>}
        </div>
        <div className="palace-recall">
          <PalacePicture chapter={selected} decorative eager={!pickerOpen} />
          <div className="palace-caption">
            <p className="palace-story">{p.joke[lang]}</p>
            <p className="palace-prompt"><strong>{p.check[lang]}</strong></p>
            <button type="button" className={show ? "palace-reveal" : "palace-reveal primary"} aria-expanded={show} aria-controls="palace-answer" onClick={() => setShow(v => !v)}>
              {show ? tr(lang, "ซ่อนคำตอบ", "Hide answer", "隐藏答案") : tr(lang, "ดูคำตอบ", "Reveal answer", "查看答案")}
            </button>
            <div id="palace-answer" className="palace-answer" hidden={!show}>
              <p>{p.meaning[lang]}</p>
              <ul className="palace-sources">
                {p.sections.map((n) => {
                  const saved = marks.bookmarks.includes(n);
                  const label = saved
                    ? tr(lang, "เก็บแล้ว", "Saved", "已收藏")
                    : tr(lang, "เก็บไว้ทบทวน", "Save for review", "收藏以便复习");
                  return (
                    <li key={n}>
                      <Link href={`/section/?n=${n}`}>{sectionLabel(lang, n)} <span aria-hidden="true">→</span></Link>
                      <button type="button" disabled={!ready} aria-pressed={saved}
                        aria-label={`${label} · ${sectionLabel(lang, n)}`}
                        onClick={() => saveMarks(toggleBookmark(marks, n))}>
                        {label}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" ref={recallAction} className="primary" disabled={!ready} onClick={startExercise}>
                {tr(lang, "ฝึกไม่เกิน 5 ข้อ", "Practice up to 5", "练习最多5题")}
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
        <RuleShelf chapter={selected} />
      </article>

      <nav
        id="memory-rooms"
        ref={roomPicker}
        className="palace-index"
        hidden={!pickerOpen}
        aria-label={tr(lang, "เลือกห้อง", "Choose a room", "选择房间")}
      >
        {palace.map((room) => (
          <button
            type="button"
            key={room.chapter}
            /* Every room has its anchor in the served page, not only the one
               that happens to be open when the page is first painted. A link
               from the news desk into room 12 must land on something: in a
               static export the fragment is resolved against the document
               that was served, so the room that is not open yet still needs
               an id to aim at. */
            id={`room-${room.chapter}`}
            aria-pressed={selected === room.chapter}
            onClick={() => {
              setSelected(room.chapter);
              setShow(false);
              setPickerOpen(false);
              history.replaceState(null, "", `#room-${room.chapter}`);
            }}
          >
            <PalacePicture chapter={room.chapter} small />
            <span className="palace-room-name">
              <span className="mono">{room.chapter}.</span>{" "}
              {chapters.find((c) => c.number === room.chapter)?.title[lang]}
            </span>
          </button>
        ))}
      </nav>
      <details className="memory-method">
        <summary>{tr(lang, "วิธีใช้บ้านความจำ", "How to use the memory house", "记忆屋怎么用")}</summary>
        <p>{tr(lang,
          "16 ห้องตามหมวดรัฐธรรมนูญ มองภาพ ลองตอบจากความจำ แล้วค่อยเปิดคำตอบ เลข § คือเลขมาตรา ตัวเลขบนชั้นคือจำนวนจริง ภาพอาจวาดของไม่ครบตามจำนวน ให้ดูคำอธิบายและตัวบทประกอบ",
          "Each of the 16 rooms follows a constitutional chapter. Look at the scene, answer from memory, then reveal the rule. § points to a section. The numbers on the shelf are actual counts. Use the caption and legal text when the drawing uses fewer objects.",
          "16个房间对应宪法的16章。先看图，凭记忆回答，再查看规则。§ 表示条号。数字表列的是实际数量。图中未必画足，请参照说明和条文。")}</p>
        <p>{tr(lang, "ยังไม่ได้ทดสอบผลของภาพช่วยจำกับผู้เรียน", "Learner testing of these memory cues is pending.", "这些记忆线索仍待学习者验证。")}</p>
      </details>
      <p>
        <Link href="/civic/">
          {tr(lang, "ลองตรวจคำสัญญา", "Try checking a promise", "试着核查承诺")}{" "}
          →
        </Link>{" "}
        ·{" "}
        <Link href="/notes/">
          {tr(
            lang,
            "สิ่งที่คั่นไว้และรู้แล้ว",
            "Your bookmarks and progress",
            "收藏与学习进度",
          )}{" "}
          →
        </Link>
      </p>
      <details className="memory-method">
        <summary>
          {tr(
            lang,
            "ห้องเก็บของ: บทเฉพาะกาล",
            "The attic: transitory provisions",
            "阁楼：过渡条款",
          )}
        </summary>
        <p>
          {tr(
            lang,
            "เก็บบทเฉพาะกาลไว้แยกต่างหาก กฎบางข้อผูกกับช่วงเวลาในอดีต อย่าเอาตัวเลขหรืออำนาจที่หมดช่วงใช้มาแทนกฎปัจจุบัน",
            "Keep transitory provisions in a separate attic. Some rules concern past periods; do not substitute expired numbers or powers for current rules.",
            "将过渡条款放在单独的阁楼。有些规则针对过去阶段，不要用已届满的数字或权力代替现行规则。",
          )}
        </p>
        <RuleShelf chapter={17} />
        <Link href="/section/?n=269">
          {tr(
            lang,
            "อ่านบทเฉพาะกาลพร้อมบริบท",
            "Read the transitory provisions with context",
            "结合背景阅读过渡条款",
          )}{" "}
          →
        </Link>
      </details>
    </section>
  );
}
