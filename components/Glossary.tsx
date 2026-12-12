"use client";
import { useState } from "react";
import glossary from "@/data/glossary.json";
import { LawRef, Peek } from "./LawRef";
import { useStudy } from "./Provider";
import { tr, sectionLabel } from "@/lib/i18n";
import { StudyArt } from "./StudyArt";

// Terms the reader meets in the text, in plain words, each tied to where the law uses it.
export function Glossary() {
  const { lang } = useStudy();
  const [query, setQuery] = useState("");
  const [peek, setPeek] = useState<number | null>(null);
  const q = query.trim().toLowerCase();
  const terms = [...glossary]
    .filter((t) => !q || [t.term.th, t.term.en, t.term.zh, t.def[lang]].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => a.term[lang].localeCompare(b.term[lang], lang === "zh" ? "zh" : lang));
  return (
    <>
      <header className="study-opening glossary-opening">
        <StudyArt scene="glossary" compact />
        <div className="study-opening-copy">
          <h1>{tr(lang, "อภิธานศัพท์", "Glossary", "术语表")}</h1>
          <label className="lookup-label" htmlFor="glossary-filter">
            {tr(lang, "ค้นคำ", "Find a term", "查找术语")}
          </label>
          <input
            id="glossary-filter"
            className="lookup-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p className="micro" role="status">
            {q
              ? tr(lang, `พบ ${terms.length} คำ`, `${terms.length} matching terms`, `找到${terms.length}个术语`)
              : tr(lang, `${glossary.length} คำจากตัวบท`, `${glossary.length} terms from the Constitution`, `${glossary.length}个宪法用语`)}
          </p>
        </div>
      </header>
      <dl className="glossary-list">
        {terms.map((t) => (
          <div key={t.id}>
            <dt>
              {t.term[lang]}
              {lang !== "th" && <span className="micro" lang="th"> · {t.term.th}</span>}
            </dt>
            <dd>
              <p>{t.def[lang]}</p>
              <p className="micro">
                {t.sections.map((n, i) => (
                  <span key={n}>
                    {i > 0 && " · "}
                    <LawRef n={n} label={sectionLabel(lang, n)} lang={lang} onOpen={() => setPeek(n)} />
                  </span>
                ))}
              </p>
            </dd>
          </div>
        ))}
      </dl>
      {!terms.length && <p>{tr(lang, "ไม่พบคำนี้", "No matching term.", "没有匹配的术语。")}</p>}
      <p className="micro">{tr(
        lang,
        "ในหน้าอ่านทั้งฉบับ คำเหล่านี้มีเส้นประใต้คำ แตะเพื่อดูความหมาย",
        "In the full-text reader, select a dotted-underlined term to see its meaning.",
        "在全文阅读页中，点击带虚线下划线的术语即可查看释义。",
      )}</p>
      {peek && <Peek n={peek} lang={lang} onClose={() => setPeek(null)} />}
    </>
  );
}
