// The faces use real cut-outs: their features stay legible on every button tone.
// A small overlapping insert lets the eyes move without moving the Figma silhouette.
const faceShell = 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Z M7.25 8.6h10.5v3.8H7.25Z M8.398 15.553a.75.75 0 0 1 1.05-.156 4.23 4.23 0 0 0 5.105 0 .75.75 0 1 1 .893 1.205 5.73 5.73 0 0 1-6.892 0 .75.75 0 0 1-.156-1.049Z';
const eyes = 'M5.2 7.6h13.6v5.8H5.2Z M8 10.5a1 1.5 0 1 0 2 0 1 1.5 0 1 0-2 0Z M14 10.5a1 1.5 0 1 0 2 0 1 1.5 0 1 0-2 0Z';

export const accountMotion = {
  user: <g fill="currentColor" stroke="none" fillRule="evenodd">
    <path d={faceShell} />
    <path d={eyes} />
    <path className="motion-profile-lid" d="M13.55 5.9h2.9v2.92q-1.45-.18-2.9 0Z" />
    <path className="motion-profile-cheek" d="M13.65 12.22q1.35-.32 2.7 0v1.7h-2.7Z" />
  </g>,
  phone: <>
    <path fill="currentColor" stroke="none" d="M16.56 12.91l-.46.45s-1.08 1.08-4.04-1.86c-2.95-2.94-1.87-4.02-1.87-4.02l.29-.28c.71-.7.77-1.83.16-2.66L9.37 2.86a2.04 2.04 0 0 0-3.11-.28L4.69 4.14c-.43.43-.72.99-.69 1.61.09 1.59.81 5 4.81 8.98 4.25 4.22 8.23 4.39 9.86 4.24.52-.05.96-.31 1.33-.67l1.42-1.41c.96-.96.69-2.59-.54-3.26l-1.91-1.04c-.81-.43-1.79-.3-2.41.32Z" />
    <g fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
      <path className="motion-phone-near" opacity="0" pathLength="1" d="M14.75 7.2a3.1 3.1 0 0 1 2.22 2.2" />
      <path className="motion-phone-far" opacity="0" pathLength="1" d="M15 4.32a6.05 6.05 0 0 1 4.85 4.83" />
    </g>
  </>,
  // These staff buttons rest on font glyphs, not the storefront's Figma assets.
  'staff-keys': <g strokeLinecap="butt" strokeLinejoin="miter">
    <rect x="4.05" y=".48" width="16.45" height="16.35" strokeWidth=".96" />
    <ellipse className="motion-key-cylinder" cx="12.3" cy="5.1" rx="3.05" ry="2.16" strokeWidth="1.55" />
    <path d="M12.3 7.8v7.5" strokeWidth="1.65" />
    <path className="motion-key-tooth" d="M12.22 13.42h2.95v1.76h-2.95Z" fill="currentColor" stroke="none" />
  </g>,
  'staff-site': <g fill="currentColor" stroke="none" fillRule="evenodd">
    <path d="M12 5.52a7.28 7.28 0 1 1 0 14.56 7.28 7.28 0 0 1 0-14.56Z M7.95 10.2h8.15v3H7.95Z M8.7 15c.18-.24.48-.24.66.01a3.32 3.32 0 0 0 5.28 0c.18-.25.5-.25.66-.01.1.15.1.35.01.52a3.85 3.85 0 0 1-6.62 0c-.09-.17-.09-.37.01-.52Z" />
    <path className="motion-staff-gaze" d="M6.1 9.7h11.8v4H6.1Z M8.48 11.57a.7.7 0 1 0 1.4 0 .7.7 0 1 0-1.4 0Z M14.12 11.57a.7.7 0 1 0 1.4 0 .7.7 0 1 0-1.4 0Z" />
  </g>,
  'staff-close': <g strokeWidth="2.05" strokeLinecap="square" transform="translate(0 -.45)">
    <path className="motion-staff-close-a" d="m8.8 8.8 6.4 6.4" />
    <path className="motion-staff-close-b" d="m15.2 8.8-6.4 6.4" />
  </g>,
  'staff-more': <g fill="currentColor" stroke="none">
    <circle className="motion-more-1" cx="5.1" cy="12" r="1.7" />
    <circle className="motion-more-2" cx="12" cy="12" r="1.7" />
    <circle className="motion-more-3" cx="18.9" cy="12" r="1.7" />
  </g>,
};
