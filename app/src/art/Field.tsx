// Strips of glebe land running to the horizon, in one-point perspective.
import type { ReactNode } from "react";

const DAY = ["#DCD3F7", "#E9DFC4", "#CFC2F4", "#F0E4BF", "#D9E2D0", "#C6B7F2", "#EADDB4", "#DDE6D6"];
const DUSK = ["#3A2C63", "#4A3A52", "#33265C", "#5A4650", "#2F3A4A", "#41317A", "#54424E", "#2B3546"];
const STRIPS = 22,
  HORIZON = 560,
  CENTRE = 800,
  BOTTOM = 1000;

const strips = Array.from({ length: STRIPS }, (_, i) => {
  const near = (i - STRIPS / 2) * 210 + CENTRE,
    far = (i - STRIPS / 2) * 46 + CENTRE;
  const parts = i % 2 ? 5 : 3;
  return {
    land: `M${far} ${HORIZON}H${far + 46}L${near + 210} ${BOTTOM}H${near}Z`,
    furrows: Array.from({ length: parts - 1 }, (_, k) => {
      const f = (k + 1) / parts;
      return `M${(far + 46 * f).toFixed(1)} ${HORIZON}L${(near + 210 * f).toFixed(1)} ${BOTTOM}`;
    }).join(""),
  };
});
const furrows = strips.map((s) => s.furrows).join("");

/** `low` draws only the ground, stretched to its box, with the horizon near the top edge. */
export function Field({
  dusk = false,
  low = false,
  children,
}: {
  dusk?: boolean;
  low?: boolean;
  children?: ReactNode;
}) {
  const land = dusk ? DUSK : DAY,
    sky = dusk ? "#1B1524" : "#F6F3EC",
    id = dusk ? "dusk" : "day";
  return (
    <svg
      className="field"
      viewBox={low ? "0 530 1600 470" : "0 0 1600 1000"}
      preserveAspectRatio={low ? "none" : "xMidYMax slice"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky} />
          <stop offset=".22" stopColor={sky} stopOpacity=".25" />
          <stop offset="1" stopColor={sky} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#7C5CFF" stopOpacity=".62" />
          <stop offset=".45" stopColor="#B8A4FF" stopOpacity=".30" />
          <stop offset="1" stopColor="#B8A4FF" stopOpacity="0" />
        </radialGradient>
      </defs>
      {strips.map((s, i) => (
        <path key={i} d={s.land} fill={land[(i * 3) % land.length]} />
      ))}
      <path d={furrows} stroke={dusk ? "#fff" : "#1B1524"} strokeOpacity=".10" strokeWidth="1.4" />
      <rect y="558" width="1600" height="442" fill={`url(#${id}-fade)`} />
      <path
        d="M0 560Q400 534 800 554T1600 546"
        fill="none"
        stroke={dusk ? "#CDBDFF" : "#1B1524"}
        strokeOpacity=".28"
        strokeWidth="1.5"
      />
      <ellipse className="halo" cx="800" cy="650" rx="470" ry="250" fill={`url(#${id}-glow)`} />
      {children}
    </svg>
  );
}
