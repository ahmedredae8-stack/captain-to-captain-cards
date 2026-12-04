/**
 * gear.ts — مخزن العتاد الحقيقي من قاعدة البيانات:
 * ما تملكه من المتجر (player_items)، العتاد النشط (player_loadout)، والطاقم المفعّل (crew_assignments).
 * كل شراء/تجهيز/تفعيل يتم عبر دوال الخادم في ملفي 0006 و0007.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { economyError, type RpcResult } from "@/lib/economy";
import { globalRefresh } from "@/hooks/usePlayer";
import { itemById, type GearSlot, type StoreItem } from "@/lib/storeCatalog";

export const GEAR_UPDATED = "tos:gear-updated";

export type CrewAssignment = {
  id: string;
  item_id: string;
  role: string;
  power: number;
  owner_id: string;
  target_id: string;
  berth: number;
  starts_at: string;
  expires_at: string;
};

export type GearState = {
  items: Record<string, number>;
  loadout: Partial<Record<GearSlot, string>>;
  loading: boolean;
};

const db = supabase as unknown as {
  from: (t: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
};

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<RpcResult<T>> {
  const { data, error } = await db.rpc(fn, args);
  if (error) return { ok: false, error: economyError(error) };
  void globalRefresh();
  window.dispatchEvent(new Event(GEAR_UPDATED));
  return { ok: true, data: data as T };
}

export const buyStoreItem = (item: string, qty = 1) => call<{ item: string; qty: number; gems: number }>("buy_store_item", { _item: item, _qty: qty });
export const equipGear = (item: string) => call<string>("equip_gear", { _item: item });
export const unequipGear = (slot: GearSlot) => call<null>("unequip_gear", { _slot: slot });
export const hireCrew = (item: string, target: string | null, berth: number) =>
  call<{ role: string; expires_at?: string; hp?: number; healed?: number }>("hire_crew", { _item: item, _target: target, _berth: berth });
export const sendGift = (target: string, amount: number) => call<number>("send_gift", { _target: target, _amount: amount });

/** ما يملكه اللاعب من المتجر + عتاده النشط، يتحدث لحظيًا. */
export function useGear(playerId: string | null | undefined): GearState & { reload: () => void } {
  const [state, setState] = useState<GearState>({ items: {}, loadout: {}, loading: true });
  const load = useCallback(async () => {
    if (!playerId) { setState({ items: {}, loadout: {}, loading: false }); return; }
    const [{ data: items }, { data: loadout }] = await Promise.all([
      db.from("player_items").select("item_id,qty").eq("player_id", playerId),
      db.from("player_loadout").select("slot,item_id").eq("player_id", playerId),
    ]);
    const itemMap: Record<string, number> = {};
    for (const r of (items ?? []) as { item_id: string; qty: number }[]) if (r.qty > 0) itemMap[r.item_id] = r.qty;
    const lo: Partial<Record<GearSlot, string>> = {};
    for (const r of (loadout ?? []) as { slot: GearSlot; item_id: string }[]) lo[r.slot] = r.item_id;
    setState({ items: itemMap, loadout: lo, loading: false });
  }, [playerId]);

  useEffect(() => {
    void load();
    const onUpdate = () => void load();
    window.addEventListener(GEAR_UPDATED, onUpdate);
    if (!playerId) return () => window.removeEventListener(GEAR_UPDATED, onUpdate);
    // اشتراك واحد بكل الـ callbacks قبل subscribe()
    const ch = supabase
      .channel(`gear-${playerId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "player_items", filter: `player_id=eq.${playerId}` } as never, onUpdate)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "player_loadout", filter: `player_id=eq.${playerId}` } as never, onUpdate)
      .subscribe();
    return () => { window.removeEventListener(GEAR_UPDATED, onUpdate); void supabase.removeChannel(ch); };
  }, [load, playerId]);

  return { ...state, reload: () => void load() };
}

/**
 * منتج اللمعة النشط لأي قبطان (لك أو لمن تزوره). العتاد النشط مقروء للجميع،
 * فيرى كل الزوار لمعة سفن صاحب المحيط، وتتحدث لحظيًا عند تفعيلها أو إزالتها.
 */
export function usePlayerShine(playerId: string | null | undefined): StoreItem | null {
  const [itemId, setItemId] = useState<string | null>(null);
  useEffect(() => {
    if (!playerId) { setItemId(null); return; }
    let alive = true;
    const load = async () => {
      const { data } = await db.from("player_loadout").select("item_id").eq("player_id", playerId).eq("slot", "shine").maybeSingle();
      if (alive) setItemId((data as { item_id?: string } | null)?.item_id ?? null);
    };
    void load();
    const onUpdate = () => void load();
    window.addEventListener(GEAR_UPDATED, onUpdate);
    const ch = supabase
      .channel(`shine-${playerId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "player_loadout", filter: `player_id=eq.${playerId}` } as never, onUpdate)
      .subscribe();
    return () => { alive = false; window.removeEventListener(GEAR_UPDATED, onUpdate); void supabase.removeChannel(ch); };
  }, [playerId]);
  return itemById(itemId) ?? null;
}

/** الطاقم المفعّل على أرصفة محيط قبطان (لك أو لغيرك). */
export function useCrewOn(targetId: string | null | undefined) {
  const [rows, setRows] = useState<CrewAssignment[]>([]);
  useEffect(() => {
    if (!targetId) { setRows([]); return; }
    let alive = true;
    const load = async () => {
      const { data } = await db.from("crew_assignments").select("*").eq("target_id", targetId).gt("expires_at", new Date().toISOString());
      if (alive) setRows((data ?? []) as CrewAssignment[]);
    };
    void load();
    const onUpdate = () => void load();
    window.addEventListener(GEAR_UPDATED, onUpdate);
    const ch = supabase
      .channel(`crew-${targetId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "crew_assignments", filter: `target_id=eq.${targetId}` } as never, onUpdate)
      .subscribe();
    const t = window.setInterval(onUpdate, 60_000);
    return () => { alive = false; window.clearInterval(t); window.removeEventListener(GEAR_UPDATED, onUpdate); void supabase.removeChannel(ch); };
  }, [targetId]);
  return rows;
}

export function timeLeftLabel(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "انتهى";
  const m = Math.ceil(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}س ${m % 60}د` : `${m}د`;
}
