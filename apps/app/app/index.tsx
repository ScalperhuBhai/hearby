import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSession } from '../src/state/session';
import { Icon } from '../src/components/Icon';
import { Intro } from '../src/components/Intro';
import { T } from '../src/components/ui';
import { getItem, setItem } from '../src/lib/storage';
import { colors } from '../src/theme';

/**
 * /app/ opens straight into the product (spec UI-23, UI-24). A returning visitor goes to their home page.
 * A first-time visitor sees the three-screen intro once; "Get me in" (or Skip) creates a private demo neighbourhood
 * and lands on the overview. ?as=worker (the judge's second tab) skips the intro and opens the worker's offers.
 * Joining with your own handle stays at /app/onboarding, which is also where Sign out leads.
 */
const K_INTRO = 'hearby.introSeen';

export default function Index() {
  const { session, role, booted, signInDemo } = useSession();
  const router = useRouter();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const search = (globalThis as unknown as { location?: { search?: string } }).location?.search ?? '';
  const asWorker = /[?&]as=worker/.test(search);
  const [intro, setIntro] = useState(() => !asWorker && getItem('local', K_INTRO) !== '1');

  const enter = (as: 'resident' | 'worker') => {
    if (started.current) return;
    started.current = true; setBusy(true);
    signInDemo(as).catch((e: Error) => {
      setFailed(true);
      router.replace({ pathname: '/onboarding', params: { note: e.message } } as never);
    });
  };

  useEffect(() => {
    if (!booted) return;
    if (session) { router.replace((role === 'worker' ? '/offers' : '/tune') as never); return; }
    if (!intro) enter(asWorker ? 'worker' : 'resident');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booted, session, role, router, intro]);

  if (intro && !session) {
    return <Intro busy={busy} onDone={() => { setItem('local', K_INTRO, '1'); setIntro(false); }} />;
  }
  return (
    <View accessibilityLabel="Setting up your private demo neighbourhood" accessibilityLiveRegion="polite"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.page, padding: 24 }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="radio" size={22} color={colors.onAccent} />
      </View>
      <T size={16} weight={500}>{failed ? 'Opening sign in…' : 'Tuning in to your channel…'}</T>
      <T size={13} tone="muted" style={{ textAlign: 'center', maxWidth: 360 }}>Setting up a private demo street just for you: 12 neighbours, 6 workers and their job history</T>
    </View>
  );
}
