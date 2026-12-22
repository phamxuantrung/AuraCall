import { modelId } from "./models.js";
export const filters = {
  accent: [
    "Vùng miền",
    {
      northern: "Miền Bắc",
      central: "Miền Trung",
      southern: "Miền Nam",
      standard: "Phổ thông",
    },
  ],
  gender: ["Giới tính", { female: "Nữ", male: "Nam" }],
  age: [
    "Độ tuổi",
    { young: "Trẻ", middle_aged: "Trung niên", old: "Lớn tuổi" },
  ],
  use_cases: [
    "Phong cách",
    {
      conversational: "Hội thoại",
      narrative_story: "Kể chuyện",
      informative_educational: "Thuyết minh",
      social_media: "Mạng xã hội",
      advertisement: "Quảng cáo",
      entertainment_tv: "Giải trí",
    },
  ],
  descriptives: [
    "Sắc thái",
    {
      gentle: "Dịu dàng",
      soft: "Mềm mại",
      calm: "Điềm tĩnh",
      casual: "Đời thường",
      pleasant: "Dễ nghe",
      upbeat: "Vui tươi",
      confident: "Tự tin",
      professional: "Chuyên nghiệp",
      deep: "Trầm",
      husky: "Khàn nhẹ",
      relaxed: "Thư thái",
    },
  ],
};
export function libraryQuery(b) {
  const q = new URLSearchParams({
    language: "vi",
    page_size: "8",
    page: String(Number.isInteger(b.page) && b.page >= 0 ? b.page : 0),
  });
  for (const [key, [, options]] of Object.entries(filters))
    if (Object.hasOwn(options, b[key])) q.set(key, b[key]);
  if (typeof b.search === "string" && b.search.trim())
    q.set("search", b.search.trim().slice(0, 90));
  return q.toString();
}
export function voiceId(v) {
  if (typeof v !== "string" || !/^\w[\w-]{1,99}$/.test(v))
    throw Error("CRM: mã giọng không hợp lệ");
  return v;
}
export function sampleBody(b) {
  const { stability, similarity_boost, speed } = b;
  if (
    b.confirm !== true ||
    typeof b.text !== "string" ||
    !b.text.trim() ||
    b.text.length > 400 ||
    b.text.includes("{{") ||
    ![stability, similarity_boost, speed].every(Number.isFinite) ||
    stability < 0 ||
    stability > 1 ||
    similarity_boost < 0 ||
    similarity_boost > 1 ||
    speed < 0.7 ||
    speed > 1.2
  )
    throw Error(
      "CRM: kiểm tra lời đọc (1–400 ký tự, không có biến) và thông số giọng.",
    );
  return {
    text: b.text.trim(),
    language_code: "vi",
    model_id: modelId(b.model_id),
    voice_settings: { stability, similarity_boost, speed },
  };
}
