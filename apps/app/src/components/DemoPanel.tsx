import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { Body, Card, ErrorNote, GhostButton, Label } from './ui';
import { useSession } from '../state/session';

/** Demo neighbourhood affordance — lets one judge play both sides in two tabs. */
export function DemoPanel({ dark }: { dark?: boolean }) {
  const { session, resetDemo, role } = useSession();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!session?.demo) return null;
  const other = role === 'worker' ? 'resident' : 'worker';
  const openOther = () => {
    const g = globalThis as unknown as { open?: (u: string, t: string) => void; location?: { origin: string; pathname: string } };
    if (Platform.OS === 'web' && g.open && g.location) g.open(`${g.location.origin}${g.location.pathname}?as=${other}`, '_blank');
  };
  return (
    <Card dark={dark} tint={dark ? undefined : '#dcdcd9'} label="Demo neighbourhood controls">
      <Label color={dark ? '#8fe3c0' : undefined}>Demo neighbourhood</Label>
      <Body color={dark ? '#fff' : undefined} style={{ marginVertical: 6 }}>You are playing the demo {role} in your own private neighbourhood (nobody else sees it). Open the {other} side in a second tab, or use the role switch above.</Body>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {Platform.OS === 'web' && <GhostButton title={`Open ${other} tab`} tone={dark ? 'light' : 'blue'} onPress={openOther} />}
        <GhostButton title={busy ? 'Setting up…' : 'New demo neighbourhood'} tone={dark ? 'light' : 'ink'} disabled={busy}
          onPress={async () => { setBusy(true); setErr(null); try { await resetDemo(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }} />
      </View>
      <ErrorNote message={err} />
    </Card>
  );
}
