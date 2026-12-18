import './secondary.css';

// The joint is fixed: only the two arms fold. The rotation sets the resting
// direction of the open-picker variant; it is never part of the animation.
function PickerJoint({ up = false }: { up?: boolean }) {
  return <g transform={up ? 'rotate(180 12 12)' : undefined}>
    <path className="sc-joint-left" d="m3 8 9 9" />
    <path className="sc-joint-right" d="m12 17 9-9" />
  </g>;
}

export const secondaryMotion = {
  minus: <>
    <path d="M5 12h6.5" />
    <path className="sc-minus-end" d="M11.5 12H19" pathLength="1" />
  </>,
  'inline-arrow': <>
    <path className="sc-arrow-shaft" d="M19.5 12H3" pathLength="1" />
    <path d="m13.5 6 6 6-6 6" />
  </>,
  'chevron-right': <>
    <path d="m7.5 3 9 9-9 9" />
    <path className="sc-entry-stem" d="M5 12h11" pathLength="1" opacity="0" />
  </>,
  'chevron-down': <PickerJoint />,
  'chevron-up': <PickerJoint up />,
  // The fallback category outlines are taken from CategoryArtwork, including
  // its lighter stroke. Artwork that has loaded doesn't use these glyphs.
  'category-connector': <g strokeWidth="1.55">
    <path d="M5 8h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2Z" />
    <path className="sc-contact-left" d="M9 12h3" />
    <path className="sc-contact-right" d="M12 12h3" />
  </g>,
  'category-adapter': <g strokeWidth="1.55">
    <path d="M3 5h7v5H3z M14 14h7v5h-7z M6.5 10v3a4 4 0 0 0 4 4H14" />
    <path className="sc-pins" pathLength="1" d="M16 14v-3" />
    <path className="sc-pins" pathLength="1" d="M19 14v-3" />
  </g>,
  'category-accessories': <g strokeWidth="1.55">
    <path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z" />
    <path className="sc-last-tile" d="M13 13h7v7h-7z" pathLength="1" />
  </g>,
  'category-category': <g strokeWidth="1.55">
    <path d="M5 6h14v12H5z" />
    <path className="sc-row" d="M8 10h8" pathLength="1" />
    <path className="sc-row sc-row-lower" d="M8 14h5" pathLength="1" />
  </g>,
} as const;
