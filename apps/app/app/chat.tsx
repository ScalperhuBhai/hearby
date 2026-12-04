import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { Grid, Page, Panel } from '../src/components/ui';
import { ChatView } from '../src/components/Chat';
import { PeopleTable } from '../src/components/PeopleTable';
import { useSession } from '../src/state/session';
import { channelLabel } from '../src/lib/format';

export default function ChannelChat() {
  const { session, channel } = useSession();
  const router = useRouter();
  useEffect(() => { if (!session) router.replace('/onboarding' as never); }, [session, router]);
  const l = channel ? channelLabel(channel.geohash7) : null;
  const people = channel?.people ?? [];
  return (
    <Page title="Channel chat" context={l ? `${l.ch} · ${l.sector}. Everyone within about 50 m reads this, so keep numbers and addresses out of it` : 'Finding your channel…'}>
      <Grid cols={[3, 2]}>
        <Panel title="Messages" meta="everyone nearby"><ChatView height={440} /></Panel>
        <Panel title="On the channel" meta={`${people.length}`}><PeopleTable people={people} limit={8} /></Panel>
      </Grid>
    </Page>
  );
}
