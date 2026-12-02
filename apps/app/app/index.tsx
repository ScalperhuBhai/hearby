import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSession } from '../src/state/session';

export default function Index() {
  const { session, role } = useSession();
  const router = useRouter();
  useEffect(() => {
    // wait one tick for the stored session to be restored
    const t = setTimeout(() => {
      router.replace((session ? (role === 'worker' ? '/offers' : '/tune') : '/onboarding') as never);
    }, 60);
    return () => clearTimeout(t);
  }, [session, role, router]);
  return <View accessibilityLabel="Loading Hearby" style={{ flex: 1 }} />;
}
