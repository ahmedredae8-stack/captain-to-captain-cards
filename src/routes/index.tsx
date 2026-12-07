import { supabase } from "@/integrations/supabase/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import "playroomkit/style.css";

import { IntroLoader } from "@/components/IntroLoader";
import { GameStore } from "@/components/GameStore";
import { AlertsWindow, InventoryWindow, RankingsWindow } from "@/components/DockWindows";
import { TribesPage } from "@/routes/tribes";
import { GameWindow } from "@/components/GameWindow";
import { TopHud } from "@/components/TopHud";
import { DailyReward } from "@/components/DailyReward";
import { PrivateMessageToast } from "@/components/PrivateMessageToast";
import { QuestBoard } from "@/components/QuestBoard";
import { CaptainGate } from "@/components/CaptainGate";
import { SeaStudio, loadStudio, hasSavedStudio, STUDIO_EVENT, type StudioConfig } from "@/components/SeaStudio";
import SeaScene, { type SeaEngine, type SeaParams } from "@/components/SeaScene";
import { SEA_WORLDS, SEA_WORLD_EVENT, getSeaWorld, loadSeaWorldId, saveSeaWorldId } from "@/lib/seaWorld";
import { BottomDock, type DockAction } from "@/components/BottomDock";
import { FishingFleet } from "@/components/FishingFleet";
import { CALIB_EVENT } from "@/components/FleetCalibrator";
import { usePlayer } from "@/hooks/usePlayer";
import { useStageScale } from "@/hooks/useStageScale";
import "@/styles/polish-v4.css";
import { saveSeaLookToAccount, saveThemeToAccount } from "@/lib/player";
import { canClaimDaily, equipShip, equippedShipId, levelFromXp, walletOf } from "@/lib/economy";
import { setGfxPaused } from "@/lib/perf";
import { isMuted, playAmbient, playSfx, setMuted, stopAllSounds } from "@/lib/sound";
import { FishMarket } from "@/routes/fish-market";
import { Shipyard } from "@/routes/shipyard";
import { ChatPage } from "@/routes/chat";
import { SettingsPage } from "@/routes/settings";
import { CaptainOceanVisit } from "@/components/CaptainOceanVisit";
import { BattleScreen } from "@/components/battle/BattleScreen";
import { KingOfSeasButton, prepareGame } from "@/components/royale/KingOfSeas";
import { KingOfSeas } from "@/components/royale/PlayroomKingOfSeas";
import { useDuelHub } from "@/components/DuelHub";
import { touchPresence } from "@/lib/player";
import { DuelRequests } from "@/components/DuelRequests";
import { isDecoy } from "@/components/LiveDuels";
import { activeFleetIds, fleetForShip, preloadCaptainOcean } from "@/lib/captainOcean";
import { fleetCatalog, getEquippedShip, getEquippedShipCode, setEquippedShipCode } from "@/lib/fleetCatalog";
import {
  currentPhase,
  defaultTheme,
  getAmbient,
  getTheme,
  hotspots,
  loadThemeId,
  msUntilNextPhase,
  saveThemeId,
} from "@/lib/themes";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "عرش البحار — Throne of Seas" },
      {
        name: "description",
        content:
          "خليج حي بخلفيات فيديو متحركة ودورة نهار وليل، مع سوق السمك وسوق السفن وشاشة تداول كاملة.",
      },
      { property: "og:title", content: "عرش البحار — Throne of Seas" },
      {
        property: "og:description",
        content:
          "خليج حي بخلفيات فيديو متحركة ودورة نهار وليل، مع سوق السمك وسوق السفن وشاشة تداول كاملة.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** Lively default swell for the home sea until the player saves a studio setup. */
const STORMY: SeaParams = { amp: 1.7, spd: 1.5, ref: 1.4, sun: 1, foam: 1.2, rip: 1.4 };

/** Every destination lives as a floating window over the living sea. */
type Win = "chat" | "settings" | "studio" | "fish" | "ship" | "trade-fish" | "trade-ship" | "stats" | "bag" | "alerts" | "enemies" | "tribe" | null;

function Index() {
  const stageHost = useStageScale();
  const { player, loading, setPlayer, refresh } = usePlayer();
  const [sound, setSound] = useState(true);
  const [intro, setIntro] = useState(true);
  const [themeId, setThemeId] = useState(defaultTheme.id);
  const [shopOpen, setShopOpen] = useState(false);
  const [royale, setRoyale] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [win, setWin] = useState<Win>(null);
  const [profile, setProfile] = useState<import("@/lib/player").Player | null>(null);
  const [foe, setFoe] = useState<import("@/lib/player").Player | null>(null);
  const [duel, setDuel] = useState<{ matchId: string; role: "host" | "guest" } | null>(null);
  // An empty matchId means the foe handed the duel to their AI captain: fight offline against a bot copy.
  const startDuel = (f: import("@/lib/player").Player, matchId: string, role: "host" | "guest") => { setWin(null); setProfile(null); setDuel(matchId ? { matchId, role } : null); setFoe(f); };
  const { lobby, pending, clearPending } = useDuelHub();
  // A challenge accepted on any page lands here and opens the battle.
  useEffect(() => { if (pending) { startDuel(pending.foe, pending.matchId, pending.role); clearPending(); } }, [pending]);
  // Heartbeat: keeps "last seen" fresh so other captains see this one as online.
  useEffect(() => {
    if (!player?.id) return;
    const id = player.id;
    void touchPresence(id);
    const t = window.setInterval(() => { if (!document.hidden) void touchPresence(id); }, 20_000);
    return () => window.clearInterval(t);
  }, [player?.id]);
  const [duelNotice, setDuelNotice] = useState<string | null>(null);
  // Preload the King of Seas game in the background as soon as the harbour opens.
  useEffect(() => { const t = window.setTimeout(() => { void prepareGame().catch(() => undefined); }, 1500); return () => window.clearTimeout(t); }, []);
  /** Attack: only a real, online captain who accepts. No AI ever replaces a person. */
  const attack = async (target: import("@/lib/player").Player) => {
    if (!player) return;
    const live = lobby.others.find((o) => o.id === target.id);
    if (!live || isDecoy(target.id)) { setProfile(null); setDuelNotice(`${target.name} غير متصل الآن — لا يمكن بدء القتال`); window.setTimeout(() => setDuelNotice(null), 2500); return; }
    setProfile(null);
    const r = await lobby.challenge(live);
    if (typeof r === "object") { startDuel(target, r.matchId, "host"); return; }
    setDuelNotice(r === "blocked" ? `${target.name} لا يقبل تحدياتك` : r === "timeout" ? `${target.name} لم يرد — أُلغي التحدي` : `${target.name} رفض التحدي — لا قتال`);
    window.setTimeout(() => setDuelNotice(null), 2500);
  };
  const [chatPeer, setChatPeer] = useState<import("@/lib/player").Player | null>(null);
  const [phase, setPhase] = useState(currentPhase());

  const theme = getTheme(themeId);
  const ambient = getAmbient(theme, phase);

  useEffect(() => setThemeId(loadThemeId()), []);

  const [seaWorldId, setSeaWorldId] = useState(SEA_WORLDS[0]!.id);
  const [seaParams, setSeaParams] = useState<SeaParams>({});
  const seaWorld = getSeaWorld(seaWorldId);
  const seaEngine = useRef<SeaEngine | null>(null);
  const syncedOceanOwner = useRef<string | null>(null);
  const syncedFleetOwner = useRef<string | null>(null);
  useEffect(() => {
    // Studio edits (scene + water dials) drive the home sea; ship placement stays on its lanes.
    const applyStudio = (c: StudioConfig) => { setSeaParams(c.params); setSeaWorldId(c.themeId); };
    if (hasSavedStudio()) applyStudio(loadStudio());
    else { setSeaWorldId(loadSeaWorldId()); setSeaParams(STORMY); }
    const onWorld = (e: Event) => setSeaWorldId(String((e as CustomEvent).detail));
    const onStudio = (e: Event) => applyStudio((e as CustomEvent<StudioConfig>).detail);
    window.addEventListener(SEA_WORLD_EVENT, onWorld);
    window.addEventListener(STUDIO_EVENT, onStudio);
    return () => { window.removeEventListener(SEA_WORLD_EVENT, onWorld); window.removeEventListener(STUDIO_EVENT, onStudio); };
  }, []);

  // Flip the world between day and night on the player's own clock.
  useEffect(() => {
    const t = window.setTimeout(() => setPhase(currentPhase()), msUntilNextPhase() + 500);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (player?.theme_id) {
      setThemeId(player.theme_id);
      saveThemeId(player.theme_id);
    }
  }, [player?.theme_id]);

  useEffect(() => {
    if (!player?.id || syncedOceanOwner.current === player.id) return;
    syncedOceanOwner.current = player.id;
    // البحر الظاهر عندك (استوديو البحر أولاً) هو نفسه الذي يُحفظ في حسابك ليراه الزوار.
    const studio = hasSavedStudio() ? loadStudio() : null;
    const selectedWorld = studio?.themeId || player.sea_world || loadSeaWorldId();
    setSeaWorldId(selectedWorld);
    saveSeaWorldId(selectedWorld);
    void saveSeaLookToAccount(player.id, selectedWorld, studio?.params ?? STORMY);
  }, [player?.id, player?.sea_world]);

  // أي تغيير لاحق في استوديو البحر أو عالم البحر من المتجر يُحفظ فوراً في الحساب.
  useEffect(() => {
    if (!player?.id) return;
    const id = player.id;
    const onStudio = (e: Event) => {
      const c = (e as CustomEvent<StudioConfig>).detail;
      if (c?.themeId) void saveSeaLookToAccount(id, c.themeId, c.params);
    };
    const onWorld = (e: Event) => {
      const worldId = String((e as CustomEvent).detail);
      const params = hasSavedStudio() ? loadStudio().params : STORMY;
      void saveSeaLookToAccount(id, worldId, params);
    };
    window.addEventListener(STUDIO_EVENT, onStudio);
    window.addEventListener(SEA_WORLD_EVENT, onWorld);
    return () => { window.removeEventListener(STUDIO_EVENT, onStudio); window.removeEventListener(SEA_WORLD_EVENT, onWorld); };
  }, [player?.id]);

  // الإطار والسفينة المجهزة يملكهما الخادم (frame_index / active_fleet).
  // الجهاز يتبع الحساب دائماً، فما تراه أنت هو نفسه ما يراه زوار محيطك.
  useEffect(() => {
    if (!player?.id) return;
    const shipId = equippedShipId(player);
    const ship = fleetCatalog.find((s) => s.id === shipId);
    const code = ship?.code ?? `custom-ship-${shipId}`;
    if (getEquippedShipCode() !== code) setEquippedShipCode(code);
  }, [player?.id, player?.active_fleet?.[0]]);

  // أي تجهيز لسفينة من مكان قديم (استوديو/كتالوج) يُرسل للخادم الذي يتحقق من الملكية.
  useEffect(() => {
    if (!player?.id) return;
    const onActiveShipChange = (event: Event) => {
      const eventCode = (event as CustomEvent<{ code?: string }>).detail?.code;
      const code = typeof eventCode === "string" ? eventCode : getEquippedShipCode();
      const baseShip = fleetCatalog.find((ship) => ship.code === code);
      const customId = /^custom-ship-(\d+)$/.exec(code)?.[1];
      const shipId = baseShip?.id ?? (customId ? Number(customId) : null);
      if (shipId && Number.isInteger(shipId) && shipId !== equippedShipId(player)) void equipShip(shipId);
    };
    window.addEventListener("tos:active-ship-changed", onActiveShipChange);
    return () => window.removeEventListener("tos:active-ship-changed", onActiveShipChange);
  }, [player?.id, player?.active_fleet?.[0]]);

  const selectTheme = (id: string) => {
    setThemeId(id);
    saveThemeId(id);
    if (player) void saveThemeToAccount(player.id, id);
    setShopOpen(false);
  };

  /** الرصيد الحقيقي من الحساب. الخصم نفسه يتم داخل دوال الخادم (شراء/إصلاح/ترقية) وليس هنا. */
  const wallet = walletOf(player);
  const xp = levelFromXp(player?.xp);
  /** للتوافق مع المكونات القديمة: يتحقق من الرصيد فقط ولا يكتب شيئاً. */
  const spend = (kind: "gold" | "gems", amount: number): boolean => (kind === "gold" ? wallet.gold : wallet.gems) >= amount;

  const finishIntro = useCallback(() => setIntro(false), []);

  /** ما يجب أن يكون جاهزًا قبل فتح اللعبة: بحر اللاعب (خلفية + قناع) وسفينته */
  const introWorld = getSeaWorld((hasSavedStudio() ? loadStudio().themeId : null) || player?.sea_world || seaWorldId);
  const introShip = player ? fleetCatalog.find((s) => s.id === equippedShipId(player)) ?? getEquippedShip() : getEquippedShip();
  const introCritical = [introWorld.bg, introWorld.mask, introWorld.thumb, introShip.hull, player?.avatar_url];

  /** أداء: البحر الرئيسي يتوقف عن الرسم تمامًا عندما تغطيه نافذة أو زيارة محيط أو معركة أو المتجر */
  const seaCovered = !intro && Boolean(win || shopOpen || royale || questsOpen || profile || foe);
  useEffect(() => { setGfxPaused(seaCovered); }, [seaCovered]);
  useEffect(() => () => setGfxPaused(false), []);

  /** الإعدادات ← «تعديل خط سفني»: نغلق النافذة ونفتح أداة السحب فوق البحر مباشرة */
  const openShipLines = () => {
    setWin(null);
    window.setTimeout(() => window.dispatchEvent(new CustomEvent(CALIB_EVENT)), 60);
  };

  // The bed follows whichever world is on screen, day or night.
  useEffect(() => {
    if (intro) return;
    playAmbient(ambient, 0.35);
  }, [intro, ambient]);

  useEffect(() => stopAllSounds, []);

  const toggleSound = () => {
    const next = isMuted();
    setMuted(!next);
    setSound(next);
    if (next) playAmbient(ambient, 0.35);
  };

  const open = (w: Win) => {
    playSfx("click", 0.7);
    setWin(w);
  };

  const handleDockAction = (action: DockAction) => {
    if (action === "chat") open("chat");
    else if (action === "store") setShopOpen(true);
    else if (action === "quests") open("alerts");
    else if (action === "tribe") open("tribe");
    else if (action === "battle") open("enemies");
    else if (action === "bag") open("bag");
    else open("stats");
  };

  return (
    <div className="game-root" ref={stageHost}>
      {/* Soft bleed so wide screens never show bare black bars */}
      <img src={seaWorld.thumb} alt="" aria-hidden="true" className="stage-backdrop" />

      <main className="game-stage relative overflow-hidden bg-[oklch(0.15_0.04_250)]">
      {/* Living scene: the WebGL sea engine, so boats sit inside the water */}
      <div className="scene-stage">
        <SeaScene pausable theme={seaWorld} params={seaParams} onEngine={(e) => (seaEngine.current = e)} className="scene-video scene-sea" style={{ aspectRatio: "auto", width: "100%", height: "100%" }} />

        {hotspots.map((h) => (
          <button
            key={h.id}
            type="button"
            aria-label={h.label}
            className="hotspot"
            style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` }}
            onPointerEnter={() => playSfx("hover", 0.3)}
            onClick={() => open(h.id === "fish" ? "fish" : "ship")}
          >
            <span className="hotspot-ring" />
          </button>
        ))}
        <FishingFleet themeId={themeId} themeName={theme.name} seaEngine={seaEngine} playerId={player?.id} onSpendGold={(amount) => spend("gold", amount)} />
      </div>

      {/* Top HUD */}
      <div className="absolute inset-x-0 top-0 z-10 px-1 pt-[max(0.35rem,env(safe-area-inset-top))]">
        <TopHud
          name={player?.name ?? "قبطان"}
          avatar={player?.avatar_index}
          avatarUrl={player?.avatar_url}
          coins={wallet.gold}
          diamonds={wallet.gems}
          level={xp.level}
          xpPct={xp.pct}
          hasReward={canClaimDaily(player)}
          onAvatarClick={() => open("settings")}
          onGiftClick={() => setQuestsOpen(true)}
          onOpenRewards={() => setQuestsOpen(true)}
          onOpenStore={() => { playSfx("click", 0.7); setShopOpen(true); }}
          onTopUp={() => { playSfx("click", 0.7); setShopOpen(true); }}
        />
      </div>

      <KingOfSeasButton onClick={() => setRoyale(true)} />
      <BottomDock onAction={handleDockAction} />
      {royale && <KingOfSeas player={player} playerName={player?.name ?? "القبطان"} onClose={() => setRoyale(false)} />}

      {shopOpen && (
        <GameStore
          activeId={themeId}
          playerId={player?.id}
          onSelect={selectTheme}
          onClose={() => setShopOpen(false)}
          gold={wallet.gold}
          gems={wallet.gems}
          avatarUrl={player?.avatar_url}
          avatarIndex={player?.avatar_index ?? 0}
          onSpend={spend}
        />
      )}

      {questsOpen && (
        <div className="daily-overlay" role="dialog" aria-label="المهام اليومية">
          <QuestBoard onClose={() => setQuestsOpen(false)} />
        </div>
      )}

      {win === "chat" && (
        <GameWindow title="الدردشة" hint="تحدث مع القباطنة" size="lg" onClose={() => { setWin(null); setChatPeer(null); }}>
          <ChatPage key={chatPeer?.id ?? "none"} peer={chatPeer} />
        </GameWindow>
      )}
      {win === "stats" && <GameWindow title="سجل القباطنة" size="lg" onClose={() => setWin(null)}><RankingsWindow me={player} online={lobby.others} onPick={(p) => { preloadCaptainOcean(p); setWin(null); setProfile(p); }} /></GameWindow>}
      {profile && !foe && <CaptainOceanVisit player={profile} meId={player?.id} live={lobby.others.some((o) => o.id === profile.id)} isMe={profile.id === player?.id} onClose={() => setProfile(null)} onMessage={() => { if (isDecoy(profile.id)) { setDuelNotice(`${profile.name} في وسط معركة الآن — جرّب مراسلته لاحقاً`); setProfile(null); return; } setChatPeer(profile); setProfile(null); setWin("chat"); }} onAttack={() => { void attack(profile); }} />}
      <DuelRequests incoming={null} outgoing={null} notice={duelNotice} onCancel={lobby.cancelOutgoing} onDismiss={() => setDuelNotice(null)} onAnswer={() => undefined} />
      {foe && player && <BattleScreen me={player} foe={foe} {...(duel ? { online: duel } : {})} onClose={() => { setFoe(null); setDuel(null); setProfile(null); }} />}
      {win === "bag" && <GameWindow title="مخزن العتاد" size="lg" onClose={() => setWin(null)}><InventoryWindow player={player} /></GameWindow>}
      {win === "alerts" && <GameWindow title="التنبيهات" size="lg" onClose={() => setWin(null)}><AlertsWindow onVisit={(p) => { preloadCaptainOcean(p); setWin(null); setProfile(p); }} onChat={(p) => { setChatPeer(p); setWin("chat"); }} /></GameWindow>}
      {win === "enemies" && <GameWindow title="البحث عن القراصنة" hint="ابحث عن قرصان واضغط لزيارة محيطه" size="lg" onClose={() => setWin(null)}><RankingsWindow me={player} online={lobby.others} onRefresh={lobby.refresh} initial="events" onPick={(p) => { preloadCaptainOcean(p); setWin(null); setProfile(p); }} /></GameWindow>}
       {win === "tribe" && <GameWindow title="القبيلة" size="xl" onClose={() => setWin(null)}><TribesPage /></GameWindow>}
      {win === "settings" && (
        <GameWindow title="الإعدادات" size="md" onClose={() => setWin(null)}>
          <SettingsPage onOpenStudio={() => setWin("studio")} onOpenShipLines={openShipLines} />
        </GameWindow>
      )}
      {win === "studio" && (
        <GameWindow title="استوديو البحر" hint="اضبط بحرك وسفنك" size="xl" onClose={() => setWin(null)}>
          <SeaStudio />
        </GameWindow>
      )}
      {win === "fish" && (
        <GameWindow title="سوق السمك" hint="بع صيدك بسعر الساعة" size="md" onClose={() => setWin(null)}>
          <FishMarket />
        </GameWindow>
      )}
      {win === "ship" && (
        <GameWindow title="سوق السفن" hint="اشترِ وطوّر أسطولك" size="lg" onClose={() => setWin(null)}>
          <Shipyard />
        </GameWindow>
      )}

      {!intro && <DailyReward />}
      {!intro && <PrivateMessageToast me={player} onOpenChat={(peer) => { setChatPeer(peer); setWin("chat"); }} />}
      {!intro && !loading && !player && <CaptainGate onReady={(p) => { setPlayer(p); void refresh(); }} />}

      {intro && <IntroLoader ready={!loading} critical={introCritical} onDone={finishIntro} />}

      </main>
    </div>
  );
}
