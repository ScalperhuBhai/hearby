import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { Big, Label, Screen } from '../src/components/ui';
import { ChatView } from '../src/components/Chat';
import { useSession } from '../src/state/session';
import { channelLabel } from '../src/lib/format';

export default function ChannelChat() {
  const { session, channel } = useSession();
  const router = useRouter();
  useEffect(() => { if (!session) router.replace('/onboarding' as never); }, [session, router]);
  const l = channel ? channelLabel(channel.geohash7) : null;
  return (
    <Screen>
      <Label>Channel chat</Label>
      <Big size={44}>{l ? `${l.ch} · ${l.sector}` : 'Channel'}</Big>
      <ChatView />
    </Screen>
  );
}
