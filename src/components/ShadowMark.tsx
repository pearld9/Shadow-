interface ShadowMarkProps {
  size?: number;
}

export function ShadowMark({ size = 24 }: ShadowMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="16" cy="16" r="13.5" stroke="rgba(255,255,255,0.18)" strokeWidth="1.25" />
      <path
        d="M16 4.5C9.64873 4.5 4.5 9.64873 4.5 16C4.5 22.3513 9.64873 27.5 16 27.5C19.6 27.5 22.82 25.84 24.92 23.24C20.22 23.86 15.8 20.42 15.3 15.65C14.84 11.24 17.85 7.26 22.14 6.26C20.34 5.14 18.24 4.5 16 4.5Z"
        fill="url(#shadowEclipseGrad)"
      />
      <circle cx="20.5" cy="13.5" r="2.25" fill="#9D91FF" />
      <defs>
        <linearGradient id="shadowEclipseGrad" x1="4.5" y1="4.5" x2="25" y2="27.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F4F5F8" />
          <stop offset="1" stopColor="#7C6CF6" />
        </linearGradient>
      </defs>
    </svg>
  );
}
