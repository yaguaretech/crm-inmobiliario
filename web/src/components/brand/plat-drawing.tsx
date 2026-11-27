/**
 * A subdivision plan that draws itself: streets first, then the blocks, then lots
 * settling in. Pure geometry, no client data, painted in the tenant's brand ink, so
 * every organization gets it in its own colors. Taken from the "route draws itself"
 * idea of the inmuebles_saas demo.
 */
const W = 520;
const H = 560;
const STREETS_X = [70, 210, 350, 490];
const STREETS_Y = [60, 200, 340, 480];

// Deterministic lot pattern: which lots are filled (sold/reserved feel) per block.
const FILLED = new Set(["0-1", "0-4", "1-0", "1-3", "1-5", "2-2", "3-1", "3-4", "4-0", "4-5", "5-3", "6-2", "7-0", "7-4", "8-1", "8-5"]);

export function PlatDrawing({ className }: { className?: string }) {
  const blocks: Array<{ x: number; y: number; i: number }> = [];
  for (let r = 0; r < STREETS_Y.length - 1; r++)
    for (let c = 0; c < STREETS_X.length - 1; c++) blocks.push({ x: STREETS_X[c]! + 12, y: STREETS_Y[r]! + 12, i: r * 3 + c });
  const bw = STREETS_X[1]! - STREETS_X[0]! - 24;
  const bh = STREETS_Y[1]! - STREETS_Y[0]! - 24;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden fill="none" stroke="currentColor">
      {STREETS_X.map((x, i) => (
        <line key={`x${i}`} className="plat-line" x1={x} y1={0} x2={x} y2={H} strokeWidth={1.5} strokeOpacity={0.35} style={{ ["--len" as string]: H, ["--d" as string]: `${i * 90}ms` }} />
      ))}
      {STREETS_Y.map((y, i) => (
        <line key={`y${i}`} className="plat-line" x1={0} y1={y} x2={W} y2={y} strokeWidth={1.5} strokeOpacity={0.35} style={{ ["--len" as string]: W, ["--d" as string]: `${150 + i * 90}ms` }} />
      ))}
      {/* A curved access road gives the plan its own shape. */}
      <path className="plat-line" d="M0 520 C 140 470, 220 560, 360 505 S 520 430, 520 400" strokeWidth={6} strokeOpacity={0.5} strokeLinecap="round" style={{ ["--len" as string]: 700, ["--d" as string]: "350ms" }} />
      {blocks.map((b) => {
        const per = (2 * (bw + bh)) | 0;
        const lotW = bw / 3;
        const lotH = bh / 2;
        return (
          <g key={b.i}>
            <rect className="plat-line" x={b.x} y={b.y} width={bw} height={bh} rx={4} strokeWidth={1.25} strokeOpacity={0.7} style={{ ["--len" as string]: per, ["--d" as string]: `${700 + b.i * 70}ms` }} />
            {Array.from({ length: 6 }, (_, k) => {
              const col = k % 3;
              const row = (k / 3) | 0;
              const filled = FILLED.has(`${b.i}-${k}`);
              return (
                <rect
                  key={k}
                  className="plat-lot"
                  x={b.x + col * lotW + 3}
                  y={b.y + row * lotH + 3}
                  width={lotW - 6}
                  height={lotH - 6}
                  rx={2}
                  fill="currentColor"
                  fillOpacity={filled ? 0.24 : 0.07}
                  stroke="none"
                  style={{ ["--d" as string]: `${1300 + b.i * 60 + k * 35}ms` }}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
