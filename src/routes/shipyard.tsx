import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { ShipCard } from "@/components/ShipCard";
import { tripLabel } from "@/lib/fleetCatalog";
import { useLiveShips, type LiveShip } from "@/lib/shipOverrides";
import { useArtworkMap } from "@/lib/artwork";
import { resolveShipArtwork } from "@/lib/shipArtwork";
import { playSfx } from "@/lib/sound";
import { usePlayer } from "@/hooks/usePlayer";
import { equippedShipId, ownsShip } from "@/lib/economy";
import { fmt } from "@/lib/ships";

export const Route = createFileRoute("/shipyard")({
  head: () => ({
    meta: [
      { title: "سوق السفن — عرش البحار" },
      { name: "description", content: "السفن الأربع عشرة في عرش البحار: من زورق الصياد حتى القائد الذهبي." },
      { property: "og:title", content: "سوق السفن — عرش البحار" },
      { property: "og:description", content: "مستويات السفن ورحلات صيدها وأسلحتها ودروعها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Shipyard,
});

export function Shipyard() {
  const ships = useLiveShips();
  const artwork = useArtworkMap();
  const [open, setOpen] = useState<LiveShip | null>(null);
  const { player } = usePlayer();
  return (
    <div dir="rtl" className="tos-yard">
      <ul className="tos-yard-grid">
        {ships.map((s) => (
          <li key={s.key}>
            <button type="button" className="tos-yard-card" onClick={() => { playSfx("click", 0.6); setOpen(s); }}>
              <span className="tos-yard-tier">م{s.data.tier}</span>
              <img src={resolveShipArtwork(artwork, s.id, "idle", s.photo)} alt="" loading="lazy" />
              <strong>{s.name}</strong>
              <small>{s.data.class_ar} · رحلة {tripLabel(s.tripSeconds)}</small>
              <small style={{ fontWeight: 900, color: equippedShipId(player) === s.id ? "#38bdf8" : ownsShip(player, s.id) ? "#4ade80" : "#ffd45a" }}>
                {equippedShipId(player) === s.id ? "مجهزة ⚓" : ownsShip(player, s.id) ? "مملوكة ✓" : s.price ? `${fmt(s.price)} ${s.currency === "gem" ? "💎" : "🪙"}` : "مجانية"}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {open && <ShipCard ship={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
