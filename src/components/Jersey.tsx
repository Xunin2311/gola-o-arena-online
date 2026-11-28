interface Props {
  shirt: string;
  trim: string;
  shorts: string;
  className?: string;
}

export default function Jersey({ shirt, trim, shorts, className }: Props) {
  return (
    <svg viewBox="0 0 64 74" className={className} aria-hidden="true">
      {/* shorts */}
      <path
        d="M19 54 H45 L47 71 H34 L32 62 L30 71 H17 Z"
        fill={shorts}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* camisa */}
      <path
        d="M22 6 L8 13 L2 27 L12 32 L17 26 L17 56 H47 V26 L52 32 L62 27 L56 13 L42 6 C38 12 26 12 22 6 Z"
        fill={shirt}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* faixa central */}
      <rect x="29" y="13" width="6" height="43" fill={trim} opacity="0.92" />
      {/* mangas */}
      <path d="M22 6 L8 13 L2 27 L12 32 L17 26 L17 11 Z" fill={trim} />
      <path d="M42 6 L56 13 L62 27 L52 32 L47 26 L47 11 Z" fill={trim} />
      {/* gola */}
      <path d="M22 6 C26 13 38 13 42 6 C38 9.5 26 9.5 22 6 Z" fill={trim} stroke="rgba(0,0,0,0.3)" strokeWidth="1" />
    </svg>
  );
}
