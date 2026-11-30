interface OxpeckerLogoProps {
  size?: number;
  className?: string;
}

export function OxpeckerLogo({ size = 34, className = "" }: OxpeckerLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Cheek patch — transparent negative-space in light mode, soft silver-slate in dark mode */}
      <path
        d="M19.2 6C18.2 5.2 16.9 4.7 15.2 5C12.7 5.5 11.4 8.1 12 10.5C12.8 13 15.4 14.2 17.9 13.9C17.8 12.3 18.2 10.7 19.5 9.3L20.1 7.6Z"
        fill="var(--mp-logo-cheek)"
      />
      {/* Head, neck & fuller chest silhouette with negative-space cheek */}
      <path
        d="M20 4.2C18 2.4 14.5 2.1 12 3.6C9.5 5.1 8.7 8 8.3 11.2C8 12.9 7.5 14.2 6.7 15.2C11.2 14.2 16 16.2 18.2 20.5C19.8 23.6 20 27.2 19.2 30.2H23.6C24.8 26.4 24.5 21.6 22.3 17.6C20.9 15.1 20.2 12.6 21.4 10.6L19.3 9.4C18 10.7 17.6 12.3 17.7 13.7C15.4 14 12.9 12.8 12.2 10.4C11.6 8.1 12.9 5.6 15.3 5.1C16.9 4.8 18.2 5.4 19 6.2Z"
        fill="var(--mp-logo-body)"
      />
      {/* Broader shoulder & wing arc with subtle geometric slit */}
      <path
        d="M6 17.6C10.2 16.4 14.8 18.4 16.6 22.4C17.7 24.9 17.9 27.7 17.1 30.2H9.2L10.8 26.2L9.2 25.6L7.4 30.2H2C3.2 25.6 4.3 20.6 6 17.6Z"
        fill="var(--mp-logo-body)"
      />
      {/* Minimal geometric dot eye — always deep dark for crisp natural gaze */}
      <circle cx="16.1" cy="8.4" r="1.45" fill="var(--mp-logo-eye)" />
      {/* Faceted red beak — upper & lower planes adapt to light/dark theme */}
      <path d="M21.4 4.6Q25.4 4.6 29 6.1L20.4 7.9Z" fill="var(--mp-logo-beak-top)" />
      <path d="M20.4 7.9L29 6.1L22.4 9.6Z" fill="var(--mp-logo-beak-bottom)" />
    </svg>
  );
}
