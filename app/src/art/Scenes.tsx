// Drawings from a committee's life. Flat line art, ink outlines, one violet light.
import { Chair, Sitter } from "./Chair";

const INK = "#1B1524",
  PAPER = "#FFFDF8",
  VIOLET = "#5B3DF5",
  LILAC = "#CDBDFF",
  WHEAT = "#F2C14E",
  MOSS = "#2F6B4F",
  RED = "#B93A2B";
const line = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round", fill: PAPER } as const;

/** Ground shared by every scene, so they read as one place. */
function Land({ w = 560, y = 250, h = 90 }: { w?: number; y?: number; h?: number }) {
  const n = 7,
    tones = ["#DCD3F7", "#F0E4BF", "#D9E2D0", "#CFC2F4", "#EADDB4", "#DDE6D6", "#C6B7F2"];
  return (
    <g>
      {tones.map((t, i) => {
        const a = (i / n) * w,
          b = ((i + 1) / n) * w,
          far = (x: number) => w / 2 + (x - w / 2) * 0.55;
        return <path key={t} d={`M${far(a)} ${y}H${far(b)}L${b} ${y + h}H${a}Z`} fill={t} />;
      })}
      <path
        d={`M0 ${y + 2}Q${w / 4} ${y - 8} ${w / 2} ${y}T${w} ${y - 3}`}
        fill="none"
        stroke={INK}
        strokeOpacity=".3"
        strokeWidth="1.5"
      />
    </g>
  );
}

export function VoteScene() {
  return (
    <svg viewBox="0 0 560 340" aria-hidden="true">
      <Land />
      <ellipse cx="280" cy="300" rx="150" ry="14" fill={INK} opacity=".14" />
      <path d="M170 172H390V296H170Z" {...line} />
      <path d="M170 172L196 140H364L390 172Z" {...line} fill="#F1ECFB" />
      <path d="M244 156H316" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <circle cx="280" cy="232" r="24" fill="none" stroke={VIOLET} strokeWidth="4" />
      <path
        d="M269 232L277 241L293 222"
        fill="none"
        stroke={VIOLET}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="slip">
        <path d="M252 66H308V152H252Z" {...line} />
        <path d="M264 84H296M264 98H290" stroke={INK} strokeWidth="3" opacity=".4" />
        <path
          d="M266 118L275 127L294 108"
          fill="none"
          stroke={MOSS}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="rotate(-12 116 268)">
        <path d="M88 236H144V300H88Z" {...line} />
        <path
          d="M102 270L112 280L130 258"
          fill="none"
          stroke={MOSS}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g transform="rotate(9 452 276)">
        <path d="M424 246H480V306H424Z" {...line} fill="#FBF1D2" />
        <path
          d="M438 280L448 290L466 268"
          fill="none"
          stroke={MOSS}
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function AcceptScene() {
  return (
    <svg viewBox="0 0 560 340" aria-hidden="true">
      <defs>
        <radialGradient id="lit">
          <stop offset="0" stopColor="#7C5CFF" stopOpacity=".5" />
          <stop offset="1" stopColor="#B8A4FF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <Land />
      <ellipse cx="200" cy="230" rx="190" ry="120" fill="url(#lit)" />
      <g transform="translate(200 312) scale(1.12)">
        <Chair />
        <Sitter dashed={false} />
      </g>
      <g transform="rotate(-5 420 210)">
        <path d="M330 130H512V288H330Z" {...line} />
        <path
          d="M350 156H440M350 174H490M350 192H476"
          stroke={INK}
          strokeWidth="3"
          opacity=".35"
          strokeLinecap="round"
        />
        <path
          d="M350 250C366 226 372 262 388 242S412 236 424 248S446 240 458 246"
          fill="none"
          stroke={VIOLET}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path d="M350 262H470" stroke={INK} strokeWidth="2" opacity=".5" />
        <circle cx="488" cy="262" r="16" fill={VIOLET} stroke={INK} strokeWidth="3" />
      </g>
      <path d="M470 236L524 154L536 162L482 244L466 252Z" {...line} fill={WHEAT} />
    </svg>
  );
}

export function RefusedScene() {
  return (
    <svg viewBox="0 0 560 340" aria-hidden="true">
      <Land />
      <g transform="translate(396 312) scale(1.05)">
        <Chair ink="#6F6484" fill="#F1ECFB" />
      </g>
      <ellipse cx="190" cy="304" rx="120" ry="11" fill={INK} opacity=".14" />
      <g transform="rotate(-6 190 220)">
        <path d="M76 154H304V292H76Z" {...line} />
        <path d="M76 154L190 238L304 154" {...line} fill="none" />
        <path d="M76 292L158 216M304 292L222 216" stroke={INK} strokeWidth="3" opacity=".4" />
        <g transform="rotate(-10 196 238)">
          <rect x="112" y="212" width="168" height="50" rx="7" fill="#FFFDF8" stroke={RED} strokeWidth="5" />
          <path d="M130 237H262" stroke={RED} strokeWidth="5" strokeLinecap="round" strokeDasharray="14 9" />
        </g>
      </g>
      <g transform="translate(150 92) rotate(28)" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round">
        <circle r="20" fill={PAPER} />
        <path d="M20 0H92M72 0V16M88 0V20" />
      </g>
      <path d="M250 60L276 86M276 60L250 86" stroke={RED} strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** A ledger left open at the last thing anybody could write in it. */
export function Ledger() {
  const rows = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <svg viewBox="0 0 640 460" aria-hidden="true">
      <ellipse cx="320" cy="428" rx="290" ry="18" fill={INK} opacity=".13" />
      <path
        d="M34 66Q170 34 320 76Q470 34 606 66V404Q470 374 320 414Q170 374 34 404Z"
        {...line}
        strokeWidth={5}
        fill="#E7DCC0"
      />
      <path d="M50 58Q178 30 320 70V398Q178 360 50 388Z" {...line} />
      <path d="M590 58Q462 30 320 70V398Q462 360 590 388Z" {...line} />
      <g stroke={INK} strokeOpacity=".16" strokeWidth="2">
        {rows.map((r) => (
          <path
            key={r}
            d={`M66 ${108 + r * 34}Q180 ${84 + r * 34} 304 ${116 + r * 34}M336 ${116 + r * 34}Q460 ${84 + r * 34} 574 ${108 + r * 34}`}
            fill="none"
          />
        ))}
      </g>
      <path d="M236 60V372M404 60V372" stroke={RED} strokeOpacity=".35" strokeWidth="2" />
      <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity=".75">
        <path d="M78 98C92 84 96 108 110 94S138 92 150 100S178 90 190 98" />
        <path d="M78 132C98 118 104 142 122 128S156 128 172 134" />
        <path d="M78 166C88 154 100 176 114 162S150 160 162 168S188 160 198 168" />
        <path d="M78 200C96 186 106 210 122 196" />
        <path d="M252 104H288M252 138H280M252 172H292M252 206H276" strokeWidth="2.5" />
      </g>
      <g className="faint" fill="none" stroke={VIOLET} strokeWidth="3.5" strokeLinecap="round">
        <path d="M80 246C100 220 104 262 122 240S150 226 158 246S190 236 204 244" strokeDasharray="3 9" />
      </g>
      <path d="M420 300L548 176L564 192L436 316L412 324Z" {...line} fill={WHEAT} />
      <path d="M420 300L436 316" stroke={INK} strokeWidth="3" />
      <path d="M320 70V398" stroke={INK} strokeWidth="4" />
      <path d="M300 74V438L314 424L328 438V74Z" {...line} fill={LILAC} strokeWidth={3} />
    </svg>
  );
}

/** One delegated entry as a letter: the text, then a seal for each office. */
export function Letter({ seals = 2 }: { seals?: 1 | 2 }) {
  const seal = (x: number, on: boolean, mark: string) => (
    <g transform={`translate(${x} 402)`} opacity={on ? 1 : 0.25}>
      <path
        d="M-14 24L-22 66L0 52L22 66L14 24Z"
        fill={on ? LILAC : PAPER}
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M0 -36C12 -40 20 -30 30 -24S40 -6 36 4S26 26 14 32S-14 36 -24 28S-40 8 -36 -6S-16 -34 0 -36Z"
        fill={on ? VIOLET : PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      <path
        d={mark}
        fill="none"
        stroke={on ? PAPER : INK}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
  return (
    <svg viewBox="0 0 520 500" aria-hidden="true">
      <ellipse cx="262" cy="480" rx="220" ry="13" fill={INK} opacity=".13" />
      <path d="M58 40H430L470 80V396H58Z" {...line} strokeWidth={5} />
      <path d="M430 40V80H470" {...line} fill="#EDE6FF" />
      <g stroke={INK} strokeWidth="3" opacity=".22" strokeLinecap="round">
        <path d="M92 96H300M92 126H420M92 156H404M92 186H430M92 216H360" />
      </g>
      <rect x="92" y="246" width="240" height="44" rx="8" fill="#FBF1D2" stroke={INK} strokeWidth="3" />
      <path d="M110 268H220M240 268H312" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M92 326H200M92 346H168" stroke={INK} strokeWidth="3" opacity=".22" strokeLinecap="round" />
      {seal(190, true, "M-9 -8A9 9 0 1 0 9 -8A9 9 0 1 0 -9 -8M0 2V18M0 12H7")}
      {seal(330, seals === 2, "M-12 14H12M-9 14V-6Q0 -16 9 -6V14")}
    </svg>
  );
}

/** Who has to be there for a payment of this size. */
export function WhoSigns({ level }: { level: 1 | 2 | 3 }) {
  const on = (yes: boolean) => ({ ink: yes ? INK : "#A79FB6", fill: yes ? PAPER : "#F3EFE6" });
  return (
    <svg viewBox="0 0 620 330" aria-hidden="true">
      <defs>
        <radialGradient id="who">
          <stop offset="0" stopColor="#7C5CFF" stopOpacity=".45" />
          <stop offset="1" stopColor="#B8A4FF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <Land w={620} y={236} h={94} />
      <ellipse
        className="slide"
        cx={level === 1 ? 170 : level === 2 ? 245 : 460}
        cy="210"
        rx={level === 1 ? 140 : 200}
        ry="120"
        fill="url(#who)"
      />
      <g transform="translate(170 304)">
        <Chair {...on(level < 3)} />
        {level < 3 && <Sitter dashed={false} />}
      </g>
      <g transform="translate(320 304)">
        <Chair {...on(level === 2)} />
        {level === 2 && <Sitter dashed={false} />}
      </g>
      <g
        transform="translate(480 300)"
        stroke={level === 3 ? INK : "#A79FB6"}
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill={level === 3 ? WHEAT : "#F3EFE6"}
      >
        <ellipse cy="4" rx="70" ry="9" fill={INK} opacity=".14" stroke="none" />
        <path d="M-14 -150Q0 -190 14 -150V-128H-14Z" fill={level === 3 ? PAPER : "#F3EFE6"} />
        <path d="M-24 -128H24Q30 -64 58 -28H-58Q-30 -64 -24 -128Z" />
        <path d="M-66 -28H66" strokeWidth="8" />
        <circle cy="-10" r="10" fill={level === 3 ? INK : "#A79FB6"} />
        {level === 3 && (
          <path
            d="M-88 -96Q-100 -76 -88 -56M-106 -108Q-124 -76 -106 -44M88 -96Q100 -76 88 -56M106 -108Q124 -76 106 -44"
            fill="none"
            stroke={VIOLET}
            strokeWidth="4"
          />
        )}
      </g>
    </svg>
  );
}

/** A ring of keys. The ones that are lost are only outlines. */
export function KeyRing({ total = 3, lost = 1 }: { total?: number; lost?: number }) {
  const n = Math.min(Math.max(total, 1), 8),
    spread = Math.min(150, 34 * (n - 1));
  return (
    <svg viewBox="0 0 440 340" aria-hidden="true">
      <circle cx="220" cy="84" r="52" fill="none" stroke={INK} strokeWidth="9" />
      <circle cx="220" cy="84" r="52" fill="none" stroke={LILAC} strokeWidth="3" />
      {Array.from({ length: n }, (_, i) => {
        const gone = i >= n - lost,
          turn = n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1);
        return (
          <g
            key={i}
            transform={`rotate(${-turn} 220 84) translate(220 136)`}
            fill={gone ? "none" : i % 2 ? WHEAT : PAPER}
            stroke={gone ? RED : INK}
            strokeWidth="4.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            strokeDasharray={gone ? "3 9" : undefined}
          >
            <path d="M-20 18A20 20 0 1 1 20 18A20 20 0 1 1 -20 18" />
            <path d="M-6 38H6V150H-6ZM6 110H26V122H6M6 132H20V144H6" />
          </g>
        );
      })}
    </svg>
  );
}

export function MinuteBook() {
  return (
    <svg viewBox="0 0 420 300" aria-hidden="true">
      <ellipse cx="210" cy="276" rx="170" ry="13" fill={INK} opacity=".13" />
      <path d="M56 232L92 60H336L368 232Z" {...line} strokeWidth={5} fill={LILAC} />
      <path d="M56 232H368V262H64Q50 262 56 232Z" {...line} strokeWidth={5} />
      <path d="M70 242H360M70 252H360" stroke={INK} strokeWidth="2" opacity=".3" />
      <path d="M150 98H284L292 150H142Z" {...line} />
      <path d="M170 116H264M168 132H250" stroke={INK} strokeWidth="3" opacity=".45" strokeLinecap="round" />
      <path d="M300 232V288L313 274L326 288V232Z" {...line} fill={WHEAT} strokeWidth={3} />
    </svg>
  );
}
