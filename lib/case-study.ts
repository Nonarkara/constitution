import type { Text } from "./i18n.ts";

const t = (th: string, en: string, zh: string): Text => ({ th, en, zh });
const prompt = (th: string, en: string, zh: string, correct: 0 | 1) => ({
  text: t(th, en, zh), correct,
});
const amendment = t("ร่างแก้ไขรัฐธรรมนูญ", "Constitutional amendment", "宪法修正案");
const ordinary = t("ร่างกฎหมายทั่วไป", "Ordinary bill", "普通法律案");
const organic = t("ร่างกฎหมายประกอบรัฐธรรมนูญ", "Organic bill", "组织法案");
const hearing = t("ฟังพยานต่อ", "Keep hearing evidence", "继续听取证言");
const judgment = t("พิพากษาคดี", "Deliver judgment", "作出判决");

export const caseStudies = [
  {
    id: "signatures",
    title: t("รายชื่อเท่าเดิม พอไหม", "Same signatures. Still enough?", "签名数一样，还够吗？"),
    action: t("ลองโจทย์เข้าชื่อ", "Try a petition case", "试做联署案例"),
    art: "/illustrations/tikki-practice-pastel.webp",
    sections: [133, 256],
    setup: t("ติ๊กกี้หยิบรายชื่อกองเดิมมาใช้ ลองดูว่าปกร่างเขียนว่าอะไร", "Tikki keeps the stack of signatures. Take a look at the cover sheet.", "蒂基拿出同一叠签名。先看看封面写的是什么。"),
    constant: t("ผู้มีสิทธิ 12,000 คน", "12,000 eligible voters", "12,000名合格选民"),
    cards: [t("ร่างกฎหมายว่าด้วยสิทธิในหมวด 3", "A bill on Chapter III rights", "涉及第三章权利的法律案"), amendment],
    lesson: [
      prompt("รายชื่อถึงเกณฑ์สำหรับเสนอร่างกฎหมายนี้ไหม", "Do the signatures meet the threshold to introduce this bill?", "签名数达到提出这项法律案的门槛了吗？", 0),
      prompt("รายชื่อถึงเกณฑ์สำหรับเสนอร่างแก้รัฐธรรมนูญไหม", "Do the signatures meet the threshold to propose this amendment?", "签名数达到提出这项宪法修正案的门槛了吗？", 1),
    ],
    choices: [t("ถึงเกณฑ์", "Meets the threshold", "达到门槛"), t("ยังไม่ถึงเกณฑ์", "Falls short", "未达到门槛")],
    reasons: [
      t("ประเภทของร่าง", "The type of proposal", "议案的类型"),
      t("จำนวนเขตเลือกตั้งที่ร่วมลงชื่อ", "How many constituencies the signers represent", "签名人来自多少选区"),
    ],
    reason: 0,
    probes: [
      prompt("ผู้มีสิทธิ 45,000 คนลงชื่อเสนอร่างแก้ไขรัฐธรรมนูญ เฉพาะจำนวนรายชื่อ ถึงเกณฑ์ไหม", "45,000 eligible voters sign a constitutional amendment proposal. Do they meet the signature threshold?", "45,000名合格选民联署提出宪法修正案。只看签名数，达到门槛了吗？", 1),
      prompt("ผู้มีสิทธิ 10,000 คนลงชื่อเสนอร่างกฎหมายเรื่องหน้าที่ของรัฐตามหมวด 5 เฉพาะจำนวนรายชื่อ ถึงเกณฑ์ไหม", "10,000 eligible voters sign a bill on a Chapter V duty of the State. Do they meet the signature threshold?", "10,000名合格选民联署提出一项涉及第五章国家义务的法律案。只看签名数，达到门槛了吗？", 0),
    ],
    rule: t("ดูประเภทของร่างก่อนนับชื่อ ร่างกฎหมายตามหมวด 3 หรือ 5 ใช้ผู้มีสิทธิเลือกตั้งอย่างน้อย 10,000 คน ส่วนร่างแก้รัฐธรรมนูญใช้ 50,000 คนตามช่องทางประชาชน", "Read the cover before counting the signatures. Eligible voters can use the citizen route with at least 10,000 signatures for a Chapter III or V bill and 50,000 for an amendment.", "先看议案类型，再数签名。走公民联署途径，第三章或第五章的法律案至少需10,000名合格选民，宪法修正案至少需50,000名。"),
  },
  {
    id: "sponsors",
    title: t("ส.ส. กลุ่มเดิม เสนอได้ไหม", "Same MPs. Can they file it?", "还是这几位议员，能提出议案吗？"),
    action: t("ลองโจทย์ผู้เสนอร่าง", "Try a bill-sponsor case", "试做提案资格案例"),
    art: "/illustrations/tikki-notes-pastel.webp",
    sections: [133, 131],
    setup: t("ติ๊กกี้ลองดูว่า ส.ส. กลุ่มนี้ยื่นร่างกฎหมายประเภทไหนได้บ้าง", "Tikki checks which drafts this group of MPs can introduce.", "蒂基想看看这组众议员可以提出哪类议案。"),
    constant: t("ส.ส. 20 คน จากสมาชิกที่มีอยู่ 500 คน", "20 of 500 sitting MPs", "现有500名众议员中的20人"),
    cards: [ordinary, organic],
    lesson: [
      prompt("จำนวน ส.ส. ถึงเกณฑ์เสนอร่างกฎหมายทั่วไปที่ไม่เกี่ยวด้วยการเงินไหม", "Do they meet the sponsor threshold for an ordinary non-money bill?", "这组议员人数达到提出非财政类普通法律案的门槛了吗？", 0),
      prompt("แล้วถ้าเป็นร่างกฎหมายประกอบรัฐธรรมนูญ จำนวน ส.ส. ถึงเกณฑ์ไหม", "For an organic bill, do they meet the sponsor threshold?", "如果换成组织法案，这组议员人数够吗？", 1),
    ],
    choices: [t("ถึงเกณฑ์", "Meets the threshold", "达到门槛"), t("ยังไม่ถึงเกณฑ์", "Falls short", "未达到门槛")],
    reasons: [
      t("ตำแหน่งในพรรคของ ส.ส. ที่ลงชื่อ", "The signers’ roles in their parties", "签名议员在党内的职务"),
      t("ประเภทของร่างและจำนวนสมาชิกที่มีอยู่", "The bill type and the number of sitting MPs", "议案类型与现有议员人数"),
    ],
    reason: 1,
    probes: [
      prompt("สภามีสมาชิกอยู่ 480 คน ส.ส. 48 คนจะเสนอร่างกฎหมายประกอบรัฐธรรมนูญ จำนวนถึงเกณฑ์ไหม", "The House has 480 sitting members. Do 48 MPs meet the threshold to introduce an organic bill?", "众议院现有480名议员。48名议员达到提出组织法案的人数门槛了吗？", 0),
      prompt("สภามีสมาชิกอยู่ 450 คน ส.ส. 44 คนจะเสนอร่างกฎหมายประกอบรัฐธรรมนูญ จำนวนถึงเกณฑ์ไหม", "The House has 450 sitting members. Do 44 MPs meet the threshold to introduce an organic bill?", "众议院现有450名议员。44名议员达到提出组织法案的人数门槛了吗？", 1),
    ],
    rule: t("ร่างกฎหมายทั่วไปใช้ ส.ส. อย่างน้อย 20 คน ร่างกฎหมายประกอบรัฐธรรมนูญใช้ไม่น้อยกว่าหนึ่งในสิบของ ส.ส. ที่มีอยู่", "An ordinary bill takes at least 20 MP sponsors. For an organic bill, count one tenth of the sitting House members.", "众议员提出普通法律案，至少需20人。提出组织法案，至少需众议院现有议员总数的十分之一。"),
  },
  {
    id: "court",
    title: t("ศาลทำอะไรต่อได้บ้าง", "Can the court act?", "原审法院能做什么？"),
    action: t("ลองโจทย์ศาล", "Try a court case", "试做法院案例"),
    art: "/illustrations/tikki-sources-pastel.webp",
    sections: [212],
    setup: t("ศาลส่งบทกฎหมายที่ต้องใช้ในคดีให้ศาลรัฐธรรมนูญวินิจฉัยตามมาตรา 212", "The trial court has sent a provision it must apply to the Constitutional Court under Section 212.", "原审法院依第212条，将案件须适用的一项法律规定移送宪法法院审查。"),
    constant: t("กำลังรอคำวินิจฉัย", "Ruling still pending", "宪法法院尚未裁决"),
    cards: [hearing, judgment],
    lesson: [
      prompt("ระหว่างรอคำวินิจฉัย ศาลฟังพยานต่อได้ไหม", "May the court keep hearing evidence while the ruling is pending?", "等待裁决期间，原审法院能继续听取证言吗？", 0),
      prompt("ระหว่างรอคำวินิจฉัย ศาลพิพากษาคดีได้เลยไหม", "May the court deliver judgment while the ruling is pending?", "裁决还没下来，原审法院能先作出判决吗？", 1),
    ],
    choices: [t("ทำได้", "It may proceed", "可以进行"), t("ต้องรอ", "It must wait", "必须等待")],
    reasons: [
      t("เป็นการพิจารณาคดีหรือการพิพากษา", "Whether the step is part of the hearing or is the judgment", "这一步属于继续审理还是作出判决"),
      t("ฝ่ายไหนเป็นผู้ยกข้อโต้แย้ง", "Which party challenged the provision", "哪一方对规定提出异议"),
    ],
    reason: 0,
    probes: [
      prompt("หลังส่งเรื่องตามมาตรา 212 ศาลรัฐธรรมนูญยังไม่วินิจฉัย ศาลเดิมจะอ่านคำพิพากษาคดีได้เลยไหม", "After a Section 212 referral, the Constitutional Court has yet to rule. May the referring court announce its judgment?", "依第212条移送后，宪法法院尚未裁决。原审法院可以先宣判吗？", 1),
      prompt("ระหว่างรอคำวินิจฉัยตามมาตรา 212 ศาลเดิมจะฟังคำเบิกความของผู้เชี่ยวชาญต่อได้ไหม", "While awaiting the Section 212 ruling, may the referring court hear testimony from an expert witness?", "在等待第212条所指裁决期间，原审法院可以继续听取专家证言吗？", 0),
    ],
    rule: t("มาตรา 212 ให้ศาลพิจารณาคดีต่อได้ แต่ต้องรอคำวินิจฉัยของศาลรัฐธรรมนูญก่อนพิพากษา", "Section 212 lets the court continue hearing the case. It must wait for the Constitutional Court’s ruling before delivering judgment.", "第212条允许原审法院继续审理。作出判决须等宪法法院裁决。"),
  },
] as const;

export type CaseStudy = (typeof caseStudies)[number];
export type CaseId = CaseStudy["id"];
export const caseHref = (id: CaseId) => `/case-practice/?case=${id}`;

// Each item teaches the distinction in that case. A shared section number is insufficient.
export const casePracticeIds = {
  signatures: ["s133-a", "civic-11"],
  sponsors: ["s131-a"],
  court: ["c11-05", "comp-04"],
} as const satisfies Record<CaseId, readonly string[]>;

export function caseForQuestion(id: string) {
  return caseStudies.find(item => casePracticeIds[item.id].some(question => question === id));
}
