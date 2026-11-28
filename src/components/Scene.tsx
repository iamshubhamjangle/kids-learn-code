"use client";
// Backdrops for the stage. Add a scene by adding a case here and using its
// name in a lesson's `scene:` field.
//   crash-site     space, with Pip's crashed satellite
//   crash-landing  the same, but the story step first plays the crash
//   shop-apples    a fruit shop (Pip's computer sits on the counter)

import { motion } from "motion/react";

export type CrashState = "falling" | "impact" | "rest";

export function Scene({ name, crash = "rest" }: { name?: string; crash?: CrashState }) {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {name === "shop-apples" ? <Shop /> : <Space crash={name === "crash-site" || name === "crash-landing" ? crash : null} />}
    </svg>
  );
}

const STARS = [
  [40, 30], [120, 70], [210, 25], [300, 60], [390, 20], [470, 75], [550, 35], [80, 120], [520, 130], [250, 110],
];

function Space({ crash }: { crash: CrashState | null }) {
  return (
    <g>
      <rect width="600" height="320" fill="#232a45" />
      {STARS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.5 : 1.6} fill="#fff7d6" opacity={0.85} />
      ))}
      <circle cx="510" cy="70" r="26" fill="#ffd166" opacity="0.9" />
      <path d="M0 260 Q150 230 300 255 T600 250 V320 H0 Z" fill="#6a5a8c" />
      <path d="M0 285 Q200 265 400 285 T600 280 V320 H0 Z" fill="#544874" />
      {crash && <CrashedSatellite state={crash} />}
    </g>
  );
}

// Dust thrown up when the satellite hits the ground: [dx, dy, r]
const DUST = [
  [-70, -10, 14], [-45, -35, 11], [-20, -50, 9], [25, -48, 10], [50, -30, 12], [75, -8, 14], [0, -20, 16],
];
const SPARKS = [
  [-50, -60], [-15, -75], [30, -70], [60, -50],
];

function CrashedSatellite({ state }: { state: CrashState }) {
  const falling = state === "falling";
  return (
    <g transform="translate(400 226)">
      {!falling && <ellipse cx="0" cy="26" rx="70" ry="9" fill="#3d3358" />}
      {/* falls in steeply from the top right, so it shows on narrow stages too */}
      <motion.g initial={falling ? { x: 190, y: -380 } : false} animate={{ x: 0, y: 0 }} transition={{ duration: 1.3, ease: "easeIn" }}>
        {falling && (
          <motion.g animate={{ opacity: [0.75, 1, 0.75] }} transition={{ duration: 0.25, repeat: Infinity }}>
            <path d="M15 8 L68 -140 L-15 -8 Z" fill="#ef6f6c" />
            <path d="M8 4 L48 -100 L-8 -4 Z" fill="#ffd166" />
          </motion.g>
        )}
        <motion.g initial={falling ? { rotate: -160 } : false} animate={{ rotate: -18 }} transition={{ duration: 1.3, ease: "easeOut" }}>
          <Satellite bent={!falling} />
        </motion.g>
      </motion.g>

      {state === "impact" && (
        <g>
          <motion.ellipse
            cx="0"
            cy="22"
            rx="40"
            ry="10"
            fill="none"
            stroke="#fff7d6"
            strokeWidth="4"
            initial={{ scale: 0.3, opacity: 1 }}
            animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
          {DUST.map(([dx, dy, r], i) => (
            <motion.circle
              key={i}
              cx="0"
              cy="18"
              r={r}
              fill="#c9bfe0"
              initial={{ x: 0, y: 0, scale: 0.3, opacity: 0.95 }}
              animate={{ x: dx, y: dy, scale: 1.5, opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
            />
          ))}
          {SPARKS.map(([dx, dy], i) => (
            <motion.circle
              key={`s${i}`}
              cx="0"
              cy="0"
              r="3.5"
              fill="#ffd166"
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x: dx, y: dy, opacity: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          ))}
        </g>
      )}

      {/* smoke after the crash */}
      {!falling &&
        [0, 1].map((i) => (
          <motion.circle
            key={`smoke${i}`}
            cx="-18"
            cy="-30"
            r="8"
            fill="#bbb"
            initial={{ y: 0, opacity: 0 }}
            animate={{ y: [0, -40], x: [0, -10], opacity: [0.6, 0], scale: [0.6, 1.6] }}
            transition={{ duration: 2.4, repeat: Infinity, delay: i * 1.2, ease: "easeOut" }}
          />
        ))}
    </g>
  );
}

/** Pip's satellite, drawn around (0, 0). After the crash one solar panel is bent. */
function Satellite({ bent }: { bent: boolean }) {
  const ink = "#26241f";
  return (
    <g>
      {/* left solar panel */}
      <line x1="-26" y1="0" x2="-36" y2="0" stroke={ink} strokeWidth="3" />
      <rect x="-76" y="-13" width="40" height="26" rx="3" fill="#5b8def" stroke={ink} strokeWidth="2.5" />
      <path d="M-63 -13 V13 M-49 -13 V13 M-76 0 H-36" stroke="#cfe3ff" strokeWidth="1.5" />
      {/* right solar panel */}
      <g transform={bent ? "rotate(32 26 0)" : undefined}>
        <line x1="26" y1="0" x2="36" y2="0" stroke={ink} strokeWidth="3" />
        <rect x="36" y="-13" width="40" height="26" rx="3" fill="#5b8def" stroke={ink} strokeWidth="2.5" />
        <path d="M49 -13 V13 M63 -13 V13 M36 0 H76" stroke="#cfe3ff" strokeWidth="1.5" />
      </g>
      {/* dish */}
      <line x1="0" y1="-22" x2="0" y2="-33" stroke={ink} strokeWidth="2.5" />
      <path d="M-12 -33 Q0 -44 12 -33 Z" fill="#ffd166" stroke={ink} strokeWidth="2.5" />
      {/* body */}
      <rect x="-26" y="-22" width="52" height="44" rx="12" fill="#d9dde8" stroke={ink} strokeWidth="3" />
      <circle cx="0" cy="-3" r="10" fill="#8fd0fa" stroke={ink} strokeWidth="2.5" />
      <path d="M-12 13 H12" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      {bent && <path d="M18 -16 l10 -8 M22 -8 l12 -2" stroke="#ef6f6c" strokeWidth="3.5" strokeLinecap="round" />}
    </g>
  );
}

function Shop() {
  return (
    <g>
      <rect width="600" height="320" fill="#fdf3dc" />
      <rect x="0" y="250" width="600" height="70" fill="#e8d6ad" />
      {/* awning */}
      <g>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={330 + i * 34} y="36" width="34" height="46" fill={i % 2 ? "#fff" : "#ef6f6c"} stroke="#26241f" strokeWidth="2" />
        ))}
      </g>
    </g>
  );
}

/** The shop counter Pip's computer sits on: 2 apples + 3 apples. */
export function ShopCounter() {
  const apples = (x: number, n: number) =>
    Array.from({ length: n }, (_, i) => (
      <g key={i} transform={`translate(${x + i * 24} 24)`}>
        <circle r="10" fill="#ef6f6c" stroke="#26241f" strokeWidth="2.5" />
        <path d="M0 -10 q2 -6 6 -8" stroke="#26241f" strokeWidth="2.5" fill="none" />
      </g>
    ));
  return (
    <svg width="300" height="72" viewBox="0 0 300 72" aria-hidden className="-mt-0.5">
      <rect x="2" y="2" width="296" height="68" rx="8" fill="#c98a55" stroke="#26241f" strokeWidth="3" />
      {apples(60, 2)}
      {apples(166, 3)}
      <text x="72" y="61" fontSize="20" fontWeight="800" fill="#26241f" textAnchor="middle">2</text>
      <text x="137" y="40" fontSize="22" fontWeight="800" fill="#26241f" textAnchor="middle">+</text>
      <text x="190" y="61" fontSize="20" fontWeight="800" fill="#26241f" textAnchor="middle">3</text>
    </svg>
  );
}
