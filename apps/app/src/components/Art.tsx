import React, { useState } from 'react';
import { Image, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { API_URL } from '../lib/config';
import { ease } from '../theme';

/**
 * Rendered art (SDXL 1.0 on our own GPU, see docs/ART.md): 3D objects cut out on transparency, plus two scenes.
 * Served from public/art; a missing file simply renders nothing.
 */
export type ArtName = 'tap' | 'bulb' | 'hammer' | 'radio' | 'antenna' | 'scooter' | 'toolbox' | 'house' | 'pin' | 'star' | 'wrench' | 'street' | 'map';
export const TRADE_ART: Record<string, ArtName> = { plumber: 'tap', electrician: 'bulb', carpenter: 'hammer' };

export function artUrl(name: ArtName): string {
  return `${API_URL}/app/art/${name}.webp`;
}

export function Art({ name, size, w, h, style, rotate = 0, float, label, fallback = null }: {
  name: ArtName; size?: number; w?: number | `${number}%`; h?: number; style?: StyleProp<ViewStyle>; rotate?: number; float?: number; label?: string; fallback?: React.ReactNode;
}) {
  const [ok, setOk] = useState(true);
  if (!ok) return <>{fallback}</>;
  const width = w ?? size ?? 64, height = h ?? size ?? 64;
  const bob = float != null ? ({
    animationKeyframes: { '0%': { transform: `translateY(0px) rotate(${rotate}deg)` }, '50%': { transform: `translateY(-8px) rotate(${rotate + 3}deg)` }, '100%': { transform: `translateY(0px) rotate(${rotate}deg)` } },
    animationDuration: `${4 + float}s`, animationIterationCount: 'infinite', animationTimingFunction: ease,
  } as unknown as ViewStyle) : null;
  return (
    <View accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'image' : undefined} pointerEvents="none"
      style={[{ width, height, transform: [{ rotate: `${rotate}deg` }] } as ViewStyle, bob, style]}>
      <Image source={{ uri: artUrl(name) }} onError={() => setOk(false)} resizeMode="contain" style={{ width: '100%', height: '100%' } as ImageStyle} />
    </View>
  );
}
