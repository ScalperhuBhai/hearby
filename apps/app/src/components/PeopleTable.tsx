import React from 'react';
import { View } from 'react-native';
import type { ChannelPerson } from '../lib/types';
import { bandTile, trustLabel } from '../lib/format';
import { colors } from '../theme';
import { Avatar, Badge, Empty, T, TradeDot, useWide } from './ui';
import { RadioConfirmedBadge } from './RadioConfirmedBadge';

/** Everyone on the channel: handle, trade, distance band and trust line. Never a number or a location. */
export function PeopleTable({ people, limit }: { people: ChannelPerson[]; limit?: number }) {
  const wide = useWide();
  if (people.length === 0) {
    return <Empty title="Quiet channel">Nobody else is tuned in nearby yet. You can still call the channel, or see jobs done nearby.</Empty>;
  }
  const isWorker = (p: ChannelPerson) => p.role === 'worker' || p.role === 'both';
  const sorted = [...people].sort((a, b) => Number(isWorker(b)) - Number(isWorker(a)));
  const rows = limit ? sorted.slice(0, limit) : sorted;
  return (
    <View accessibilityLabel="People on the channel">
      {wide && (
        <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
          <T size={12} tone="muted" style={{ flex: 3 }}>Person</T>
          <T size={12} tone="muted" style={{ flex: 1.2 }}>Distance</T>
          <T size={12} tone="muted" style={{ flex: 3 }}>Trust</T>
          <T size={12} tone="muted" style={{ flex: 1.6 }}>Status</T>
        </View>
      )}
      {rows.map((p, i) => {
        const w = isWorker(p);
        const trust = w ? trustLabel(p.jobs, p.verifiedJobs, p.trustLevel) : '';
        const a11y = `${p.handle}, ${w ? p.trade ?? 'worker' : 'neighbour'}, ${p.distanceBand} away${w ? `. ${trust}` : ''}${p.radioConfirmed ? '. Radio-confirmed' : ''}`;
        const status = p.radioConfirmed ? <RadioConfirmedBadge level={p.radioLevel} />
          : w ? (p.trustLevel === 'trusted' ? <Badge tone="positive">Trusted</Badge> : <Badge>{p.trustLevel === 'building' ? 'Building trust' : 'New'}</Badge>)
          : null;
        const who = (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Avatar handle={p.handle} />
            <View style={{ minWidth: 0, flexShrink: 1 }}>
              <T weight={500} numberOfLines={1}>@{p.handle}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TradeDot trade={w ? p.trade : null} size={6} />
                <T size={12} tone="muted">{w ? (p.trade ?? 'worker') : 'neighbour'}</T>
              </View>
            </View>
          </View>
        );
        return wide ? (
          <View key={p.handle} accessible accessibilityLabel={a11y}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 12, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
            <View style={{ flex: 3, minWidth: 0 }}>{who}</View>
            <T mono size={13} style={{ flex: 1.2 }}>{bandTile(p.distanceBand)}</T>
            <T size={13} tone="secondary" style={{ flex: 3 }}>{w ? trust : '—'}</T>
            <View style={{ flex: 1.6 }}>{status}</View>
          </View>
        ) : (
          <View key={p.handle} accessible accessibilityLabel={a11y}
            style={{ paddingVertical: 12, gap: 6, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: colors.hairline }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <View style={{ flexShrink: 1 }}>{who}</View>
              <T mono size={13}>{bandTile(p.distanceBand)}</T>
            </View>
            {w && <T size={12} tone="secondary">{trust}</T>}
            {status}
          </View>
        );
      })}
    </View>
  );
}
