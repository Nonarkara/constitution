"use client";
import Link from "next/link";
import Image from "next/image";
import type { BibleChapter, Block } from "@/lib/bible";
import { LawText, LawRef, Peek } from "./LawRef";
import { useStudy } from "./Provider";
import { tr, chapterLabel, sectionLabel, type Lang } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { guidePaths } from "@/lib/guide-path";
import { StudyArt } from "./StudyArt";
import { PageAction } from "./PageAction";

type Pair = { th: string; en: string };
function GuideEntry({ slug }: { slug: string }) {
  const { lang } = useStudy();
  const path = guidePaths[slug];
  if (!path) return null;
  return <section className="source-card guide-entry" aria-label={tr(lang,"เริ่มจากใจความนี้","Start with this idea","从这个概念开始")}>
    <p>{path.idea[lang]}</p>
    <details><summary className="primary guide-first-check">{path.question[lang]}</summary><p>{path.answer[lang]}</p></details>
    {path.steps.map((step, i) => <details key={i}>
      <summary>{step.question[lang]}</summary>
      <p>{step.answer[lang]}</p>
      {step.sections.length > 0 && <p>{step.sections.map(n => <Link className="citation" key={n} href={`/section/?n=${n}`}>{sectionLabel(lang, n)} →</Link>)}</p>}
    </details>)}
    <p>{path.sections.map(n => <Link className="citation" key={n} href={`/section/?n=${n}`}>{sectionLabel(lang,n)} →</Link>)}</p>
    <p>{path.chapters.map(c => <Link className="citation" key={c} href={`/practice/?check=${c}`}>{tr(lang,`ฝึก 5 ข้อ · ${chapterLabel("th", c)}`,`Try five · ${chapterLabel("en", c)}`,`练五题 · ${chapterLabel("zh", c)}`)} →</Link>)}</p>
  </section>;
}
// The guide is written in Thai and English; Chinese readers get the English edition.
const bookLang = (lang: Lang): "th" | "en" => (lang === "th" ? "th" : "en");
const text = (p: Pair | undefined, lang: Lang) => (p ? p[bookLang(lang)] : "");

const LABELS: Record<string, Record<"th" | "en", string>> = {
  logic: { th: "ทำไมจึงเป็นเช่นนี้", en: "Why it works" },
  case: { th: "คดีและเหตุการณ์จริง", en: "Real case" },
  mnemonic: { th: "ทางลัดช่วยจำ", en: "Memory aid" },
  critique: { th: "ข้อวิจารณ์", en: "Critique" },
  numbers: { th: "ตัวเลขที่ต้องรู้", en: "Numbers" },
  check: { th: "ทดสอบตัวเอง", en: "Check yourself" },
  story: { th: "เรื่องเล่า", en: "Story" },
};

/** Paragraphs separated by blank lines; lines starting "- " become a list. */
function Prose({ value, lang }: { value: string; lang: "th" | "en" }) {
  return (
    <>
      {value.split(/\n{2,}/).map((para, i) => {
        const lines = para.split("\n");
        if (lines.every((l) => l.startsWith("- ")))
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>
                  <LawText text={l.slice(2)} lang={lang} />
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            <LawText text={para} lang={lang} />
          </p>
        );
      })}
    </>
  );
}

function SectionLinks({ sections, lang }: { sections?: number[]; lang: "th" | "en" }) {
  const [peek, setPeek] = useState<number | null>(null);
  if (!sections?.length) return null;
  return (
    <span className="micro">
      {sections.map((n, i) => (
        <span key={n}>
          {i > 0 && " · "}
          <LawRef n={n} label={sectionLabel(lang, n)} lang={lang} onOpen={() => setPeek(n)} />
        </span>
      ))}
      {peek && <Peek n={peek} lang={lang} onClose={() => setPeek(null)} />}
    </span>
  );
}

// Thai readers count in the Buddhist era; the data stores the common one.
const thaiYear = (year: string | number) => String(year).replace(/\b(1[89]|20)\d\d\b/g, (y) => String(Number(y) + 543));
const blockLabel = (block: Block, l: "th" | "en") => {
  const label = LABELS[block.kind]?.[l];
  return label && block.kind === "case" && block.year ? `${label} · ${l === "th" ? thaiYear(block.year) : block.year}` : label;
};

/** titled: false when the topic's own summary already carries the heading. */
function BlockView({ block, lang, index, titled }: { block: Block; lang: Lang; index: number; titled: boolean }) {
  const l = bookLang(lang);
  const id = `b${index}`;
  if (block.kind === "image")
    return (
      <figure className="bible-figure">
        <Image src={`/bible/${block.file}`} alt={text(block.caption, lang)} width={1200} height={800} sizes="(max-width: 720px) 100vw, 760px" style={{ width: "100%", height: "auto" }} />
        <figcaption className="micro">
          {text(block.caption, lang)} · {block.credit} ·{" "}
          <a href={block.source} rel="noopener noreferrer" target="_blank">
            {block.license}
          </a>
        </figcaption>
      </figure>
    );
  const label = blockLabel(block, l);
  const head = titled && (
    <>
      {label && <span className="mono bible-label">{label}</span>}
      {block.title && <h2 id={id}>{text(block.title, lang)}</h2>}
    </>
  );
  if (block.kind === "numbers")
    return (
      <section className="bible-block bible-numbers">
        {head}
        <table className="exam-table">
          <tbody>
            {block.rows.map((r, i) => (
              <tr key={i}>
                <td>
                  {r[l]} <SectionLinks sections={r.sections} lang={l} />
                </td>
                <td className="mono">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  if (block.kind === "check")
    return (
      <section className="bible-block bible-check">
        {head}
        {block.items.map((item, i) => (
          <details key={i}>
            <summary>
              <LawText text={text(item.q, lang)} lang={l} />
            </summary>
            <p>
              <LawText text={text(item.a, lang)} lang={l} />
            </p>
            <SectionLinks sections={item.sections} lang={l} />
          </details>
        ))}
      </section>
    );
  return (
    <section className={`bible-block bible-${block.kind}`}>
      {head}
      <Prose value={text(block.body, lang)} lang={l} />
      {block.kind === "case" && block.ref && <p className="micro">{block.ref}</p>}
      {block.kind === "critique" && block.by && <p className="micro">— {block.by}</p>}
    </section>
  );
}

type Link_ = { slug: string; title: Pair } | null;
export function BibleChapterView({ chapter }: { chapter: BibleChapter; prev: Link_; next: Link_ }) {
  const { lang } = useStudy();
  const l = bookLang(lang);
  // One topic opens at a time. Laid end to end a chapter ran 25 to 45 phone
  // screens, so the list of what is in it scrolled away with the first one.
  const topics: { block: Block; index: number }[][] = [];
  chapter.blocks.forEach((block, index) => {
    if (!topics.length || ("title" in block && block.title)) topics.push([]);
    topics[topics.length - 1].push({ block, index });
  });
  const [allOpen, setAllOpen] = useState(false);
  // The browser opens what surrounds a link's target, never the target itself.
  useEffect(() => {
    const reveal = () => {
      const target = document.getElementById(location.hash.slice(1));
      const topic = target?.closest<HTMLDetailsElement>("details.bible-topic");
      if (!target || !topic) return;
      topic.open = true;
      target.scrollIntoView();
    };
    reveal();
    addEventListener("hashchange", reveal);
    return () => removeEventListener("hashchange", reveal);
  }, [lang]);
  return (
    <article className="bible">
      <div className="intro-copy">
        <StudyArt scene="bible" />
        <div className="intro-text">
          <h1 lang={lang === "zh" && !guidePaths[chapter.slug] ? "en" : lang}>{guidePaths[chapter.slug]?.title[lang] ?? text(chapter.title, lang)}</h1>
        </div>
      </div>
      <GuideEntry slug={chapter.slug} />
      {lang === "zh" && <p className="micro">上方三题为中文短课，条文与练习也提供中文。下方完整长篇指南目前只有泰文与英文，不是完整中文译本。</p>}
      <details className="guide-depth" open={lang !== "zh"} key={lang}>
      <summary>{tr(lang,"อ่านคู่มือเต็มและกรณีศึกษา","Read the full guide and case studies","阅读完整英文指南与案例")}</summary>
      <h2 className="bible-full-title" lang={l}>{text(chapter.title, lang)}</h2>
      <p className="bible-lede" lang={l}>
        <LawText text={text(chapter.lede, lang)} lang={l} />
      </p>
      <button type="button" className="text-button bible-open-all" aria-pressed={allOpen} onClick={() => setAllOpen(!allOpen)}>
        {allOpen ? tr(lang, "พับทุกเรื่อง", "Close all topics", "收起全部主题") : tr(lang, `เปิดอ่านทั้ง ${topics.length} เรื่อง`, `Open all ${topics.length} topics`, `展开全部${topics.length}个主题`)}
      </button>
      {topics.map((topic, t) => {
        const { block, index } = topic[0];
        const title = "title" in block ? block.title : undefined;
        const views = topic.map((item) => <BlockView key={item.index} block={item.block} lang={lang} index={item.index} titled={item.index !== index || !title} />);
        // Text before the first heading is the opening, not a topic to unfold.
        if (!title) return <div key={index}>{views}</div>;
        return (
          <details className="bible-topic" id={`b${index}`} key={`${index}-${allOpen}`} open={allOpen || t === 0}>
            <summary lang={l}>
              <h2>{text(title, lang)}</h2>{" "}
              {blockLabel(block, l) !== text(title, lang) && <span className="micro">{blockLabel(block, l)}</span>}
            </summary>
            {views}
          </details>
        );
      })}
      {chapter.sources?.length ? (
        <section className="bible-block">
          <span className="mono bible-label">{tr(lang, "แหล่งอ้างอิง", "SOURCES", "资料来源")}</span>
          <ul className="micro">
            {chapter.sources.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      ) : null}
      </details>
      <p className="micro">
        {tr(
          lang,
          "คู่มือนี้เป็นสื่อการเรียน ไม่ใช่คำแนะนำทางกฎหมาย ตัวบทภาษาไทยเป็นหลัก ข้อวิจารณ์เป็นความเห็นของผู้ที่ระบุชื่อ ไม่ใช่ข้อสรุปของแอป",
          "A study guide, not legal advice. The Thai text is the law. Critiques belong to the people named, not to this app.",
          "本指南用于学习，不提供法律意见。以泰文法律原文为准。批评属于署名者的观点，不代表本应用的结论。",
        )}
      </p>
    </article>
  );
}

export function BibleIndex({ chapters }: { chapters: { slug: string; order: number; title: Pair; lede: Pair }[] }) {
  const { lang } = useStudy();
  // The method chapter sits outside the 00–11 reading order, so the way in is
  // the lowest reading-order chapter, not simply the first row.
  const first =
    [...chapters].sort((a, b) => a.order - b.order).find((c) => c.order < 90) ??
    chapters[0];
  return (
    <>
      <header className="study-opening">
        <StudyArt scene="bibleGuide" />
        <div className="study-opening-copy">
          <h1>{tr(lang, "คัมภีร์รัฐธรรมนูญ", "The study guide", "学习指南")}</h1>
          <p>{tr(lang, "อ่านใจความหนึ่งบท แล้วลองตอบสามข้อ", "Read one chapter, then try three questions.", "读一章要点，再试答三道题。")}</p>
          <PageAction
            href={`/bible/${first.slug}/`}
            label={tr(lang, "อ่านบทที่ 1", "Read chapter 1", "阅读第 1 章")}
            reason={lang === "zh" ? "完整指南提供泰文和英文，短课和练习提供三种语言。" : text(first.title, lang)}
          />
        </div>
      </header>
      <h2 className="hub-others-title">
        {tr(lang, "หรือเลือกบทอื่น", "Or pick another chapter", "或选择其他章节")}
      </h2>
      <div className="chapter-route guide-route">
        {chapters.map((c) => (
          <article className="chapter-row" key={c.slug}>
            {/* Counted from 1, as the homepage counts. The method chapter sits outside the reading order. */}
            <div className="route-number mono">{c.order < 90 ? c.order + 1 : ""}</div>
            <div className="chapter-info">
              <h3>
                <Link href={`/bible/${c.slug}/`}>{lang === "zh" ? guidePaths[c.slug]?.title.zh ?? text(c.title, lang) : text(c.title, lang)}</Link>
              </h3>
              <span className="micro">{guidePaths[c.slug]?.idea[lang] ?? text(c.lede, lang).slice(0, 140)}</span>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
