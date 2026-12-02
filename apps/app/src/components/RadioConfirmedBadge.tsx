import React from 'react';
import { Text, View } from 'react-native';
import { colors } from '../theme';

/** Small mint badge on channel people whose radio sky matches ours. */
export function RadioConfirmedBadge({ level }: { level?: 'building' | 'street' | null }) {
  return (
    <View accessible accessibilityLabel={`Radio-confirmed, ${level === 'building' ? 'same building or next door' : 'on your street'}`}
      style={{ alignSelf: 'flex-start', backgroundColor: colors.ink, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, marginTop: 6 }}>
      <Text style={{ color: colors.mint, fontSize: 11, fontWeight: '800' }}>◉ Radio-confirmed</Text>
    </View>
  );
}

