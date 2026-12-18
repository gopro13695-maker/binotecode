import { accountMotion } from './account';
import { controlsMotion } from './controls';
import { navigationMotion } from './navigation';
import { secondaryMotion } from './secondary';
import { shoppingMotion } from './shopping';
import './account.css';
import './button-icon-motion.css';

const drawings = { ...accountMotion, ...controlsMotion, ...navigationMotion, ...secondaryMotion, ...shoppingMotion };
export type MotionIconName = keyof typeof drawings;
export const BUTTON_MOTION_NAMES = Object.keys(drawings) as MotionIconName[];

export function ButtonIconMotion({ name, variant }: { name: MotionIconName; variant?: 'compact' | 'wide' | 'collapsed' | 'expanded' }) {
  return <svg className="btn-icon-motion" data-motion-name={name} data-motion-variant={variant} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false">{drawings[name]}</svg>;
}

export function MotionTextGlyph({ name, children }: { name: MotionIconName; children: string }) {
  return <span className="btn-motion-text"><span className="btn-motion-rest">{children}</span><ButtonIconMotion name={name} /></span>;
}

export function MotionChevron({ direction = 'right' }: { direction?: 'right' | 'up' | 'down' | 'disclosure' }) {
  return <span className="btn-motion-chevron" data-direction={direction} aria-hidden="true">
    <i className="store-chevron btn-motion-rest" />
    {direction === 'disclosure'
      ? <><ButtonIconMotion name="chevron-down" variant="collapsed" /><ButtonIconMotion name="chevron-up" variant="expanded" /></>
      : <ButtonIconMotion name={`chevron-${direction}`} />}
  </span>;
}
