"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { polls, parsePolls, POLLS_KEY, type PollAnswers } from "@/lib/polls";
import { useStudy } from "./Provider";
import { tr } from "@/lib/i18n";
import { StudyArt } from "./StudyArt";
import { ActionPanel } from "./PageAction";
export function PollNotebook() {
  const { lang } = useStudy();
  const [answers, setAnswers] = useState<PollAnswers>({}),
    [at, setAt] = useState(0),
    [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(POLLS_KEY);
      if (raw) {
        const p = parsePolls(JSON.parse(raw));
        if (p) setAnswers(p);
        else setFailed(true);
      }
    } catch {
      setFailed(true);
    }
    setReady(true);
  }, []);
  const p = polls[at],
    own = answers[p.id];
  // The next poll you have not answered, wrapping round the ten. This is the
  // page's one action: on a ten-question poll, the thing a reader wants is
  // always "which one is left", not "which one is next in sequence".
  const nextUnanswered = () => {
    for (let k = 1; k <= polls.length; k++) {
      const i = (at + k) % polls.length;
      if (!answers[polls[i].id]) return i;
    }
    return at;
  };
  const save = (choice: number, note: string) => {
    const next = { ...answers, [p.id]: { choice, note } };
    setAnswers(next);
    try {
      localStorage.setItem(POLLS_KEY, JSON.stringify(next));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <section className="polls-page">
      <div className="study-opening">
        <StudyArt scene="polls" />
        <div className="study-opening-copy">
          <h1>
            {tr(
              lang,
              "คำถามที่เป็นของคุณ",
              "Questions that belong to you",
              "属于你的问题",
          )}
          </h1>
          <p>
            {tr(
              lang,
              "10 โพลส่วนตัว ไม่มีคำตอบที่ให้คะแนน ไม่มีสถิติคนอื่น คำตอบอยู่ในเบราว์เซอร์นี้และไม่ได้ส่งขึ้นเซิร์ฟเวอร์ คนใช้เบราว์เซอร์ร่วมกันจะเห็นบันทึกเดียวกัน",
              "Ten private polls. No graded opinions and no public voting totals. Answers stay in this browser and are not sent to a server. People sharing a browser share these notes.",
              "十个私人问卷，不给观点评分，也不显示公众投票总数。答案保存在本浏览器，不发送到服务器。共用浏览器就共用记录。",
          )}
          </p>
        </div>
      </div>
      <ActionPanel>
        <p className="micro poll-position">{tr(lang, `คำถามที่ ${at + 1} จาก ${polls.length}`, `Question ${at + 1} of ${polls.length}`, `第${at + 1}题，共${polls.length}题`)}{Object.keys(answers).length > 0 && tr(lang, ` · ตอบแล้ว ${Object.keys(answers).length}`, ` · ${Object.keys(answers).length} answered`, ` · 已答${Object.keys(answers).length}题`)}</p>
        <h2 id="poll-question">{p.question[lang]}</h2>
        <fieldset className="poll-choices" aria-labelledby="poll-question" disabled={!ready}>
          {p.choices.map((c, i) => (
            <label className="answer" key={i}>
              <input
                type="radio"
                name={p.id}
                checked={own?.choice === i}
                onChange={() => save(i, own?.note ?? "")}
              />
              {c[lang]}
            </label>
          ))}
        </fieldset>
        <label htmlFor="poll-note">
          {tr(
            lang,
            "เหตุผลของฉัน (ไม่จำเป็น)",
            "My reason (optional)",
            "我的理由（可选）",
          )}
        </label>
        <textarea
          id="poll-note"
          rows={2}
          maxLength={1000}
          disabled={!own || !ready}
          value={own?.note ?? ""}
          onChange={(e) => save(own.choice, e.target.value)}
          style={{ width: "100%" }}
        />
        <p role="status">
          {failed
            ? tr(
                lang,
                "บันทึกไม่ได้หรือข้อมูลเก่าอ่านไม่ได้ อย่าเพิ่งถือว่าเก็บถาวรแล้ว",
                "Saving failed or old data could not be read. Do not assume permanent storage.",
                "保存失败或旧数据无法读取，请勿假定已永久保存。",
              )
            : own
              ? tr(
                  lang,
                  "เก็บไว้ในเครื่องนี้แล้ว",
                  "Saved on this device",
                  "已保存在本设备",
                )
              : ""}
        </p>
        <div className="reader-navigation">
          <button disabled={at === 0} onClick={() => setAt(at - 1)}>
            ← {tr(lang, "ก่อนหน้า", "Previous", "上一题")}
          </button>
          {Object.keys(answers).length === polls.length ? (
            <span className="micro">{tr(lang, "ตอบครบแล้ว", "All questions answered", "已全部作答")}</span>
          ) : (
            <button disabled={!ready} onClick={() => setAt(nextUnanswered())}>
              {own
                ? tr(lang, "ข้อที่ยังไม่ได้ตอบ", "Next unanswered", "下一道未答题")
                : tr(lang, "ข้ามข้อนี้", "Skip this question", "跳过此题")} →
            </button>
          )}
        </div>
      </ActionPanel>
      <p className="micro">
        {tr(
          lang,
          "ส่งออกคำตอบจากหน้านี้แยกต่างหาก ไฟล์สำรองความก้าวหน้าเดิมไม่รวมโพล",
          "Export these answers separately here; the progress backup does not include polls.",
          "请在本页单独导出这些答案；学习进度备份不含问卷。",
        )}
      </p>
      <button
        disabled={!ready}
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob([JSON.stringify({ version: 1, answers }, null, 2)], {
              type: "application/json",
            }),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = "my-private-polls.json";
          a.click();
          URL.revokeObjectURL(url);
        }}
      >
        {tr(lang, "ส่งออกคำตอบโพล", "Export poll answers", "导出问卷答案")}
      </button>
      <p>
        <Link href="/drills/">
          {tr(
            lang,
            "ลอง 5 โจทย์เงื่อนไข",
            "Try five application drills",
            "试五道应用题",
          )}{" "}
          →
        </Link>{" "}
        ·{" "}
        <Link href="/news/">
          {tr(
            lang,
            "อ่านข่าวแล้วถามต่อ",
            "Read a headline and ask again",
            "读新闻后再问",
          )}{" "}
          →
        </Link>
      </p>
    </section>
  );
}
