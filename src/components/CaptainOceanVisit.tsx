import { useEffect, useMemo, useState } from "react";
import { Anchor, MessageCircle, ShipWheel, Swords, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CaptainAvatar } from "@/components/GameSprite";
import SeaScene, { type SeaShip } from "@/components/SeaScene";
import { useArtworkMap } from "@/lib/artwork";
import { activeFleetIds } from "@/lib/captainOcean";
import { fleetCatalog } from "@/lib/fleetCatalog";
import { cachedLanes, defaultLanes, fetchLanes, type Lane } from "@/lib/fleetLayout";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { useLiveShips } from "@/lib/shipOverrides";
import { getSeaWorld, SEA_WORLDS } from "@/lib/seaWorld";
import type { Player } from "@/lib/player";

type Props = {
  player: Player;
  live?: boolean;
  isMe?: boolean;
  onClose: () => void;
  onMessage?: () => void;
  onAttack?: () => void;
};

export function CaptainOceanVisit({ player, live = false, isMe = false, onClose, onMessage, onAttack }: Props) {
  const artwork = useArtworkMap();
  const catalog = useLiveShips(true);
  const world = getSeaWorld(player.sea_world || SEA_WORLDS[0]?.id);
  const [lanes, setLanes] = useState<Lane[]>(defaultLanes);

  const ships = useMemo(() => {
    const fallback = catalog[0] ?? fleetCatalog[0];
    if (!fallback) return [];
    return activeFleetIds(player.active_fleet).map((id) =>
      catalog.find((ship) => ship.id === id) ?? fleetCatalog.find((ship) => ship.id === id) ?? fallback,
    );
  }, [catalog, player.active_fleet]);

  useEffect(() => {
    let active = true;
    setLanes(cachedLanes(world.id));
    void fetchLanes(world.id).then((next) => {
      if (active && next.length) setLanes(next);
    });
    return () => { active = false; };
  }, [world.id]);

  const seaShips = useMemo<SeaShip[]>(() => ships.map((ship, index) => {
    const lane = lanes[index] ?? defaultLanes[index] ?? defaultLanes[0];
    if (!lane) return null;
    return {
      id: `captain-${player.id}-ship-${index}`,
      src: resolveShipArtwork(artwork, ship.id, "idle", ship.hull),
      x: lane.dockX / 100,
      y: lane.dockY / 100,
      width: lane.size / 100,
      waterline: 0.86,
      visible: true,
    };
  }).filter((ship): ship is SeaShip => ship !== null), [artwork, lanes, player.id, ships]);

  return (
    <div className="captain-ocean-visit" role="dialog" aria-modal="true" aria-label={`محيط ${player.name}`} dir="rtl">
      <SeaScene
        theme={world}
        ships={seaShips}
        params={{ amp: 1.25, spd: 1.1, foam: 1, rip: 1.1 }}
        className="captain-ocean-scene"
        style={{ width: "100%", height: "100%" }}
      />
      <div className="captain-ocean-shade" aria-hidden="true" />
      <div className="captain-ocean-frame-mark" aria-hidden="true" />

      <header className="captain-ocean-toolbar">
        <div className="captain-ocean-captain">
          <CaptainAvatar seed={player.avatar_index ?? 0} url={player.avatar_url} className="captain-ocean-avatar" />
          <div className="captain-ocean-copy">
            <span className="captain-ocean-kicker">{isMe ? "مرحباً بك في محيطك" : "زيارة محيط قرصان"}</span>
            <h2>{player.name}</h2>
            <p><Anchor size={14} /> {world.name} <i aria-hidden="true" /> <ShipWheel size={14} /> {ships.length} سفن في المرسى</p>
          </div>
        </div>

        <div className="captain-ocean-actions">
          {!isMe && onMessage && (
            <Button type="button" variant="secondary" className="captain-ocean-action" onClick={onMessage}>
              <MessageCircle size={17} /> <span>مراسلة</span>
            </Button>
          )}
          {!isMe && onAttack && (
            <Button type="button" variant="secondary" className="captain-ocean-action captain-ocean-challenge" disabled={!live} onClick={onAttack} title={live ? "دعوة القبطان إلى نزال" : "القبطان غير متصل حالياً"}>
              <Swords size={17} /> <span>{live ? "تحدٍ للنزال" : "غير متصل"}</span>
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon" className="captain-ocean-close" aria-label="إغلاق المحيط" onClick={onClose}>
            <X size={20} />
          </Button>
        </div>
      </header>

      <div className="captain-ocean-status" aria-live="polite">
        <span className={live || isMe ? "captain-ocean-status-dot online" : "captain-ocean-status-dot"} />
        <span>{isMe ? "محيطك" : live ? "القبطان في البحر الآن" : "آخر رحلة بحرية"}</span>
        <b>{(player.score ?? 0).toLocaleString("ar")} مجد</b>
      </div>

      <section className="captain-ocean-fleet" aria-label="سفن القبطان">
        {ships.map((ship, index) => (
          <article className="captain-ocean-ship" key={`${ship.id}-${index}`}>
            <img src={resolveShipArtwork(artwork, ship.id, "idle", ship.hull)} alt="" />
            <div><small>الرصيف {index + 1}</small><strong>{ship.name}</strong></div>
            <span>{ship.tier > 0 ? `مستوى ${ship.tier}` : "سفينة القبطان"}</span>
          </article>
        ))}
      </section>
    </div>
  );
}