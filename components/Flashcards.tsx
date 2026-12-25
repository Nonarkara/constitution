"use client";
import { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStudy } from "./Provider";
import questions from "@/data/questions.json";
import { sections, chapters, readingText } from "@/lib/corpus";
import { tr, sectionLabel, type Lang } from "@/lib/i18n";
import { analyzeUserLearning } from "@/lib/adaptive";
import { StudyArt } from "./StudyArt";

type FlashcardItem = {
  id: string;
  chapter: number;
  sections: number[];
  front: { th: string; en: string; zh: string };
  backLaw: { th: string; en: string; zh: string };
  formula?: { th: string; en: string; zh: string };
  mnemonic?: { th: string; en: string; zh: string };
  isCustomNote?: boolean;
};

export function Flashcards() {
  const { lang, progress, annotations } = useStudy();
  const searchParams = useSearchParams();

  // If URL has ?sec=26, jump or filter to that section
  const querySec = Number(searchParams.get("sec"));

  const [deckType, setDeckType] = useState<"all" | "annotated" | "weak">(() => {
    if (searchParams.get("deck") === "annotated" || (querySec && annotations[querySec])) return "annotated";
    return "all";
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const promptRef = useRef<HTMLHeadingElement>(null);
  const [masteredCards, setMasteredCards] = useState<Set<string>>(new Set());
  const [needReviewCards, setNeedReviewCards] = useState<Set<string>>(new Set());

  // Run adaptive analysis to find user weakness & personalized recommendations
  const profile = useMemo(() => {
    return analyzeUserLearning(questions, progress, annotations);
  }, [progress, annotations]);

  // Construct card deck based on deckType
  const fullDeck: FlashcardItem[] = useMemo(() => {
    if (deckType === "annotated") {
      const annotatedSecNums = Object.keys(annotations)
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 279);

      if (annotatedSecNums.length === 0) return [];

      return annotatedSecNums.map((secNum) => {
        const sec = sections.find((s) => s.number === secNum)!;
        const note = annotations[secNum]?.note ?? "";
        return {
          id: `ann-${secNum}`,
          chapter: sec.chapter,
          sections: [secNum],
          front: {
            th: `บันทึกช่วยจำมาตรา ${secNum}: สาระสำคัญและข้อสังเกต`,
            en: `Annotated Section ${secNum}: Key Concept & Notes`,
            zh: `第${secNum}条学习笔记：核心概念与重点`,
          },
          backLaw: {
            th: sec.th,
            en: readingText(secNum, "en"),
            zh: readingText(secNum, "zh"),
          },
          mnemonic: {
            th: note || "ยังไม่ได้พิมพ์บันทึกย่อ (แตะเปิดสมุดคู่หน้าเพื่อเพิ่มโน้ต)",
            en: note || "No personal notes yet (open the notebook spread to add notes)",
            zh: note || "暂无个人笔记（可打开双页开本添加笔记）",
          },
          isCustomNote: true,
        };
      });
    }

    if (deckType === "weak") {
      const weakChs = new Set(profile.weakestChapters);
      const filteredQ = questions.filter((q) => weakChs.has(q.chapter));
      return filteredQ.map((q) => {
        const primarySec = q.sections[0];
        const secObj = sections.find((s) => s.number === primarySec);
        return {
          id: q.id,
          chapter: q.chapter,
          sections: q.sections,
          front: q.prompt,
          backLaw: {
            th: secObj?.th ?? "",
            en: secObj ? readingText(secObj.number, "en") : "",
            zh: secObj ? readingText(secObj.number, "zh") : "",
          },
          formula: q.explanation,
        };
      });
    }

    // Default: All high-yield questions
    return questions.map((q) => {
      const primarySec = q.sections[0];
      const secObj = sections.find((s) => s.number === primarySec);
      return {
        id: q.id,
        chapter: q.chapter,
        sections: q.sections,
        front: q.prompt,
        backLaw: {
          th: secObj?.th ?? "",
          en: secObj ? readingText(secObj.number, "en") : "",
          zh: secObj ? readingText(secObj.number, "zh") : "",
        },
        formula: q.explanation,
      };
    });
  }, [deckType, annotations, profile.weakestChapters]);

  // "Practise s.N" links here with ?sec=N: show that section's cards, with a way back to all.
  const [focus, setFocus] = useState(() => (Number.isInteger(querySec) && querySec >= 1 && querySec <= 279 ? querySec : 0));
  const focused = focus ? fullDeck.filter((card) => card.sections.includes(focus)) : [];
  const deck = focus ? focused : fullDeck;

  const cardIndex = deck.length ? currentIndex % deck.length : 0;
  const currentCard = deck[cardIndex];
  const revealed = currentCard !== undefined && revealedId === currentCard.id;

  const handleNext = () => {
    setRevealedId(null);
    setCurrentIndex((prev) => (prev + 1) % deck.length);
    requestAnimationFrame(() => promptRef.current?.focus());
  };

  const handlePrev = () => {
    setRevealedId(null);
    setCurrentIndex((prev) => ((prev % deck.length) + deck.length - 1) % deck.length);
    requestAnimationFrame(() => promptRef.current?.focus());
  };

  const markMastered = () => {
    if (!currentCard || !revealed) return;
    setMasteredCards((prev) => new Set(prev).add(currentCard.id));
    setNeedReviewCards((prev) => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    handleNext();
  };

  const markNeedReview = () => {
    if (!currentCard || !revealed) return;
    setNeedReviewCards((prev) => new Set(prev).add(currentCard.id));
    setMasteredCards((prev) => {
      const next = new Set(prev);
      next.delete(currentCard.id);
      return next;
    });
    handleNext();
  };

  const cardChapter = chapters.find((c) => c.number === currentCard?.chapter);
  const cardNumber = cardIndex + 1;

  return (
    <div className="flashcards-page">

      <header className="study-opening">
        <StudyArt scene="flashcards" />
        <div className="study-opening-copy">
          <h1>{tr(lang, "การ์ดช่วยจำ", "Flashcards", "记忆卡")}</h1>
          <p>{tr(lang, "ลองนึกคำตอบก่อนเปิดการ์ด", "Try to recall the answer before you reveal it.", "先想一想，再揭晓答案。")}</p>
        </div>
      </header>

      {focus > 0 && (
        <p className="flashcard-focus">
          {tr(lang, `มาตรา ${focus} · ${focused.length} ใบ`, `Section ${focus} · ${focused.length} cards`, `第${focus}条 · ${focused.length}张`)}{" "}
          <button className="text-button" onClick={() => { setFocus(0); setCurrentIndex(0); setRevealedId(null); }}>
            {tr(lang, "เลิกกรองตามมาตรา", "Clear section filter", "取消条文筛选")}
          </button>
        </p>
      )}

      {/* The Flashcard Arena */}
      {!currentCard ? (
        <div className="empty-deck-notice">
          <h2>
            {tr(
              lang,
              "ยังไม่มีการ์ดในสำรับนี้",
              "No cards in this deck yet",
              "当前卡包暂无卡片",
            )}
          </h2>
          <p className="micro">
            {focus
              ? tr(lang, "สำรับนี้ไม่มีการ์ดของมาตราที่เลือก", "This deck has no cards for the selected section.", "此卡组没有所选条文的卡片。")
              : deckType === "annotated"
              ? tr(
                  lang,
                  "เปิดหน้า 'สมุดคู่หน้า 279 มาตรา' เพื่อเริ่มไฮไลต์หรือจดบันทึกย่อ แล้วการ์ดของคุณจะปรากฏที่นี่ทันที",
                  "Open the Double-Page Notebook to highlight or annotate sections. Your cards will appear here immediately.",
                  "打开“双页开本宪法全书”开始高亮或记录边注，您的定制闪卡将即刻出现在此处。",
                )
              : tr(
                  lang,
                  "ยังไม่มีหมวดที่พลาดซ้ำ ลองสำรับทั้งหมดแทน",
                  "No chapter you keep missing. Try the full deck instead.",
                  "没有反复出错的章节。试试全部卡组。",
                )}
          </p>
          {deckType === "annotated" ? (
            <Link href="/notebook/" className="primary inline-block">
              {tr(lang, "เปิดสมุดสองหน้า", "Open the notebook spread", "打开双页笔记")} →
            </Link>
          ) : (
            <button className="primary" onClick={() => {
              setFocus(0);
              setDeckType("all");
              setCurrentIndex(0);
              setRevealedId(null);
            }}>
              {tr(lang, "เปิดการ์ดทั้งหมด", "Open all cards", "查看全部卡片")}
            </button>
          )}
        </div>
      ) : (
        <section className="flashcard-arena">
          <div className="flashcard-meta-bar micro">
            <span className="mono">
              {tr(
                lang,
                `ใบที่ ${cardNumber} / ${deck.length}`,
                `Card ${cardNumber} / ${deck.length}`,
                `第 ${cardNumber} / ${deck.length} 张`,
              )}
            </span>
            {masteredCards.size + needReviewCards.size > 0 && <span>
              {tr(lang,
                `นึกออก ${masteredCards.size} · ต้องทวน ${needReviewCards.size}`,
                `${masteredCards.size} recalled · ${needReviewCards.size} to review`,
                `记得${masteredCards.size} · 需复习${needReviewCards.size}`)}
            </span>}
          </div>

          <progress
            value={cardNumber}
            max={deck.length}
            className="flashcard-progress"
            aria-label={tr(lang, "ความคืบหน้าการ์ด", "Card progress", "闪卡进度")}
          />

          <article className="flashcard-question">
            <h2 ref={promptRef} tabIndex={-1}>{currentCard.front[lang]}</h2>
            <button
              type="button"
              className={revealed ? "text-button" : "primary"}
              aria-expanded={revealed}
              aria-controls="flashcard-answer"
              onClick={() => setRevealedId(revealed ? null : currentCard.id)}
            >
              {revealed
                ? tr(lang, "ซ่อนคำตอบ", "Hide answer", "隐藏答案")
                : tr(lang, "ดูคำตอบ", "Reveal answer", "查看答案")}
            </button>
            <div id="flashcard-answer" hidden={!revealed}>
              {revealed && (
                <>
                  <div className="flashcard-solution">
                    {currentCard.formula && <p>{currentCard.formula[lang]}</p>}
                    {cardChapter && <p className="micro">{cardChapter.title[lang]}</p>}
                    <ul className="flashcard-citations">
                      {currentCard.sections.map((n) => (
                        <li key={n}>
                          <Link href={`/section/?n=${n}`}>{sectionLabel(lang, n)} →</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="flashcard-rating-actions" role="group" aria-label={tr(lang, "เมื่อกี้นึกออกไหม", "Did you recall it?", "刚才想起来了吗？")}>
                    <button onClick={markNeedReview}>
                      {tr(lang, "ยังนึกไม่ออก", "Still unsure", "还没想起来")}
                    </button>
                    <button onClick={markMastered}>
                      {tr(lang, "นึกออก", "I recalled it", "我想起来了")}
                    </button>
                  </div>
                  <details className="flashcard-law">
                    <summary>{tr(lang, "อ่านตัวบทและบันทึก", "Read the law and notes", "阅读条文和笔记")}</summary>
                    <p lang="th" className="law-text">{currentCard.backLaw.th}</p>
                    {lang !== "th" && (
                      <p lang={lang} className="law-text">{currentCard.backLaw[lang]}</p>
                    )}
                    {currentCard.sections.some((n) => annotations[n]?.note) && (
                      <div className="user-note-callout micro">
                        <strong>{tr(lang, "บันทึกของคุณ", "Your notes", "你的笔记")}</strong>
                        <p>{currentCard.sections.map((n) => annotations[n]?.note).filter(Boolean).join("\n")}</p>
                      </div>
                    )}
                    <Link href={`/notebook/?jump=${currentCard.sections[0]}`}>
                      {tr(lang, "เปิดสมุดสองหน้า", "Open the notebook spread", "打开双页笔记")} →
                    </Link>
                  </details>
                </>
              )}
            </div>
          </article>

          {/* Stepper Arrows */}
          <div className="flashcard-step-nav">
            <button onClick={handlePrev} className="micro">
              ← {tr(lang, "ใบก่อนหน้า", "Previous", "上一张")}
            </button>
            <button onClick={handleNext} className="micro">
              {tr(lang, "อีกใบ", "Another card", "再看一张")} →
            </button>
          </div>
        </section>
      )}
      <details className="flashcard-decks" open={!currentCard ? true : undefined}>
        <summary>{tr(lang, "เลือกสำรับการ์ด", "Choose a deck", "选择卡组")}</summary>

      <nav
        className="flow-tabs flashcard-deck-tabs"
        aria-label={tr(lang, "เลือกสำรับ", "Choose a deck", "选择卡组")}
      >
        <button
          aria-pressed={deckType === "all"}
          onClick={() => {
            setDeckType("all");
            setCurrentIndex(0);
            setRevealedId(null);
          }}
        >
          <span className="mono">{questions.length}</span>
          {tr(lang, "ข้อฝึกทั้งหมด", "All practice questions", "全部练习题")}
        </button>

        <button
          aria-pressed={deckType === "annotated"}
          onClick={() => {
            setDeckType("annotated");
            setCurrentIndex(0);
            setRevealedId(null);
          }}
        >
          <span className="mono">{profile.annotatedSectionsCount}</span>
          {tr(lang, "บันทึกและไฮไลต์ของฉัน", "My Annotated Deck", "我的笔记与高亮卡")}
        </button>

        <button
          aria-pressed={deckType === "weak"}
          onClick={() => {
            setDeckType("weak");
            setCurrentIndex(0);
            setRevealedId(null);
          }}
        >
          <span className="mono">{profile.weakestChapters.length}</span>
          {tr(lang, "หมวดที่ต้องเสริมจุดอ่อน", "Weak Chapters Deck", "攻克薄弱章节卡")}
        </button>
      </nav>

        <p className="adaptive-text">{profile.recommendation[lang]}</p>
      </details>
    </div>
  );
}
