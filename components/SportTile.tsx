import { IconBall, IconBike, IconDot, IconHybrid, IconPadel, IconRacket, IconRest, IconRun, IconStrength, IconSwim, IconWalk } from "./icons";
import { sportColor as color, sportIcon, type SportIcon } from "@/lib/sports";

export const sportColor = color;

const ICONS: Record<SportIcon, typeof IconRun> = {
  run: IconRun, hybrid: IconHybrid, padel: IconPadel, ball: IconBall, bike: IconBike, swim: IconSwim,
  strength: IconStrength, walk: IconWalk, racket: IconRacket, rest: IconRest, other: IconDot,
};

/** Icono del deporte sobre un fondo suave de su color. */
export default function SportTile({ sport }: { sport: string }) {
  const c = color(sport);
  const Icon = ICONS[sportIcon(sport)] ?? IconDot;
  const muted = sport === "other" || sport === "descanso";
  return (
    <span className="tile" style={{ background: muted ? "var(--track)" : `color-mix(in srgb, ${c} 16%, transparent)` }}>
      <Icon color={muted ? "var(--muted)" : c} />
    </span>
  );
}
