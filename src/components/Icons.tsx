import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 18, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...props,
  };
}

export function HomeIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5.5 9.5V20h13V9.5M10 20v-5h4v5" />
    </svg>
  );
}

export function MapIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m3 6 5-2 8 3 5-2v13l-5 2-8-3-5 2V6Z" />
      <path d="M8 4v13M16 7v13" />
      <path d="M5 14c3-1 4-4 7-3s3 2 5 1" />
    </svg>
  );
}

export function DumbbellIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 8h10M7 16h10" />
      <circle cx="6" cy="8" r="2.1" />
      <circle cx="18" cy="8" r="2.1" />
      <circle cx="4" cy="16" r="2.1" />
      <circle cx="14" cy="16" r="2.1" />
    </svg>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="3" width="8" height="5" rx="1" />
      <rect x="3" y="13" width="5" height="8" rx="1" />
      <rect x="10" y="10" width="11" height="11" rx="1" />
    </svg>
  );
}

export function ArchiveIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 7h16v13H4z" />
      <path d="M3 4h18v3H3zM9 11h6M9 15h4" />
    </svg>
  );
}

export function NotesIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v5h4M9 12h7M9 16h5" />
    </svg>
  );
}

export function ChevronRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

export function ArrowUpRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 8h.01" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function MuseumMark(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 10 12 4l9 6M4 10h16M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M2 10h20" />
    </svg>
  );
}

export function TrendIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 17 9 12l4 2 7-8" />
      <path d="M15 6h5v5" />
    </svg>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 13a4.5 4.5 0 0 0 6.4.1l2-2a4.5 4.5 0 0 0-6.4-6.4L11 5.7" />
      <path d="M14 11a4.5 4.5 0 0 0-6.4-.1l-2 2A4.5 4.5 0 0 0 12 19.3l1-1" />
    </svg>
  );
}

export function CheckMark(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m5 12.5 4.2 4.2L19 7" />
    </svg>
  );
}
