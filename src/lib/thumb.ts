// 명함첩 목록용 작은 사진(썸네일) 경로 규칙: 앞면 사진 이름 뒤에 ".thumb"
// 예) uid/카드id/front.jpg → uid/카드id/front.thumb.jpg
// (DB에 따로 저장하지 않고, 앞면 사진 경로에서 바로 계산한다)
export function thumbPathOf(path: string) {
  return path.replace(/\.jpg$/i, "") + ".thumb.jpg";
}

// 사진을 지울 때 썸네일도 함께 지우도록 목록에 덧붙인다
export function withThumbs(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  return [...list, ...list.map(thumbPathOf)];
}
