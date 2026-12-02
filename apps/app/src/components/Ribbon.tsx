import React from 'react';
import { ScrollView, Text, View, type ViewStyle } from 'react-native';
import { colors, radius } from '../theme';
import type { ChannelPerson } from '../lib/types';
import { bandTile, trustLabel } from '../lib/format';
import { useReducedMotion } from './motion';
import { Label, PagerDots } from './ui';
import { RadioConfirmedBadge } from './RadioConfirmedBadge';

const TRADE_COLOR: Record<string, string> = { plumber: colors.mint, electrician: '#ffd84a', carpenter: '#f2b8a2' };

/** Curved ribbon of people on the channel — distance band only, never an address. */
export function Ribbon({ people }: { people: ChannelPerson[] }) {
  const reduced = useReducedMotion();
  if (people.length === 0) {
    return (
      <View accessible accessibilityLabel="Nobody else is on your channel yet" style={{ borderRadius: radius.card, backgroundColor: '#dcdcd9', padding: 24 }}>
        <Text style={{ fontSize: 15, color: colors.muted }}>Static on the line. Nobody else is tuned in nearby yet.</Text>
      </View>
    );
  }
  const mid = (people.length - 1) / 2;
  return (
    <View style={{ gap: 8 }}>
      <Label>On the channel now</Label>
      <View style={{ position: 'relative' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 18, paddingHorizontal: 8, gap: 12 }} accessibilityLabel="People on the channel">
          {people.map((p, i) => {
            const bend = reduced ? 0 : (i - mid) * 3;
            const isWorker = p.role === 'worker' || p.role === 'both';
            return (
              <View key={p.handle} accessible
                accessibilityLabel={`${p.handle}, ${isWorker ? p.trade ?? 'worker' : 'resident'}, ${p.distanceBand} away${isWorker ? `. ${trustLabel(p.jobs, p.verifiedJobs, p.trustLevel)}` : ''}${p.radioConfirmed ? '. Radio-confirmed' : ''}`}
                style={[{ width: 150, minHeight: 170, borderRadius: radius.card, padding: 14, justifyContent: 'space-between',
                  backgroundColor: isWorker ? (TRADE_COLOR[p.trade ?? ''] ?? colors.mint) : colors.card,
                  boxShadow: '0 24px 40px -18px rgba(0,0,0,0.3)' } as ViewStyle,
                  reduced ? {} : { transform: [{ perspective: 1200 }, { rotateY: `${bend}deg` }, { translateY: Math.abs(i - mid) * 4 }] }]}>
                <Text style={{ fontSize: 34, fontWeight: '900', letterSpacing: -1.5 }}>{bandTile(p.distanceBand)}</Text>
                <View>
                  <Text style={{ fontWeight: '700', fontSize: 14 }} numberOfLines={1}>@{p.handle}</Text>
                  <Text style={{ fontSize: 12, color: colors.ink, opacity: 0.8 }}>{isWorker ? (p.trade ?? 'worker') : 'neighbour'}</Text>
                  {isWorker && <Text style={{ fontSize: 11, marginTop: 4, opacity: 0.85 }}>{trustLabel(p.jobs, p.verifiedJobs, p.trustLevel)}</Text>}
                  {p.radioConfirmed && <RadioConfirmedBadge level={p.radioLevel} />}
                </View>
              </View>
            );
          })}
        </ScrollView>
        {/* edge fades: content bleeds off gracefully */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 24, backgroundImage: 'linear-gradient(to right, #ebebe9, rgba(235,235,233,0))' } as unknown as ViewStyle} />
        <View pointerEvents="none" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 24, backgroundImage: 'linear-gradient(to left, #ebebe9, rgba(235,235,233,0))' } as unknown as ViewStyle} />
      </View>
      {people.length > 2 && <PagerDots count={Math.min(people.length, 6)} index={0} />}
    </View>
  );
}
