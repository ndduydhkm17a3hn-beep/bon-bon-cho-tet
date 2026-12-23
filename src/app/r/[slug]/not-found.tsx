import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";

export default function RecapNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFBF0] px-4 py-12 text-[#231F20]">
      <div className="w-full max-w-lg rounded-3xl border-2 border-[#231F20] bg-white p-8 text-center shadow-festive">
        <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#231F20] bg-[#FFF4DA] font-display text-3xl font-extrabold text-[#E63946] shadow-festive-sm">
          404
        </div>

        <h1 className="mt-5 font-display text-2xl font-extrabold text-[#231F20] sm:text-3xl">
          Chuyến xe Tết này chưa lăn bánh
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-[#5C534E]">
          Đường dẫn Recap bạn vừa mở không tồn tại, đã bị chủ nhân xóa hoặc đã
          hết thời hạn lưu trữ 45 ngày. Bạn vẫn có thể ghé xem chuyến xe mẫu
          hoặc tự tạo ngay một chuyến xe của riêng mình!
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#231F20] bg-[#FFF4DA] px-5 py-3 font-display text-sm font-extrabold text-[#231F20] shadow-festive-sm transition-transform hover:-translate-y-0.5"
          >
            <ArrowLeft className="h-4 w-4" />
            Về chuyến xe mẫu
          </Link>

          <Link
            href="/create"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#231F20] bg-[#E63946] px-5 py-3 font-display text-sm font-extrabold text-white shadow-festive-sm transition-transform hover:-translate-y-0.5"
          >
            <Sparkles className="h-4 w-4" />
            Tạo chuyến xe của riêng bạn
          </Link>
        </div>
      </div>
    </main>
  );
}
