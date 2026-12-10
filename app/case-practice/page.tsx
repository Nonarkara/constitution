import { caseStudies } from "@/lib/case-study";
import { caseClauses } from "@/lib/case-study-sources";
import { CasePractice } from "@/components/CasePractice";

export const metadata = {
  title: "ติ๊กกี้เปลี่ยนโจทย์ · One fact changes",
  description: "ลองตัดสินใจ ติ๊กกี้เปลี่ยนข้อเท็จจริงหนึ่งอย่าง แล้วกลับมาฝึกกับโจทย์ใหม่ตามมาตราเดิม",
  alternates: { canonical: "/case-practice/" },
};

export default function CasePracticePage() {
  return <CasePractice clauses={caseStudies.map(item => caseClauses(item.sections))} />;
}
