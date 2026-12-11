import { casePracticeIds, type CaseId } from "./case-study.ts";
import type { Question } from "./learning.ts";

const ordinaryBill: Question = {
  id: "tikki-comparison-ordinary",
  chapter: 7,
  sections: [133],
  prompt: {
    th: "ส.ส. 21 คนจะเข้าชื่อเสนอร่างกฎหมายทั่วไปที่ไม่เกี่ยวด้วยการเงิน เฉพาะจำนวนผู้เสนอ ถึงเกณฑ์ไหม",
    en: "Twenty-one MPs want to introduce an ordinary non-money bill. Do they meet the sponsor threshold?",
    zh: "21名众议员拟提出一项普通非财政法案。提案人数达到门槛了吗？",
  },
  choices: [
    { th: "ถึงเกณฑ์ เพราะต้องมี ส.ส. อย่างน้อย 20 คน", en: "Yes. The threshold is 20 MPs.", zh: "达到了，至少需要20名众议员。" },
    { th: "ยังไม่ถึงเกณฑ์ เพราะต้องมี ส.ส. อย่างน้อย 50 คน", en: "No. The threshold is 50 MPs.", zh: "未达到，至少需要50名众议员。" },
  ],
  answer: 0,
  explanation: {
    th: "มาตรา 133 (2) ให้ ส.ส. อย่างน้อย 20 คนเสนอร่างกฎหมายทั่วไปได้ ส่วนร่างกฎหมายประกอบรัฐธรรมนูญใช้หนึ่งในสิบของ ส.ส. ที่มีอยู่ตามมาตรา 131 (2)",
    en: "Section 133(2) requires at least 20 MPs for an ordinary bill. Under section 131(2), an organic bill requires at least one tenth of the sitting MPs.",
    zh: "根据第133条第2项，普通法案至少须由20名众议员提出。根据第131条第2项，组织法案至少须由现任众议员总数的十分之一提出。",
  },
};

const hearing: Question = {
  id: "tikki-comparison-hearing",
  chapter: 11,
  sections: [212],
  prompt: {
    th: "ศาลส่งเรื่องไปตามมาตรา 212 แล้ว ระหว่างรอคำวินิจฉัย ศาลเลื่อนวันฟังพยานได้ไหม",
    en: "After a Section 212 referral, may the court reschedule a witness hearing while the ruling is pending?",
    zh: "依第212条移送审查后，等待裁决期间，原审法院能调整证人出庭日期吗？",
  },
  choices: [
    { th: "ได้ ศาลยังดำเนินกระบวนพิจารณาต่อได้", en: "Yes. The court may continue the proceedings.", zh: "可以。原审法院可继续审理。" },
    { th: "ไม่ได้ ศาลต้องหยุดกระบวนพิจารณาทั้งหมด", en: "No. The court must stop all proceedings.", zh: "不可以。原审法院必须停止全部审理程序。" },
  ],
  answer: 0,
  explanation: {
    th: "มาตรา 212 ให้ศาลดำเนินกระบวนพิจารณาต่อได้ สิ่งที่ต้องรอคือการพิพากษาคดี",
    en: "Section 212 permits the proceedings to continue. The court must wait before delivering judgment.",
    zh: "第212条允许原审法院继续审理，但须等待宪法法院裁决后才能判决。",
  },
};

export function comparisonQuestions(id: CaseId, bank: readonly Question[]) {
  const questions = casePracticeIds[id].map(key => {
    const question = bank.find(q => q.id === key);
    if (!question) throw new Error(`Missing comparison question ${key}`);
    return question;
  });
  if (id === "sponsors") questions.push(ordinaryBill);
  if (id === "court") return [questions[0], hearing];
  return questions;
}
