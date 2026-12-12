"use client";
import { useState } from "react";
import topics from "@/data/topics.json";
import { LawRef, Peek } from "./LawRef";
import { useStudy } from "./Provider";
import { tr, sectionLabel } from "@/lib/i18n";
import { StudyArt } from "./StudyArt";

// A back-of-book index in everyday words: look up "tax" or "protest", land on the sections.
export function Topics() {
  const { lang } = useStudy();
  const [query, setQuery] = useState("");
  const [peek, setPeek] = useState<number | null>(null);
  const q = query.trim().toLowerCase();
  const list = topics
    .filter((t) => !q || [t.topic.th, t.topic.en, t.topic.zh].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => a.topic[lang].localeCompare(b.topic[lang], lang === "zh" ? "zh" : lang));
  return (
    <>
      <div className="intro-copy">
        <StudyArt scene="topics" />
        <div className="intro-text">
          <h1>{tr(lang, "ดัชนีเรื่อง", "Subject index", "主题索引")}</h1>
          <p>
            {tr(
              lang,
              "แตะเลขมาตราเพื่อเปิดตัวบท",
              "Open the section number to read the law.",
              "点按条文编号阅读原文。",
          )}
          </p>
        </div>
      </div>
      <div className="topic-lookup">
        <label className="lookup-label" htmlFor="topic-filter">
          {tr(lang, "ค้นเรื่อง", "Find a topic", "查找话题")}
        </label>
        <input
          id="topic-filter"
          className="lookup-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="micro" role="status">
          {q
            ? tr(
                lang,
                `เหลือ ${list.length} เรื่องจาก ${topics.length} เรื่อง`,
                `${list.length} of ${topics.length} topics match`,
                `${list.length}/${topics.length} 个话题匹配`,
              )
            : tr(
                lang,
                `ทั้งหมด ${topics.length} เรื่อง`,
                `All ${topics.length} topics`,
                `全部 ${topics.length} 个话题`,
              )}
        </p>
      </div>
      <ul className="topic-list">
        {list.map((t) => (
          <li key={t.id}>
            <span className="topic-name">{t.topic[lang]}</span>
            <span className="micro">
              {t.sections.map((n, i) => (
                <span key={n}>
                  {i > 0 && ", "}
                  <LawRef n={n} label={i === 0 ? sectionLabel(lang, n) : String(n)} lang={lang} onOpen={() => setPeek(n)} />
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {!list.length && <p>{tr(lang, "ไม่พบเรื่องนี้ ลองค้นในหน้าค้นมาตรา", "Nothing here. Try full-text search.", "没有结果，可尝试全文搜索。")}</p>}
      {peek && <Peek n={peek} lang={lang} onClose={() => setPeek(null)} />}
    </>
  );
}
