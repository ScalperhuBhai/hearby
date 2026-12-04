import React from 'react';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider } from '../src/state/session';
import { Shell } from '../src/components/Shell';
import { LocationGate } from '../src/components/LocationGate';
import { installWebStyles } from '../src/lib/webStyles';

installWebStyles();

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <Shell>
        <Slot />
      </Shell>
      <LocationGate />
    </SessionProvider>
  );
}
