import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Card, GhostButton, Label } from './ui';
import { PERMISSION_EXPLAINERS, radioConsent, radioPrintSupported, requestRadioPermissions, setRadioConsent } from '../lib/radioprint';
import { colors } from '../theme';
export { RadioConfirmedBadge } from './RadioConfirmedBadge';

/** Explainer for RadioPrint, in plain words. On Android it also offers the opt-in with a reason per permission. */
export function RadioPrintCard() {
  const supported = radioPrintSupported();
  const [on, setOn] = useState(radioConsent());
  const [step, setStep] = useState<'idle' | 'explain'>('idle');
  const [note, setNote] = useState<string | null>(null);

  const enable = async () => {
    const ok = await requestRadioPermissions();
    setRadioConsent(ok); setOn(ok); setStep('idle');
    setNote(ok ? 'RadioPrint is on while the app is open.' : 'Permission was not granted, so Hearby keeps using your GPS.');
  };

  return (
    <Card label="About RadioPrint">
      <Label>RadioPrint</Label>
      <Text style={{ fontSize: 20, fontWeight: '800', marginVertical: 6 }}>Phones that hear the same radio sky are neighbours.</Text>
      <Body color={colors.muted}>
        Your phone already hears Wi-Fi routers, cell towers and Bluetooth devices. Hearby scrambles what it hears on your phone, so no router name or tower number is ever sent, and
        compares it with the phones around you. It helps inside buildings where GPS is weak. It tells us "same building" or "same street", never exact metres, and the scrambled data is thrown away after 15 minutes.
      </Body>
      {!supported && (
        <Body color={colors.muted} style={{ marginTop: 8, fontSize: 12 }}>
          RadioPrint runs on Android phones. On the web and on iPhone, Hearby uses your location instead.
        </Body>
      )}
      {supported && !on && step === 'idle' && <View style={{ marginTop: 10 }}><GhostButton title="Turn on RadioPrint" tone="blue" onPress={() => setStep('explain')} /></View>}
      {supported && step === 'explain' && (
        <View style={{ marginTop: 10, gap: 8 }}>
          {PERMISSION_EXPLAINERS.map((p) => (
            <View key={p.permission} accessible accessibilityLabel={`${p.title}: ${p.why}`}>
              <Text style={{ fontWeight: '800', fontSize: 13 }}>{p.title}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{p.why}</Text>
            </View>
          ))}
          <GhostButton title="Continue to Android permissions" tone="blue" onPress={() => { void enable(); }} />
        </View>
      )}
      {supported && on && <Body style={{ marginTop: 8, fontWeight: '700' }}>RadioPrint is on.</Body>}
      {note && <Body color={colors.muted} style={{ marginTop: 6, fontSize: 12 }}>{note}</Body>}
    </Card>
  );
}
