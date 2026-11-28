"use client";
import { motion } from "motion/react";

export type Mood = "idle" | "talk" | "happy" | "confused" | "wave";

/** Pip the robot. Moods change the eyes, mouth and how Pip moves. */
export function Pip({ mood = "idle", size = 150 }: { mood?: Mood; size?: number }) {
  const bounce =
    mood === "happy"
      ? { y: [0, -18, 0, -10, 0], rotate: [0, -6, 6, -3, 0] }
      : mood === "confused"
        ? { rotate: [0, -8, 8, -5, 0] }
        : mood === "talk"
          ? { y: [0, -4, 0] }
          : { y: [0, -3, 0] };
  const transition =
    mood === "idle" ? { duration: 2.4, repeat: Infinity } : mood === "talk" ? { duration: 0.35 } : { duration: 0.9 };

  const mouth =
    mood === "happy"
      ? "M44 72 Q60 88 76 72"
      : mood === "confused"
        ? "M46 78 Q53 72 60 78 Q67 84 74 78"
        : mood === "talk"
          ? "M48 72 Q60 84 72 72 Q60 78 48 72"
          : "M48 74 Q60 82 72 74";

  return (
    <motion.svg
      key={mood}
      width={size}
      height={size * 1.25}
      viewBox="0 0 120 150"
      animate={bounce}
      transition={transition}
      role="img"
      aria-label="Pip the robot"
      overflow="visible"
    >
      {/* antenna */}
      <line x1="60" y1="22" x2="60" y2="8" stroke="#26241f" strokeWidth="3" />
      <motion.circle
        cx="60"
        cy="7"
        r="6"
        fill={mood === "confused" ? "#ef6f6c" : "#ffd166"}
        stroke="#26241f"
        strokeWidth="2.5"
        animate={{ opacity: [1, 0.5, 1] }}
        transition={{ duration: 1.2, repeat: Infinity }}
      />
      {/* head */}
      <rect x="18" y="22" width="84" height="72" rx="22" fill="#8fd0fa" stroke="#26241f" strokeWidth="3" />
      <rect x="28" y="34" width="64" height="50" rx="16" fill="#e3f3fe" stroke="#26241f" strokeWidth="2" />
      {/* eyes */}
      {mood === "happy" ? (
        <g fill="none" stroke="#26241f" strokeWidth="4" strokeLinecap="round">
          <path d="M40 58 Q46 50 52 58" />
          <path d="M68 58 Q74 50 80 58" />
        </g>
      ) : (
        <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 3.5, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ originY: "58px" }}>
          <circle cx="46" cy="57" r="6" fill="#26241f" />
          <circle cx="74" cy={mood === "confused" ? 54 : 57} r="6" fill="#26241f" />
          <circle cx="48" cy="55" r="2" fill="#fff" />
          <circle cx="76" cy={mood === "confused" ? 52 : 55} r="2" fill="#fff" />
        </motion.g>
      )}
      <path d={mouth} fill={mood === "talk" ? "#26241f" : "none"} stroke="#26241f" strokeWidth="3" strokeLinecap="round" />
      {/* cheeks */}
      <circle cx="34" cy="72" r="4" fill="#ffb3b0" />
      <circle cx="86" cy="72" r="4" fill="#ffb3b0" />
      {/* body */}
      <rect x="34" y="98" width="52" height="38" rx="10" fill="#8fd0fa" stroke="#26241f" strokeWidth="3" />
      <circle cx="60" cy="117" r="7" fill="#ffd166" stroke="#26241f" strokeWidth="2" />
      {/* arms */}
      <motion.path
        d="M34 108 Q20 112 16 124"
        fill="none"
        stroke="#26241f"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* right arm: raised with an open hand to wave (story) or cheer (happy),
          swinging from the shoulder; see .pip-arm-* in globals.css */}
      {mood === "wave" || mood === "happy" ? (
        <g className={mood === "wave" ? "pip-arm-wave" : "pip-arm-cheer"}>
          <path d="M86 106 Q106 102 111 82" fill="none" stroke="#26241f" strokeWidth="4" strokeLinecap="round" />
          <circle cx="112" cy="77" r="5.5" fill="#8fd0fa" stroke="#26241f" strokeWidth="2.5" />
        </g>
      ) : (
        <path d="M86 108 Q100 104 106 92" fill="none" stroke="#26241f" strokeWidth="4" strokeLinecap="round" />
      )}
    </motion.svg>
  );
}
