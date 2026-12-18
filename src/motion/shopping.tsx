import { useId, type ReactNode } from 'react';
import './shopping.css';

// The archive icons are solid shapes with transparent cuts, not outlined pictograms.
// A local mask lets each cut move independently without assuming a button background.
function Cutout({ shape, children }: { shape: string; children: ReactNode }) {
  const id = useId();
  return <>
    <defs>
      <mask id={id} x="0" y="0" width="24" height="24" maskUnits="userSpaceOnUse">
        <rect width="24" height="24" fill="white" stroke="none" />
        <g fill="none" stroke="black" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{children}</g>
      </mask>
    </defs>
    <path d={shape} mask={`url(#${id})`} fill="currentColor" stroke="none" />
  </>;
}

const bag = 'M5.57 4.69C4.74 5.38 4.52 6.55 4.08 8.89L3.33 12.89C2.72 16.19 2.41 17.83 3.31 18.92C4.21 20 5.88 20 9.23 20H14.77C18.12 20 19.79 20 20.69 18.92C21.59 17.83 21.28 16.19 20.67 12.89L19.92 8.89C19.48 6.55 19.26 5.38 18.43 4.69C17.59 4 16.4 4 14.02 4H9.98C7.6 4 6.41 4 5.57 4.69Z';
const chart = 'M3.46 3.46C2 4.93 2 7.29 2 12S2 19.07 3.46 20.54C4.93 22 7.29 22 12 22S19.07 22 20.54 20.54C22 19.07 22 16.71 22 12S22 4.93 20.54 3.46C19.07 2 16.71 2 12 2S4.93 2 3.46 3.46Z';
const cell = 'M2 12C2 8.23 2 6.34 3.17 5.17C4.34 4 6.23 4 10 4H11.5C15.27 4 17.16 4 18.33 5.17C19.5 6.34 19.5 8.23 19.5 12S19.5 17.66 18.33 18.83C17.16 20 15.27 20 11.5 20H10C6.23 20 4.34 20 3.17 18.83C2 17.66 2 15.77 2 12Z';
const plug = 'M10.8 8H13.2C15.46 8 16.59 8 17.3 8.69C18 9.38 18 10.5 18 12.73V15.27C18 17.5 18 18.62 17.3 19.31C16.59 20 15.46 20 13.2 20H12.75V22a.75.75 0 0 1-1.5 0v-2h-.45C8.54 20 7.41 20 6.7 19.31C6 18.62 6 17.5 6 15.27V12.73C6 10.5 6 9.38 6.7 8.69C7.41 8 8.54 8 10.8 8Z';

export const shoppingMotion = {
  cart: <>
    <path className="bag-receipt" fill="currentColor" stroke="none" fillRule="evenodd" opacity="0"
      d="M7.8 4.25l1 .5 1-.5 1 .5 1-.5 1 .5 1-.5 1 .5V11h-7Zm1.7 2v.8h3.55v-.8Z" />
    <Cutout shape={bag}>
      <path className="bag-handle" d="M9.17 8Q10.02 10 12 10T14.83 8" />
    </Cutout>
  </>,
  heart: <>
    <path className="favorite-lobes" fill="currentColor" stroke="none"
      d="M2 9.14C2 14 6.02 16.59 8.96 18.91C10 19.73 11 20.5 12 20.5C13 20.5 14 19.73 15.04 18.91C17.98 16.59 22 14 22 9.14C22 4.27 16.5 .83 12 5.5C7.5 .83 2 4.27 2 9.14Z" />
    <path className="favorite-echo" d="M16.5 2.1Q20.9 1.8 22.7 5.7" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1" pathLength="1" opacity="0" />
  </>,
  compare: <Cutout shape={chart}>
    <path className="compare-bar compare-low" d="M7 9v9" />
    <path className="compare-bar compare-high" d="M12 6v12" />
    <path className="compare-bar compare-short" d="M17 13v5" />
  </Cutout>,
  trash: <g fill="currentColor" stroke="none">
    <path fillRule="evenodd" d="M11.6 22h.8c2.79 0 4.18 0 5.08-.89.91-.88 1-2.33 1.19-5.24l.26-4.19c.1-1.58.15-2.36-.3-2.86-.45-.5-1.22-.5-2.75-.5H8.12c-1.53 0-2.3 0-2.75.5-.45.5-.4 1.28-.3 2.86l.26 4.19c.19 2.91.28 4.36 1.19 5.24.9.89 2.29.89 5.08.89ZM8.75 12.32a.75.75 0 0 1 1.49-.14l.5 5.26a.75.75 0 0 1-1.49.14ZM13.76 12.18a.75.75 0 0 1 1.49.14l-.5 5.26a.75.75 0 0 1-1.49-.14Z" />
    <path className="trash-lid" d="M3 6.39c0-.49.35-.88.77-.88h2.67c.53-.02.99-.4 1.17-.97l.15-.49C8.2 2.55 8.78 2 10.26 2h3.48c1.48 0 2.06.55 2.5 2.05l.15.49c.18.57.74.96 1.27.97h2.57c.42 0 .77.39.77.88s-.35.87-.77.87H3.77c-.42 0-.77-.38-.77-.87Z" />
  </g>,
  battery: <>
    <Cutout shape={cell}>
      <path className="battery-stripe battery-first" d="M7 9C7.7 10.3 7.7 13.7 7 15" />
      <path className="battery-stripe battery-second" d="M10.5 9c.7 1.3.7 4.7 0 6" />
      <path className="battery-stripe battery-third" d="M14 9c.7 1.3.7 4.7 0 6" />
    </Cutout>
    <path d="M22 10v4" strokeWidth="1.5" />
  </>,
  voltage: <>
    <path className="plug-tip" fill="currentColor" stroke="none" fillRule="evenodd" d="M10.73 7c-.85 0-1.6 0-2.23.05V5.5c0-1.4 0-2.11.34-2.61.35-.52.72-.89 3.16-.89s2.81.37 3.16.89c.34.5.34 1.21.34 2.61v1.55C14.87 7 14.12 7 13.27 7ZM11 3.75h2a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5Z" />
    <Cutout shape={plug}>
      <path className="plug-current" d="M12 12l-1.5 2h3L12 16" pathLength="1" strokeDasharray="1" />
    </Cutout>
  </>,
} as const;
