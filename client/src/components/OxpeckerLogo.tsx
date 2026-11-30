interface OxpeckerLogoProps {
  size?: number;
  className?: string;
}

export function OxpeckerLogo({ size = 34, className = "" }: OxpeckerLogoProps) {
  const width = Math.round(size * 1.125);
  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 36 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Cheek patch — transparent negative-space in light mode, soft silver-slate in dark mode */}
      <path
        d="M23.2 5.4C22 4.6 20.3 4 18.4 4.1C15.7 4.3 13.9 6.5 14.4 9.2C14.8 11.8 17.6 13.3 20 12.2C21.3 11.6 22.1 10.3 23.3 9L24.1 7.2Z"
        fill="var(--mp-logo-cheek)"
      />
      {/* Head, neck & plump rounded belly silhouette */}
      <path
        d="M23.4 4.2C21 2 16.8 1.9 13.8 4C10.8 6.1 9.8 9.8 8.5 13.6C12.2 12.2 16.6 12.7 18.8 15.2C21.3 18 21.1 22.8 18.2 26.2C16.2 28.5 13.4 29.6 10.4 30H21.8C26.8 30 30.2 26.2 30.2 21.2C30.2 17.6 28.4 14.8 26.2 13C25 12 24.4 10.6 25 9.4L23 9C21.8 10.2 21 11.4 19.8 12C17.6 13 15 11.6 14.6 9.1C14.2 6.6 16 4.5 18.5 4.3C20.1 4.2 21.4 4.8 22.4 5.5Z"
        fill="var(--mp-logo-body)"
      />
      {/* Sweeping rounded wing separated by bold negative-space arc */}
      <path
        d="M1.5 30C4 24.5 6.2 19.2 8.6 16.5C10.6 14.3 14.2 13.8 16.4 15.6C18.8 17.6 18.8 21.8 16.2 25C13.4 28.4 8.2 30 1.5 30Z"
        fill="var(--mp-logo-body)"
      />
      {/* Minimal geometric dot eye — always deep dark */}
      <circle cx="19.1" cy="7.5" r="1.45" fill="var(--mp-logo-eye)" />
      {/* Faceted red beak — upper & lower planes adapt to light/dark theme */}
      <path d="M24.4 4.7Q29.2 4.7 33.6 6.2L23.5 7.6Z" fill="var(--mp-logo-beak-top)" />
      <path d="M23.5 7.6L33.6 6.2L25.4 9.1Z" fill="var(--mp-logo-beak-bottom)" />
    </svg>
  );
}
