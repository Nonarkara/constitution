"use client";
import { persistImport, ImportStorageError, parseRecovery, RECOVERY_KEY, restoreRecovery } from "@/lib/import-storage";
import { drillIds } from "@/lib/drills";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStudy } from "./Provider";
import { tr } from "@/lib/i18n";
import { questionIndex as questions } from "@/lib/outline";
import { createBackup, parseBackup, type ImportedBackup } from "@/lib/backup";
import { EXAM_CHECKPOINT, parseTimedCheckpoint } from "@/lib/exam-checkpoint";
import { caseStudies } from "@/lib/case-study";
import { CASE_PROGRESS_EVENT, CASE_PROGRESS_PREFIX } from "@/lib/case-study-progress";
import { MIXED_CHECKPOINT, parseMixedRound } from "@/lib/practice-session";
import { eraseLearnerData } from "@/lib/local-data";
import { loadPokklongProgress } from "@/lib/pokklong";
import { REFLECTION_KEY } from "@/lib/amendment";
import { THEMES, THEME_NAME, type ThemeChoice } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";
import { StudyArt } from "./StudyArt";
type ImportPreview =
  | { name: string; kind: "backup"; data: ImportedBackup }
  | { name: string; kind: "recovery"; data: NonNullable<ReturnType<typeof parseRecovery>> };

function downloadFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function validateCheckpoints(data: ImportedBackup) {
  if (data.timed || data.mixed) {
    const { default: bank } = await import("@/data/questions.json");
    if (data.timed) {
      const { makePaper, papers } = await import("@/lib/papers");
      const { paperNumber } = JSON.parse(data.timed);
      const format = papers.find(paper => paper.number === paperNumber);
      if (!format || !parseTimedCheckpoint(data.timed, makePaper(bank, format), paperNumber, Date.now())) return false;
    }
    if (data.mixed) {
      const { MIXED_DRILLS } = await import("@/lib/mixed");
      if (!parseMixedRound(data.mixed, [...bank, ...MIXED_DRILLS])) return false;
    }
  }
  if (data.blind) {
    const [{ default: bank }, { readCheckpoint }] = await Promise.all([
      import("@/data/exam-topics.json"), import("@/lib/blind-checkpoint"),
    ]);
    if (!readCheckpoint(data.blind, bank)) return false;
  }
  return true;
}

export function Settings() {
  const {
    applyBackup,
    lang,
    progress,
    ready,
    save,
    large,
    setLarge,
    offline,
    marks,
    saveMarks,
    annotations,
    saveAnnotations,
    read,
    saveRead,
  } = useStudy();
  const theme = useTheme();
  const [confirm, setConfirm] = useState(false),
    [message, setMessage] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const previewHeading = useRef<HTMLParagraphElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (preview) previewHeading.current?.focus(); }, [preview]);
  const readFile = async (file: File) => {
    setPreview(null);
    setMessage("");
    setLoadingFile(true);
    try {
      if (file.size > 8_000_000) throw new Error("File too large");
      const input = JSON.parse(await file.text());
      const data = parseBackup(input, new Set([...questions.map(q => q.id), ...drillIds()]));
      if (data && (input.version !== 7 || await validateCheckpoints(data))) {
        setPreview({ name: file.name, kind: "backup", data });
        return;
      }
      const recovery = parseRecovery(input);
      if (!recovery) throw new Error("Invalid backup");
      setPreview({ name: file.name, kind: "recovery", data: recovery });
    } catch {
      setMessage(tr(lang, "เปิดไฟล์นี้ไม่ได้ ตรวจว่าเป็นไฟล์ของสมุดและใช้กับแบบฝึกฉบับนี้ได้", "This file could not be opened. Check that it came from this notebook and matches this edition.", "无法打开此文件。请确认文件来自本笔记，并与当前练习版本相符。"));
    } finally {
      setLoadingFile(false);
    }
  };
  const restore = () => {
    if (!preview) return;
    try {
      if (preview.kind === "recovery") {
        restoreRecovery(localStorage, preview.data);
        location.reload();
        return;
      }
      persistImport(localStorage, preview.data);
      applyBackup(preview.data);
      window.dispatchEvent(new Event(CASE_PROGRESS_EVENT));
      setPreview(null);
      setMessage(tr(lang, "นำเข้าความก้าวหน้าแล้ว", "Progress imported.", "学习进度已导入。"));
    } catch (error) {
      setMessage(error instanceof ImportStorageError && !error.recovered
        ? tr(lang, "คืนค่าได้ไม่ครบ ดาวน์โหลดสำเนาก่อนนำเข้าไว้", "Some previous values could not be restored. Download the recovery copy.", "部分旧数据未能恢复。请下载恢复副本。")
        : tr(lang, "บันทึกไฟล์นี้ไม่ได้ ข้อมูลเดิมยังอยู่", "Could not apply this file. Your previous data is intact.", "无法应用此文件，原有数据仍保留。"));
    }
  };
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const downloadRecovery = () => {
    try {
      const raw = localStorage.getItem(RECOVERY_KEY);
      if (raw) downloadFile("constitution-import-recovery.json", raw);
      else setRecoveryMessage(tr(lang, "ยังไม่มีสำเนากู้คืน", "No recovery copy yet.", "暂无恢复副本。"));
    } catch {
      setRecoveryMessage(tr(lang, "อ่านสำเนากู้คืนไม่ได้", "The recovery copy could not be read.", "无法读取恢复副本。"));
    }
  };
  const download = () => {
    try {
      const backup = createBackup(
        progress,
        marks,
        annotations,
        localStorage.getItem(REFLECTION_KEY),
        read,
        {
          pokklong: loadPokklongProgress(),
          blind: localStorage.getItem("constitution-blind-v1"),
          mixed: localStorage.getItem(MIXED_CHECKPOINT),
          timed: localStorage.getItem(EXAM_CHECKPOINT),
          cases: {
            signatures: null,
            sponsors: null,
            court: null,
            ...Object.fromEntries(caseStudies.map(({ id }) => [
              id, JSON.parse(localStorage.getItem(CASE_PROGRESS_PREFIX + id) ?? "null"),
            ])),
          },
        },
      );
      downloadFile("constitution-progress.json", JSON.stringify(backup, null, 2));
      setMessage(
        tr(
          lang,
          "ดาวน์โหลดสำเนาสมุดแล้ว",
          "Notebook backup downloaded.",
          "学习笔记备份已下载。",
        ),
      );
    } catch {
      setMessage(
        tr(
          lang,
          "ส่งออกไม่สำเร็จ อ่านบันทึกในเครื่องไม่ได้ ข้อมูลเดิมยังอยู่",
          "Export failed: saved notes could not be read. Existing data is preserved.",
          "导出失败：无法读取设备笔记，原数据仍保留。",
        ),
      );
    }
  };
  return (
    <>
      <div className="intro-copy">
        <StudyArt scene="settings" />
        <div className="intro-text">
          <h1>
            {tr(
              lang,
              "บนเครื่อง\nของคุณ",
              "Your own\nnotebook.",
              "学习笔记备份",
            )}
          </h1>
        </div>
      </div>
      <div className="notebook-transfer">
        <p className="micro">{tr(lang,
          "เก็บสำเนาคำตอบ โน้ต โจทย์ติ๊กกี้ และข้อสอบที่ทำค้างไว้ เพื่อนำไปเปิดบนอีกเครื่อง",
          "Take your answers, notes, Tikki cases and unfinished exams to another device.",
          "备份答案、笔记、蒂基案例和未完成的试卷，即可带到另一台设备。")}</p>
        <div className="settings-actions">
          <button className={preview ? undefined : "primary"} onClick={download} disabled={!ready}>
            {tr(lang, "ดาวน์โหลดสำเนาสมุด", "Download notebook backup", "下载学习笔记备份")}
          </button>
          <label className="button import-file">
            {tr(lang, "เปิดไฟล์สำเนา", "Open a backup file", "打开备份文件")}
            <input ref={fileInput} type="file" className="sr-only" accept="application/json,.json" disabled={!ready || loadingFile}
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void readFile(file);
              }} />
          </label>
        </div>
        {preview && <div className="notice" role="group" aria-label={tr(lang, "ตรวจไฟล์ก่อนนำเข้า", "Review backup before restoring", "恢复前查看备份")}>
          <p className="backup-filename" tabIndex={-1} ref={previewHeading}><strong>{preview.name}</strong></p>
          {preview.kind === "backup" && <p className="micro">{tr(lang,
            `ตอบแล้ว ${Object.keys(preview.data.progress.questions).length} ข้อ · โน้ต ${Object.keys(preview.data.annotations ?? {}).length} มาตรา`,
            `${Object.keys(preview.data.progress.questions).length} answered · ${Object.keys(preview.data.annotations ?? {}).length} sections with notes`,
            `已答 ${Object.keys(preview.data.progress.questions).length} 题 · ${Object.keys(preview.data.annotations ?? {}).length} 条有笔记`)}</p>}
          {preview.kind === "backup" && preview.data.timed && <p className="micro">{tr(lang,
            "มีข้อสอบค้างอยู่ ใช้เวลาสิ้นสุดเดิม",
            "Includes a timed paper with its original deadline.",
            "含未完成的计时试卷，沿用原截止时间。")}</p>}
          <p>{tr(lang, "ข้อมูลในไฟล์จะแทนที่ข้อมูลส่วนเดียวกันบนเครื่องนี้ สมุดจะเก็บสำเนาก่อนนำเข้า", "The file replaces the corresponding data on this device. The notebook keeps a pre-import copy.", "文件将替换本设备上的对应数据。系统会保留导入前的副本。")}</p>
          <div className="settings-actions">
            <button className="primary" onClick={restore}>{tr(lang, "นำเข้าข้อมูล", "Restore notebook", "恢复学习笔记")}</button>
            <button onClick={() => { setPreview(null); fileInput.current?.focus(); }}>{tr(lang, "ยกเลิก", "Cancel", "取消")}</button>
          </div>
        </div>}
        {message && <p role="status" className="micro">{message}</p>}
      </div>
      <div className="source-card">
        <h2>{tr(lang, "ติดตั้งบน iPad", "Install on iPad", "安装到iPad")}</h2>
        <p>
          {tr(
            lang,
            "เปิดเว็บนี้ใน Safari → แตะปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม เปิดจากไอคอนเพื่อเรียนแบบเต็มจอ",
            "Open this site in Safari → Share → Add to Home Screen. Open the icon for a full-screen study session.",
            "在Safari打开此网站 → 分享 → 添加到主屏幕。点击图标即可全屏学习。",
          )}
        </p>
        <p className="micro">
          {tr(
            lang,
            "เมื่อสถานะด้านล่างพร้อมแล้ว จะอ่าน ค้น และฝึกตอบได้ออฟไลน์ เสียงที่เลือกบันทึกไว้จะฟังได้ออฟไลน์ด้วย ส่วนเสียงวุฒิสภาและการพูดค้นหาอาจต้องใช้อินเทอร์เน็ต",
            "Once the status below is ready, reading, search and practice work offline. Audio saved for offline use works too. Senate recordings and browser voice search may need internet access.",
            "下方显示准备完成后，可离线阅读、搜索和练习。保存到离线的录音也可播放。参议院录音及浏览器语音搜索可能需要网络。",
          )}
        </p>
        <p className="notice offline-install-status" role="status">
          {offline === "ready"
            ? tr(
                lang,
                "พร้อมเรียนออฟไลน์แล้ว",
                "Ready for offline study",
                "已准备好离线学习",
              )
            : offline === "loading"
              ? tr(
                  lang,
                  "กำลังบันทึกชุดเรียนไว้บนเครื่อง…",
                  "Saving the study kit on this device…",
                  "正在将学习内容保存到设备…",
                )
              : tr(
                  lang,
                  "ยังไม่ได้บันทึกชุดเรียนออฟไลน์ ลองเปิดเว็บขณะมีอินเทอร์เน็ตอีกครั้ง",
                  "Offline kit is not saved yet. Reopen while connected to try again.",
                  "离线内容尚未保存，请联网重新打开网站。",
                )}
        </p>
      </div>
      <div className="source-card settings-card">
        <h2>
          {tr(lang, "อ่านสบายขึ้น", "Read more comfortably", "更舒适地阅读")}
        </h2>
        <label className="setting-label">
          <input
            type="checkbox"
            checked={large}
            onChange={(e) => setLarge(e.target.checked)}
          />
          {tr(lang, "ตัวอักษรใหญ่", "Larger text", "大字模式")}
        </label>
        <p>
          {tr(
            lang,
            "ตัวอักษรทั้งเล่มใหญ่ขึ้นบนเครื่องนี้",
            "Text across the notebook gets larger on this device.",
            "这台设备上，整本笔记的字都会变大。",
          )}
        </p>
        <fieldset className="theme-choices">
          <legend>{tr(lang, "สีหน้าจอ", "Screen colours", "屏幕配色")}</legend>
          {(["auto", ...THEMES] as ThemeChoice[]).map((t) => (
            <label className="setting-label" key={t}>
              <input
                type="radio"
                name="theme"
                checked={theme.choice === t}
                onChange={() => theme.choose(t)}
              />
              {THEME_NAME[t][lang]}
            </label>
          ))}
        </fieldset>
        <p>
          {tr(
            lang,
            "กลางคืนใช้โหมดกลางคืนหรือถนอมสายตา แสงจะไม่แยงตา ตามอุปกรณ์จะเปลี่ยนเองตามการตั้งค่าของเครื่อง",
            "At night, Dark or Mild is easier on the eyes. Match device follows this device's own setting.",
            "夜里用深色或柔和模式更护眼。“跟随设备”会按本机设置自动切换。",
          )}
        </p>
      </div>
      <div className="source-card">
        <h2>{tr(lang, "ค้นด้วยเสียง", "Search by voice", "语音搜索")}</h2>
        <p>
          {tr(
            lang,
            "พูดค้นหาได้จากช่องค้นมาตรา บน iPad ใช้ปุ่มไมโครโฟนของแป้นพิมพ์ได้ด้วย",
            "Speak into section search. On iPad, you can also use the keyboard microphone.",
            "在条文搜索中使用语音，也可使用iPad键盘麦克风。",
          )}
        </p>
      </div>
      <div className="source-card">
        <h2>
          {tr(lang, "เก็บความก้าวหน้า", "Keep your progress", "保存学习进度")}
        </h2>
        <p>
          {tr(
            lang,
            "ไม่มีบัญชี ไม่มีการส่งคะแนนไปที่เซิร์ฟเวอร์ เครื่องแต่ละเครื่องมีความก้าวหน้าของตัวเอง ส่งออกไว้ได้ เผื่อเบราว์เซอร์ลบข้อมูล",
            "No account. Scores are not sent to a server. Each device has its own progress. Export a copy in case your browser clears its data.",
            "无需账号，成绩不会发送到服务器。每台设备单独记录进度。可导出备份，避免浏览器清除数据。",
          )}
        </p>
        <p><Link href="/polls/">{tr(lang,"ส่งออกคำตอบโพลจากหน้าโพลแยกต่างหาก","Export private poll answers separately on the polls page","私人问卷答案须在问卷页单独导出")} →</Link></p>
        <p role="status" className="micro">{recoveryMessage}</p>
        <div className="settings-actions">
          <button onClick={downloadRecovery}>{tr(lang, "ดาวน์โหลดสำเนาก่อนนำเข้า", "Download pre-import copy", "下载导入前的副本")}</button>
        </div>
        <button onClick={() => setConfirm(true)}>
          {tr(
            lang,
            "เริ่มใหม่บนเครื่องนี้",
            "Start again on this device",
            "清除本设备进度",
          )}
        </button>
        {confirm && (
          <div className="notice" role="alert">
            <p>
              {tr(
                lang,
                "ลบทุกอย่างที่สมุดเก็บไว้บนเครื่องนี้? คำตอบ ไฮไลต์ โน้ต ประวัติการอ่าน ความคิดเรื่องการแก้รัฐธรรมนูญ คำตอบโพล ปกครอง และข้อสอบที่ทำค้างไว้ จะหายทั้งหมด สีหน้าจอและภาษายังอยู่ ส่งออกไว้ก่อนถ้าต้องการเก็บ",
                "Erase everything this notebook keeps on this device? Answers, highlights, notes, reading history, your amendment reflection, poll answers, Pokklong and any unfinished exam all go. Screen colours and language stay. Export first if you want to keep them.",
                "清除本笔记在这台设备上保存的全部内容？答案、标记、笔记、阅读记录、修宪思考、问卷回答、治理练习和未完成的考试都会删除。屏幕配色和语言保留。如需保留，请先导出。",
              )}
            </p>
            <button
              onClick={() => {
                try {
                  eraseLearnerData(localStorage);
                  document.cookie = "constitution-civic-room=; max-age=0; path=/; SameSite=Lax";
                } catch {}
                // Reload so no page keeps an old copy in memory and writes it back.
                location.reload();
              }}
            >
              {tr(lang, "ลบทั้งหมด", "Erase everything", "全部清除")}
            </button>{" "}
            <button onClick={() => setConfirm(false)}>
              {tr(lang, "ยกเลิก", "Cancel", "取消")}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
