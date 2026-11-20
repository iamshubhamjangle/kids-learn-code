"use client";
// Backdrops for the stage. Add a scene by adding a case here and using its
// name in a lesson's `scene:` field.

export function Scene({ name }: { name?: string }) {
  return (
    <>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {name === "shop-apples" ? <Shop /> : <Space crashed={name === "crash-site"} />}
      </svg>
      {name === "shop-apples" && (
        // Props sit at a fixed size beside Pip, whatever the stage size.
        <svg className="absolute bottom-4 left-[170px] w-[210px]" viewBox="118 180 180 96" aria-hidden>
          <ShopCounter />
        </svg>
      )}
    </>
  );
}

const STARS = [
  [40, 30], [120, 70], [210, 25], [300, 60], [390, 20], [470, 75], [550, 35], [80, 120], [520, 130], [250, 110],
];

function Space({ crashed }: { crashed: boolean }) {
  return (
    <g>
      <rect width="600" height="320" fill="#232a45" />
      {STARS.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 2.5 : 1.6} fill="#fff7d6" opacity={0.85} />
      ))}
      <circle cx="510" cy="70" r="26" fill="#ffd166" opacity="0.9" />
      <path d="M0 260 Q150 230 300 255 T600 250 V320 H0 Z" fill="#6a5a8c" />
      <path d="M0 285 Q200 265 400 285 T600 280 V320 H0 Z" fill="#544874" />
      {crashed && (
        <g transform="translate(400 210) rotate(-18)">
          <ellipse cx="0" cy="30" rx="70" ry="10" fill="#3d3358" />
          <path d="M-55 20 Q0 -40 55 20 Z" fill="#d9dde8" stroke="#26241f" strokeWidth="3" />
          <circle cx="0" cy="2" r="11" fill="#8fd0fa" stroke="#26241f" strokeWidth="3" />
          <path d="M40 12 l18 -8 M44 20 l20 2" stroke="#ef6f6c" strokeWidth="4" strokeLinecap="round" />
          <circle cx="-30" cy="-30" r="6" fill="#bbb" opacity="0.6" />
          <circle cx="-42" cy="-48" r="9" fill="#bbb" opacity="0.4" />
        </g>
      )}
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

function ShopCounter() {
  const apples = (x: number, n: number) =>
    Array.from({ length: n }, (_, i) => (
      <g key={i} transform={`translate(${x + i * 26} 198)`}>
        <circle r="11" fill="#ef6f6c" stroke="#26241f" strokeWidth="2.5" />
        <path d="M0 -11 q2 -7 6 -9" stroke="#26241f" strokeWidth="2.5" fill="none" />
      </g>
    ));
  return (
    <g>
      <rect x="125" y="210" width="165" height="60" rx="8" fill="#c98a55" stroke="#26241f" strokeWidth="3" />
      {apples(142, 2)}
      {apples(214, 3)}
      <text x="148" y="248" fontSize="22" fontWeight="800" fill="#26241f">2</text>
      <text x="190" y="248" fontSize="22" fontWeight="800" fill="#26241f">+</text>
      <text x="235" y="248" fontSize="22" fontWeight="800" fill="#26241f">3</text>
    </g>
  );
}
