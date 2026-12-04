import React from 'react';
import { View } from 'react-native';
import { colors } from '../theme';
import { T } from './ui';

/** Small badge on channel people whose radio sky matches ours (RadioPrint). */
export function RadioConfirmedBadge({ level }: { level?: 'building' | 'street' | null }) {
  return (
    <View accessible accessibilityLabel={`Radio-confirmed, ${level === 'building' ? 'same building or next door' : 'on your street'}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.raised, borderRadius: 6, paddingHorizontal: 8, height: 22 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.positive }} />
      <T size={12} weight={500} tone="secondary">Radio-confirmed</T>
    </View>
  );
}
