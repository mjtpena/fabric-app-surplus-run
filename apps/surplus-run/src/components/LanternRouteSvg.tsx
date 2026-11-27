import { useMemo } from 'react';

import { useReducedMotion, useThemeColors } from '@x10/shared/ui';

import { CATEGORY_LABELS } from '../domain/config';
import {
  charityRemainingKg,
  effectiveStatus,
  formatHHMM,
  haloRadiusForMinutes,
  isCharityOpenAt,
  mealsForKg,
  minutesLeft,
} from '../domain/rules';
import type { Charity, DonorSite, Run, RunStop, Surplus, SurplusCategory } from '../model';

export type MapLens = 'time' | 'category' | 'kg' | 'chilled' | 'meals';
export type ViewRole = 'coordinator' | 'donor' | 'driver';

interface LanternRouteSvgProps {
  charities: Charity[];
  sites: DonorSite[];
  surplus: Surplus[];
  runs: Run[];
  stops: RunStop[];
  now: Date;
  timeOffsetMin: number;
  lens: MapLens;
  role: ViewRole;
  userSub: string;
  focusedId: string | null;
  onSelect: (id: string | null) => void;
}

const VB_W = 1000;
const VB_H = 680;

function toSvg(xKm: number, yKm: number): { x: number; y: number } {
  return {
    x: 70 + (xKm / 10) * 860,
    y: 64 + (yKm / 7) * 540,
  };
}

const CATEGORY_COLORS: Record<SurplusCategory, string> = {
  baked: '#d99b38',
  produce: '#65a30d',
  dairy: '#38bdf8',
  prepared: '#a855f7',
  packaged: '#94a3b8',
};

const TOWN_BLOCKS = [
  { x: 95, y: 88, w: 120, h: 74 },
  { x: 245, y: 88, w: 138, h: 68 },
  { x: 430, y: 84, w: 115, h: 70 },
  { x: 590, y: 86, w: 128, h: 72 },
  { x: 760, y: 92, w: 130, h: 66 },
  { x: 105, y: 210, w: 112, h: 82 },
  { x: 262, y: 215, w: 125, h: 76 },
  { x: 458, y: 205, w: 122, h: 80 },
  { x: 632, y: 218, w: 118, h: 74 },
  { x: 790, y: 212, w: 112, h: 84 },
  { x: 112, y: 404, w: 132, h: 78 },
  { x: 290, y: 416, w: 124, h: 76 },
  { x: 468, y: 408, w: 130, h: 80 },
  { x: 650, y: 414, w: 116, h: 76 },
  { x: 802, y: 402, w: 110, h: 82 },
  { x: 160, y: 525, w: 140, h: 66 },
  { x: 380, y: 530, w: 135, h: 64 },
  { x: 585, y: 526, w: 145, h: 68 },
];

const STREET_LAMPS = [
  [225, 182], [412, 182], [575, 182], [745, 182],
  [225, 382], [412, 382], [575, 382], [745, 382],
  [398, 290], [608, 290],
];

export function LanternRouteSvg({
  charities,
  sites,
  surplus,
  runs,
  stops,
  now,
  timeOffsetMin,
  lens,
  role,
  userSub,
  focusedId,
  onSelect,
}: LanternRouteSvgProps) {
  const { dark } = useThemeColors();
  const reduced = useReducedMotion();

  const simNow = useMemo(() => new Date(now.getTime() + timeOffsetMin * 60_000), [now, timeOffsetMin]);

  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const charityById = useMemo(() => new Map(charities.map((c) => [c.id, c])), [charities]);
  const surplusById = useMemo(() => new Map(surplus.map((s) => [s.id, s])), [surplus]);

  // Active run stops (seq 1..4 for live route display)
  const activeRun = runs.find((r) => r.status === 'active') ?? runs[0];
  const activeStops = useMemo(() => {
    if (!activeRun) return [];
    return stops
      .filter((st) => st.runId === activeRun.id && st.seq <= 4)
      .sort((a, b) => a.seq - b.seq);
  }, [activeRun, stops]);

  const stopCoords = useMemo(() => {
    return activeStops.map((st) => {
      const sur = surplusById.get(st.surplusId);
      if (st.kind === 'pickup') {
        const site = sur ? siteById.get(sur.donorSiteId) : undefined;
        return { stop: st, ...(site ? toSvg(site.xKm, site.yKm) : { x: 500, y: 340 }) };
      }
      const ch = sur?.charityId ? charityById.get(sur.charityId) : undefined;
      return { stop: st, ...(ch ? toSvg(ch.xKm, ch.yKm) : { x: 500, y: 340 }) };
    });
  }, [activeStops, surplusById, siteById, charityById]);

  // Van position along active route based on timeOffsetMin (0..60 min maps 0..1 along stops)
  const vanPos = useMemo(() => {
    if (stopCoords.length === 0) return null;
    if (stopCoords.length === 1) return { x: stopCoords[0]!.x, y: stopCoords[0]!.y, angle: 0 };
    const t = Math.min(1, Math.max(0, (timeOffsetMin + 15) / 75));
    const segs = stopCoords.length - 1;
    const scaled = t * segs;
    const idx = Math.min(segs - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const a = stopCoords[idx]!;
    const b = stopCoords[idx + 1]!;
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return {
      x: a.x + (b.x - a.x) * localT,
      y: a.y + (b.y - a.y) * localT,
      angle,
    };
  }, [stopCoords, timeOffsetMin]);

  const nextStopId = useMemo(
    () => activeStops.find((s) => !s.doneAt)?.id ?? null,
    [activeStops],
  );

  // Palette tuned for both dusk dark and winter-twilight light themes
  const bg = dark ? '#0d141b' : '#edf2ea';
  const blockFill = dark ? '#16212c' : '#dce4d8';
  const blockStroke = dark ? '#243444' : '#c3cfc0';
  const snowRoof = dark ? 'rgba(226, 238, 245, 0.24)' : 'rgba(255, 255, 255, 0.85)';
  const roadStroke = dark ? '#1d2b38' : '#cfd9cc';
  const riverFill = dark ? '#122638' : '#c4dce8';
  const riverHighlight = dark ? 'rgba(125, 211, 252, 0.16)' : 'rgba(255, 255, 255, 0.55)';
  const labelFg = dark ? '#e5eef5' : '#1b2620';
  const mutedFg = dark ? '#8da3b5' : '#526358';
  const routeGlow = dark ? '#bef264' : '#65a30d';
  const lampGold = dark ? '#fbbf24' : '#d97706';

  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      className="h-full w-full select-none"
      role="img"
      aria-label="Lantern route town map showing donor windows, charity lamp posts, and active volunteer van route"
      data-testid="lantern-map-svg"
      onClick={() => onSelect(null)}
    >
      <defs>
        <radialGradient id="sr-halo-warm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={routeGlow} stopOpacity={dark ? 0.55 : 0.42} />
          <stop offset="65%" stopColor={routeGlow} stopOpacity={dark ? 0.16 : 0.14} />
          <stop offset="100%" stopColor={routeGlow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sr-halo-chill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity={dark ? 0.55 : 0.42} />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sr-lamp-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={lampGold} stopOpacity={dark ? 0.65 : 0.48} />
          <stop offset="60%" stopColor={lampGold} stopOpacity={dark ? 0.18 : 0.12} />
          <stop offset="100%" stopColor={lampGold} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Sky / ground plane */}
      <rect x={0} y={0} width={VB_W} height={VB_H} fill={bg} />

      {/* Winding winter river */}
      <path
        d="M -20 342 C 170 302, 290 385, 480 344 C 665 304, 815 370, 1020 326 L 1020 374 C 815 418, 665 352, 480 392 C 290 432, 170 350, -20 388 Z"
        fill={riverFill}
      />
      <path
        d="M 10 356 C 190 324, 305 398, 485 360 C 660 324, 810 382, 995 344"
        fill="none"
        stroke={riverHighlight}
        strokeWidth={2}
        strokeDasharray="10 14"
      />

      {/* Road grid + two stone bridges */}
      <g stroke={roadStroke} strokeWidth={12} strokeLinecap="round" fill="none">
        <line x1={60} y1={182} x2={940} y2={182} />
        <line x1={60} y1={382} x2={940} y2={382} />
        <line x1={60} y1={506} x2={940} y2={506} />
        <line x1={230} y1={50} x2={230} y2={620} />
        <line x1={415} y1={50} x2={415} y2={620} />
        <line x1={610} y1={50} x2={610} y2={620} />
        <line x1={765} y1={50} x2={765} y2={620} />
      </g>

      {/* Town blocks with snow on north roofs */}
      <g>
        {TOWN_BLOCKS.map((b, i) => (
          <g key={i}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={5}
              fill={blockFill}
              stroke={blockStroke}
              strokeWidth={1}
            />
            <rect x={b.x + 2} y={b.y + 2} width={b.w - 4} height={8} rx={3} fill={snowRoof} />
          </g>
        ))}
      </g>

      {/* Subtle street lamps along avenues */}
      <g>
        {STREET_LAMPS.map(([lx, ly], i) => (
          <g key={i}>
            <circle cx={lx} cy={ly} r={14} fill="url(#sr-lamp-glow)" opacity={0.45} />
            <circle cx={lx} cy={ly} r={2.2} fill={lampGold} opacity={0.85} />
          </g>
        ))}
      </g>

      {/* Active run glowing thread */}
      {stopCoords.length > 1 && (
        <g>
          <polyline
            points={stopCoords.map((s) => `${s.x},${s.y}`).join(' ')}
            fill="none"
            stroke={routeGlow}
            strokeWidth={6}
            strokeOpacity={0.22}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={stopCoords.map((s) => `${s.x},${s.y}`).join(' ')}
            fill="none"
            stroke={routeGlow}
            strokeWidth={2.4}
            strokeDasharray={reduced ? undefined : '8 6'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {/* Charities: lamp posts whose brightness = remaining capacity, dim when closed */}
      {charities.map((c) => {
        const pos = toSvg(c.xKm, c.yKm);
        const remKg = charityRemainingKg(c, surplus, simNow);
        const ratio = c.capacityKg > 0 ? Math.min(1, Math.max(0.15, remKg / c.capacityKg)) : 0.15;
        const open = isCharityOpenAt(c, simNow);
        const isFocused = focusedId === c.id;
        const dimmed = role === 'donor';
        const glowR = open ? 18 + ratio * 24 : 10;

        return (
          <g
            key={c.id}
            transform={`translate(${pos.x}, ${pos.y})`}
            opacity={dimmed ? 0.45 : 1}
            className="cursor-pointer"
            data-testid={`charity-node-${c.id}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(c.id);
            }}
          >
            <circle
              cx={0}
              cy={-8}
              r={glowR}
              fill="url(#sr-lamp-glow)"
              opacity={open ? 0.35 + ratio * 0.65 : 0.12}
            />
            {isFocused && (
              <circle cx={0} cy={-4} r={26} fill="none" stroke={routeGlow} strokeWidth={2} />
            )}
            {/* Lamp post silhouette */}
            <line x1={0} y1={10} x2={0} y2={-10} stroke={open ? lampGold : mutedFg} strokeWidth={2.2} />
            <path d="M-5 10 H5" stroke={open ? lampGold : mutedFg} strokeWidth={2} />
            <circle
              cx={0}
              cy={-11}
              r={4.5}
              fill={open ? lampGold : mutedFg}
              stroke={bg}
              strokeWidth={1.2}
            />
            <text
              x={0}
              y={24}
              textAnchor="middle"
              fill={labelFg}
              fontSize={10.5}
              fontWeight={600}
            >
              {c.name.split(' ').slice(0, 2).join(' ')}
            </text>
            <text
              x={0}
              y={36}
              textAnchor="middle"
              fill={mutedFg}
              fontSize={9.5}
              fontFamily="monospace"
            >
              {open ? `${remKg.toFixed(0)}/${c.capacityKg}kg` : 'Closed'}
            </text>
          </g>
        );
      })}

      {/* Surplus posts at donor windows: halo radius = time left before safeUntil */}
      {surplus.map((s, idx) => {
        if (s.status === 'delivered' || s.status === 'declined') return null;
        const site = siteById.get(s.donorSiteId);
        if (!site) return null;
        const base = toSvg(site.xKm, site.yKm);
        // Slight deterministic offset if multiple posts share a site
        const sameSite = surplus.filter((x) => x.donorSiteId === s.donorSiteId && x.status !== 'delivered');
        const slotIdx = sameSite.findIndex((x) => x.id === s.id);
        const angle = (slotIdx / Math.max(1, sameSite.length)) * Math.PI * 2;
        const spread = sameSite.length > 1 ? 18 : 0;
        const x = base.x + Math.cos(angle) * spread;
        const y = base.y + Math.sin(angle) * spread;

        const st = effectiveStatus(s, simNow);
        const mins = minutesLeft(s, simNow);
        const haloR = haloRadiusForMinutes(mins);
        const isExpired = st === 'expired';
        const isFocused = focusedId === s.id;
        const isMine = s.ownerSub === userSub;
        const dimmed = (role === 'donor' && !isMine) || (role === 'driver' && !s.charityId);

        const displayR =
          lens === 'kg'
            ? Math.max(10, Math.min(34, 8 + s.kg * 0.75))
            : lens === 'meals'
              ? Math.max(10, Math.min(34, 8 + mealsForKg(s.kg) * 0.4))
              : haloR;

        const lensTag =
          lens === 'time'
            ? isExpired
              ? 'EXP'
              : `${mins}m`
            : lens === 'category'
              ? CATEGORY_LABELS[s.category].split(' ')[0]
              : lens === 'kg'
                ? `${s.kg}kg`
                : lens === 'chilled'
                  ? s.needsChill
                    ? 'CHILL'
                    : 'AMB'
                  : `${Math.round(mealsForKg(s.kg))}m`;

        const windowFill =
          isExpired
            ? mutedFg
            : lens === 'category'
              ? CATEGORY_COLORS[s.category]
              : lens === 'chilled' && s.needsChill
                ? '#38bdf8'
                : routeGlow;

        return (
          <g
            key={s.id}
            transform={`translate(${x}, ${y})`}
            opacity={dimmed ? 0.35 : 1}
            className="cursor-pointer"
            data-testid={`surplus-node-${s.id}`}
            data-minutes-left={mins}
            data-halo-r={haloR}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(s.id);
            }}
          >
            {isExpired ? (
              <circle
                cx={0}
                cy={0}
                r={12}
                fill="none"
                stroke={mutedFg}
                strokeWidth={1.3}
                strokeDasharray="3 3"
              />
            ) : (
              <circle
                cx={0}
                cy={0}
                r={displayR}
                fill={lens === 'chilled' && s.needsChill ? 'url(#sr-halo-chill)' : 'url(#sr-halo-warm)'}
              />
            )}
            {isFocused && (
              <circle cx={0} cy={0} r={Math.max(16, displayR + 4)} fill="none" stroke={lampGold} strokeWidth={2} />
            )}
            {/* Lit donor window */}
            <rect
              x={-6}
              y={-6}
              width={12}
              height={12}
              rx={2}
              fill={windowFill}
              stroke={bg}
              strokeWidth={1.4}
            />
            <line x1={0} y1={-6} x2={0} y2={6} stroke={bg} strokeWidth={0.9} opacity={0.7} />
            <line x1={-6} y1={0} x2={6} y2={0} stroke={bg} strokeWidth={0.9} opacity={0.7} />
            {(!s.allergensLabelled && (s.category === 'prepared' || s.category === 'baked')) && (
              <circle cx={7} cy={-7} r={3.5} fill="#f59e0b" stroke={bg} strokeWidth={1} />
            )}
            <text
              x={0}
              y={idx % 2 === 0 ? -11 : 19}
              textAnchor="middle"
              fill={labelFg}
              fontSize={9.5}
              fontFamily="monospace"
              fontWeight={600}
            >
              {lensTag}
            </text>
          </g>
        );
      })}

      {/* Numbered route stops + window arc */}
      {stopCoords.map(({ stop, x, y }) => {
        const isNext = role === 'driver' && stop.id === nextStopId;
        const r = isNext ? 14 : 9.5;
        return (
          <g key={stop.id} transform={`translate(${x + 14}, ${y - 14})`}>
            {/* Short lit arc showing stop window */}
            <path
              d={`M ${-r - 3} 0 A ${r + 3} ${r + 3} 0 0 1 ${r + 3} 0`}
              fill="none"
              stroke={stop.doneAt ? mutedFg : lampGold}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <circle
              cx={0}
              cy={0}
              r={r}
              fill={stop.doneAt ? blockFill : routeGlow}
              stroke={bg}
              strokeWidth={1.5}
            />
            <text
              x={0}
              y={3.5}
              textAnchor="middle"
              fill={stop.doneAt ? mutedFg : '#0d141b'}
              fontSize={isNext ? 11 : 9}
              fontWeight={700}
              fontFamily="monospace"
            >
              {stop.seq}
            </text>
            {isNext && (
              <text x={0} y={24} textAnchor="middle" fill={lampGold} fontSize={10} fontWeight={700}>
                NEXT · {formatHHMM(stop.eta)}
              </text>
            )}
          </g>
        );
      })}

      {/* Volunteer van moving along the active run */}
      {vanPos && (
        <g transform={`translate(${vanPos.x}, ${vanPos.y}) rotate(${vanPos.angle})`} data-testid="route-van">
          <rect x={-11} y={-6} width={22} height={12} rx={3} fill={lampGold} stroke={bg} strokeWidth={1.5} />
          <rect x={4} y={-4} width={5} height={8} rx={1} fill={bg} opacity={0.75} />
          <circle cx={11} cy={-3.5} r={1.8} fill="#fef08a" />
          <circle cx={11} cy={3.5} r={1.8} fill="#fef08a" />
        </g>
      )}
    </svg>
  );
}
