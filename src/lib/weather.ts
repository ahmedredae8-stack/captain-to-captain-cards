/**
 * weather.ts — الطقس العام للعبة (المطر والبرق) + إصلاح السفن بالجواهر.
 * الأدمن يغيّر الطقس من لوحة الإدارة، وكل اللاعبين يرونه لحظياً في كل محيط.
 * يتطلب ملف drizzle/migrations/0010_weather_and_gem_repair.sql — بدونه يبقى الطقس صافياً.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { economyError, type RpcResult } from "@/lib/economy";
import { globalRefresh } from "@/hooks/usePlayer";

/** off = صافي دائماً · on = مطر مستمر · auto = مطر عشوائي يأتي ويذهب أثناء اللعب */
export type WeatherMode = "off" | "on" | "auto";
export type Weather = { mode: WeatherMode; rain: number; lightning: boolean };
export const DEFAULT_WEATHER: Weather = { mode: "off", rain: 0.7, lightning: true };

const db = supabase as unknown as { from: (t: string) => any; rpc: (fn: string, args: object) => Promise<{ data: unknown; error: unknown }> };

function parse(v: unknown): Weather {
  const o = (v ?? {}) as Partial<Weather>;
  const mode: WeatherMode = o.mode === "on" || o.mode === "auto" ? o.mode : "off";
  const rain = Math.min(1, Math.max(0.1, Number(o.rain) || DEFAULT_WEATHER.rain));
  return { mode, rain, lightning: o.lightning !== false };
}

export async function loadWeather(): Promise<Weather> {
  try {
    const { data, error } = await db.from("game_settings").select("value").eq("key", "weather").maybeSingle();
    if (error || !data) return DEFAULT_WEATHER;
    return parse((data as { value: unknown }).value);
  } catch { return DEFAULT_WEATHER; }
}

/** الطقس الحالي ويتحدث لحظياً عند تغييره من لوحة الأدمن. */
export function useWeather(): Weather {
  const [w, setW] = useState<Weather>(DEFAULT_WEATHER);
  useEffect(() => {
    let alive = true;
    void loadWeather().then((v) => { if (alive) setW(v); });
    const ch = supabase
      .channel(`weather-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "game_settings", filter: "key=eq.weather" } as never,
        (payload: { new?: { value?: unknown } }) => { if (payload.new?.value) setW(parse(payload.new.value)); })
      .subscribe();
    return () => { alive = false; void supabase.removeChannel(ch); };
  }, []);
  return w;
}

export async function adminSetWeather(w: Weather): Promise<RpcResult<Weather>> {
  const { data, error } = await db.rpc("admin_set_weather", { _mode: w.mode, _rain: w.rain, _lightning: w.lightning });
  if (error) return { ok: false, error: economyError(error) };
  return { ok: true, data: parse(data) };
}

/* ───────── إصلاح السفينة بالجواهر ───────── */

/** نفس معادلة الخادم: جوهرة لكل 10% صحة ناقصة (أقل شيء 1، الغارقة بالكامل 10). */
export function gemRepairCost(missing: number, maxHp: number) {
  if (missing <= 0) return 0;
  return Math.max(1, Math.ceil((missing / Math.max(1, maxHp)) * 10));
}

export async function repairShipWithGems(playerId: string, berth: number): Promise<RpcResult<number>> {
  const { data, error } = await db.rpc("ocean_repair_gems", { _player: playerId, _berth: berth });
  if (error) {
    const raw = String((error as { message?: string })?.message ?? "");
    if (raw.includes("Could not find the function") || raw.includes("PGRST202")) {
      return { ok: false, error: "قاعدة البيانات تحتاج تحديث: شغّل ملف 0010_weather_and_gem_repair.sql في Supabase" };
    }
    return { ok: false, error: economyError(error) };
  }
  void globalRefresh();
  return { ok: true, data: Number(data) || 0 };
}
