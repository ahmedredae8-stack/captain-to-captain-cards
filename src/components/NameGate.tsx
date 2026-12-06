import { AuthPanel } from "@/components/CaptainGate";
import type { Player } from "@/lib/player";

/** صفحة /auth تستخدم نفس بوابة القبطان (اسم، بريد، جوجل، كيف ألعب) حتى تبقى التجربة واحدة. */
export function NameGate({ onReady }: { onReady: (p: Player) => void }) {
  return (
    <div className="relative z-10 grid w-full place-items-center p-4" dir="rtl">
      <AuthPanel onReady={onReady} />
    </div>
  );
}
