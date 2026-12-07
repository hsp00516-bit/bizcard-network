// 이름 첫 글자로 ㄱㄴㄷ 색인 묶음을 정한다. 쌍자음(ㄲ·ㄸ…)은 홑자음에 함께 넣는다.
const CHO = ["ㄱ", "ㄱ", "ㄴ", "ㄷ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅂ", "ㅅ", "ㅅ", "ㅇ", "ㅈ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const JAMO: Record<string, string> = { ㄲ: "ㄱ", ㄸ: "ㄷ", ㅃ: "ㅂ", ㅆ: "ㅅ", ㅉ: "ㅈ" };

export const INDEX_ORDER = [
  "ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "#",
];

export function indexKeyOf(name: string) {
  const ch = name.trim().charAt(0);
  if (!ch) return "#";
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return CHO[Math.floor((code - 0xac00) / 588)];
  if (CHO.includes(ch)) return ch;
  if (JAMO[ch]) return JAMO[ch];
  const upper = ch.toUpperCase();
  if (upper >= "A" && upper <= "Z") return upper;
  return "#";
}
