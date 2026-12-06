import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "로그인 · 명함 네트워크",
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <h1 className="mb-2 text-2xl font-bold">명함 네트워크</h1>
      <p className="mb-8 text-sm text-gray-500">내 계정으로 로그인해 주세요.</p>
      <LoginForm />
    </main>
  );
}
