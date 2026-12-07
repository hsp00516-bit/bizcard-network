// 링크가 틀렸거나, 꺼졌거나, 바뀐 경우
export default function PublicCardNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-2 px-6 py-24 text-center">
      <p className="text-lg font-bold">명함을 찾을 수 없어요</p>
      <p className="text-sm text-gray-500">링크가 바뀌었거나 더 이상 공개하지 않는 명함이에요.</p>
    </main>
  );
}
