import React from 'react';
import { View } from 'react-native';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider } from '../src/state/session';
import { Header } from '../src/components/Header';
import { colors } from '../src/theme';

export default function RootLayout() {
  return (
    <SessionProvider>
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <StatusBar style="dark" />
        <Header />
        <Slot />
      </View>
    </SessionProvider>
  );
}
