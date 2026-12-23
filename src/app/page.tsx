import Link from "next/link";
import ownerRecapRaw from "@/data/owner-recap.json";
import { RecapDataSchema } from "@/types/recap";
import { RecapExperience } from "@/components/recap/RecapExperience";

export default function HomePage() {
  const parsed = RecapDataSchema.safeParse(ownerRecapRaw);

  if (!parsed.success) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full rounded-3xl p-8 frame-nang-som space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-[#E63946] font-bold">
            Bon Bon Chở Tết • Bính Ngọ 2026
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#231F20]">
            Dữ liệu chuyến xe mẫu chưa hợp lệ
          </h1>
          <p className="text-sm text-[#5C534E]">
            Vui lòng kiểm tra lại tệp{" "}
            <code className="font-mono text-xs bg-[#FFF4DA] px-1.5 py-0.5 rounded">
              src/data/owner-recap.json
            </code>{" "}
            hoặc tự tạo một chuyến xe Tết mới của riêng bạn.
          </p>
          <div className="pt-2">
            <Link
              href="/create"
              className="inline-flex items-center justify-center rounded-2xl border-2 border-[#231F20] bg-[#E63946] px-5 py-3 text-sm font-bold text-[#FFFBF0] shadow-festive hover:bg-[#d32f3d] transition-colors"
            >
              Tạo chuyến xe Tết của riêng bạn
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return <RecapExperience data={parsed.data} slug="home" />;
}
