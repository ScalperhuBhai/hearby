import { useEffect, useState } from 'react';
import { AccessibilityInfo, type ViewStyle } from 'react-native';
import { PERSPECTIVE } from '../theme';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduced(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

/** Slow 3D tilt. Collapses to flat when motion is reduced. */
export function tilt(rx: number, ry: number, reduced: boolean, rz = 0): ViewStyle {
  if (reduced) return {};
  return { transform: [{ perspective: PERSPECTIVE }, { rotateX: `${rx}deg` }, { rotateY: `${ry}deg` }, { rotateZ: `${rz}deg` }] };
}

/** CSS transition on web so state changes glide (no JS animation). */
export const glide = { transitionProperty: 'transform, opacity', transitionDuration: '700ms', transitionTimingFunction: 'ease-out' } as unknown as ViewStyle;
