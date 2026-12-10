import corpus from "../data/constitution.json" with { type: "json" };

const clauses = {
  131: "สมาชิกสภาผู้แทนราษฎรจำนวนไม่น้อยกว่าหนึ่งในสิบของจำนวนสมาชิกทั้งหมดเท่าที่มีอยู่",
  133: "สมาชิกสภาผู้แทนราษฎรจำนวนไม่น้อยกว่ายี่สิบคน",
  212: "ให้ศาลดำเนินการพิจารณาต่อไปได้แต่ให้รอการพิพากษาคดีไว้ชั่วคราว จนกว่าจะมีคำวินิจฉัยของศาลรัฐธรรมนูญ",
  256: "ประชาชนผู้มีสิทธิเลือกตั้งจำนวนไม่น้อยกว่าห้าหมื่นคน",
} as const;
const citizenBill = "ผู้มีสิทธิเลือกตั้งจำนวนไม่น้อยกว่าหนึ่งหมื่นคนเข้าชื่อเสนอกฎหมายตามหมวด ๓ สิทธิและเสรีภาพของปวงชนชาวไทย หรือหมวด ๕ หน้าที่ของรัฐ";

export function caseClauses(sections: readonly (keyof typeof clauses)[]) {
  return sections.map(section => {
    const { url, pages } = corpus.sections[section - 1].source.th;
    return {
      section,
      excerpt: section === 133 && sections.includes(256) ? citizenBill : clauses[section],
      url: `${url}#page=${pages[0]}`,
    };
  });
}
