import { useId } from 'react';
import './controls.css';

// Keep the cut through the tile transparent, even over tinted or selected buttons.
function CloseTile() {
  const cut = useId();
  return <g data-motion-name="close">
    <defs>
      <mask id={cut} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect x="0" y="0" width="24" height="24" fill="white" stroke="none" />
        <g stroke="black" strokeWidth="1.5" fill="none">
          <path className="ctl-close-fall" d="m9.5 9.5 5 5" />
          <path className="ctl-close-rise" d="m9.5 14.5 5-5" />
        </g>
      </mask>
    </defs>
    <path mask={`url(#${cut})`} fill="currentColor" stroke="none"
      d="M12 2c4.71 0 7.07 0 8.54 1.46C22 4.93 22 7.29 22 12s0 7.07-1.46 8.54C19.07 22 16.71 22 12 22s-7.07 0-8.54-1.46C2 19.07 2 16.71 2 12s0-7.07 1.46-8.54C4.93 2 7.29 2 12 2Z" />
  </g>;
}

// Each group moves the working part of its glyph; the surrounding 24px frame never moves.
export const controlsMotion = {
  close: <CloseTile />,
  filter: <g data-motion-name="filter">
    <path className="ctl-filter-wide" d="M4 6h16" />
    <path className="ctl-filter-mid" d="M7 12h10" />
    <path className="ctl-filter-tip" d="M10 18h4" />
  </g>,
  sort: <g data-motion-name="sort">
    <g className="ctl-sort-up"><path d="M7 20V4m-3 3 3-3 3 3" /></g>
    <g className="ctl-sort-down"><path d="M17 4v16m-3-3 3 3 3-3" /></g>
  </g>,
  'sort-alphabet': <g data-motion-name="sort-alphabet" strokeWidth="2">
    <path d="M3 7h10M3 12h7M3 17h5" />
    <path className="ctl-letter-legs" pathLength="1" d="m12 17 4.5-10L21 17" />
    <path className="ctl-letter-bar" pathLength="1" d="M14.1 13.35h4.8" />
  </g>,
  'sort-popular': <g data-motion-name="sort-popular" strokeWidth="2">
    <path className="ctl-rank-first" d="M8 6h5" />
    <path className="ctl-rank-last" d="M4 16h9" />
    <path d="M6 11h7" />
    <path className="ctl-rank-drop" d="M17 4v16l3-4" />
  </g>,
  plus: <g data-motion-name="plus">
    <path className="ctl-plus-horizontal" d="M5 12h14" />
    <path className="ctl-plus-vertical" d="M12 5v14" />
  </g>,
  check: <g data-motion-name="check">
    <path className="ctl-check-ink" pathLength="1" d="m5 12 4 4L19 6" />
  </g>,
};
