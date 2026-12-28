// The one object of this product, drawn around the point where it meets the ground.
export function Chair({
  ink = "#1B1524",
  fill = "#FFFDF8",
  shade = true,
}: {
  ink?: string;
  fill?: string;
  shade?: boolean;
}) {
  return (
    <g>
      {shade && <ellipse cy="4" rx="62" ry="9" fill="#1B1524" opacity=".16" />}
      <path d="M-40 -178Q0 -212 40 -178L36 -72H-36Z" fill={fill} stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      <path d="M-24 -164Q0 -184 24 -164L22 -88H-22Z" fill="none" stroke={ink} strokeWidth="3" opacity=".55" />
      <circle cy="-132" r="10" fill="none" stroke={ink} strokeWidth="3" />
      <path d="M0 -122V-98M0 -106H8M0 -99H6" stroke={ink} strokeWidth="3" strokeLinecap="round" />
      <path d="M-46 -72H46L52 -52H-52Z" fill={fill} stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      <path
        d="M-48 -52L-52 2M48 -52L52 2M-32 -52L-34 -14M32 -52L34 -14"
        stroke={ink}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M-38 -108H-58V-72M38 -108H58V-72"
        fill="none"
        stroke={ink}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Whoever happens to hold the office: a shape, never a face. Dotted when they are not in a seat. */
export function Sitter({
  ink = "#5B3DF5",
  dashed = true,
  fill = dashed ? "none" : "#E9E2FF",
}: {
  ink?: string;
  dashed?: boolean;
  fill?: string;
}) {
  return (
    <g
      fill={fill}
      stroke={ink}
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={dashed ? "2 9" : undefined}
    >
      <path d="M-34 -78C-37 -52 -36 -28 -34 -2H-9L-3 -62H3L9 -2H34C36 -28 37 -52 34 -78" />
      <path d="M-45 -74C-58 -150 -44 -190 0 -192C44 -190 58 -150 45 -74Z" />
      <circle cy="-226" r="25" />
    </g>
  );
}
