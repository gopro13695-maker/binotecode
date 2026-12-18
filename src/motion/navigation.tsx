import { useId, type ReactNode } from 'react';
import './navigation.css';

// The archive uses a folded map for «Город», a nut for settings and a shared
// rounded tile for menu/external. Keep their outlines; move the details inside.
const tile = 'M3.46 20.54C4.93 22 7.29 22 12 22S19.07 22 20.54 20.54 22 16.71 22 12 22 4.93 20.54 3.46 16.71 2 12 2 4.93 2 3.46 3.46 2 7.29 2 12 2 19.07 3.46 20.54Z';
const nut = 'M12.43 2C11.31 2 10.3 2.6 8.27 3.8L7.58 4.21C5.56 5.41 4.54 6.01 3.98 7S3.43 9.19 3.43 11.59V12.41C3.43 14.81 3.43 16.01 3.98 17S5.56 18.59 7.58 19.79L8.27 20.2C10.3 21.4 11.31 22 12.43 22S14.56 21.4 16.58 20.2L17.27 19.79C19.3 18.59 20.31 17.99 20.87 17S21.43 14.81 21.43 12.41V11.59C21.43 9.19 21.43 7.99 20.87 7S19.3 5.41 17.27 4.21L16.58 3.8C14.56 2.6 13.54 2 12.43 2Z';

/** A live cutout rather than an ink-coloured stroke: these glyphs sit on
 *  white, tinted and primary buttons. Each instance needs its own stencil. */
function Stencil({ name, outline = tile, children }: { name: string; outline?: string; children: ReactNode }) {
  const id = `nav-${useId()}`;
  return <g data-motion-name={name}>
    <defs><mask id={id} x="0" y="0" width="24" height="24" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse">
      <rect width="24" height="24" fill="white" stroke="none" />
      {children}
    </mask></defs>
    <path d={outline} fill="currentColor" stroke="none" mask={`url(#${id})`} />
  </g>;
}

const launch = 'M9.17 14.83 14.83 9.17M10.58 9.17h4.25v4.25';

export const navigationMotion = {
  search: <g data-motion-name="search">
    <path d="m15.4 15.4 6.78 6.78" strokeWidth="3.64" />
    <circle className="nav-lens" cx="9.74" cy="9.74" r="7.92" strokeWidth="3.64" />
    <path className="nav-reflection" d="M5.12 10.1a4.62 4.62 0 0 1 4.62-4.98" pathLength="1" strokeWidth="1.3" opacity="0" />
  </g>,
  pin: <g data-motion-name="pin" fill="currentColor" stroke="none">
    <path className="nav-map-west" d="M2.44 5.15C2 5.64 2 6.49 2 8.2V17.59C2 18.8 2 19.4 2.31 19.85S3.18 20.5 4.28 20.88L5.57 21.33C6.27 21.57 6.81 21.76 7.27 21.88 7.56 21.96 7.83 21.73 7.83 21.42V6.27C7.83 6.02 7.65 5.81 7.41 5.75 7.02 5.65 6.55 5.49 5.91 5.27 4.36 4.73 3.58 4.46 2.99 4.73 2.78 4.83 2.59 4.97 2.44 5.15Z" />
    <path d="M12.62 3.48 11.08 4.55C10.53 4.93 10.12 5.21 9.77 5.41 9.61 5.51 9.5 5.68 9.5 5.87V20.92C9.5 21.29 9.88 21.52 10.2 21.32 10.53 21.11 10.91 20.84 11.38 20.52L12.92 19.45C13.47 19.07 13.88 18.79 14.23 18.59 14.39 18.49 14.5 18.32 14.5 18.13V3.08C14.5 2.71 14.12 2.48 13.8 2.68 13.47 2.89 13.09 3.16 12.62 3.48Z" />
    <path className="nav-map-east" d="M19.72 3.12 18.43 2.67C17.73 2.43 17.19 2.24 16.73 2.12 16.44 2.04 16.17 2.28 16.17 2.58V17.73C16.17 17.98 16.35 18.19 16.59 18.25 16.98 18.35 17.45 18.51 18.09 18.73 19.64 19.27 20.42 19.54 21.01 19.27 21.22 19.17 21.41 19.03 21.56 18.85 22 18.36 22 17.51 22 15.8V6.41C22 5.2 22 4.6 21.69 4.15 21.37 3.69 20.82 3.5 19.72 3.12Z" />
  </g>,
  back: <g data-motion-name="back" strokeWidth="1.9">
    <path className="nav-back-shaft" d="M19 12H5" />
    <path className="nav-back-tip" d="m12 19-7-7 7-7" />
  </g>,
  external: <Stencil name="external">
    <g fill="none" stroke="black" strokeWidth="1.5">
      <path className="nav-launch-out" d={launch} />
      <path className="nav-launch-in" d={launch} opacity="0" />
    </g>
  </Stencil>,
  menu: <Stencil name="menu">
    <g fill="none" stroke="black" strokeWidth="1.5">
      <path className="nav-menu-row nav-row-first" d="M6 8h12" />
      <path className="nav-menu-row nav-row-second" d="M6 12h12" />
      <path className="nav-menu-row nav-row-third" d="M6 16h12" />
    </g>
  </Stencil>,
  settings: <Stencil name="settings" outline={nut}>
    <circle cx="12.43" cy="12" r="3.75" stroke="none" fill="black" />
    <path className="nav-socket" d="m12.43 8.4 3.12 1.8v3.6l-3.12 1.8-3.12-1.8v-3.6Z" fill="black" stroke="none" />
    <path className="nav-detent" d="M12.43 5.4A6.6 6.6 0 0 1 19.03 12" stroke="black" strokeWidth="1.15" pathLength="1" opacity="0" />
  </Stencil>,
} as const;
