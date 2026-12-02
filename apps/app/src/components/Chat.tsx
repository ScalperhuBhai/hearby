import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { api } from '../lib/api';
import type { ChatMsg } from '../lib/types';
import { colors, radius } from '../theme';
import { useSession } from '../state/session';
import { ErrorNote, GhostButton, Label } from './ui';

/** Plain, quiet chat. No 3D. scope = channel or a booking. */
export function ChatView({ bookingId }: { bookingId?: string }) {
  const { session, rt } = useSession();
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const scroller = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);

  useEffect(() => {
    if (!session) return;
    const path = bookingId ? `/v1/bookings/${bookingId}/messages` : '/v1/channel/messages';
    api<ChatMsg[]>(path, { token: session.token })
      .then((d) => setMsgs([...d].sort((a, b) => a.sentAt.localeCompare(b.sentAt))))
      .catch((e: Error) => setErr(e.message));
  }, [session, bookingId]);

  useEffect(() => {
    if (!rt) return;
    return rt.on((m) => {
      const isBooking = m.type === 'BOOKING_MSG' && bookingId && m['bookingId'] === bookingId;
      const isChannel = m.type === 'CHANNEL_MSG' && !bookingId;
      if (isBooking || isChannel) {
        const msg: ChatMsg = { id: String(m['id']), senderHandle: String(m['senderHandle']), body: String(m['body']), sentAt: String(m['sentAt']) };
        setMsgs((cur) => (cur.some((c) => c.id === msg.id) ? cur : [...cur, msg]));
      }
      if (m.type === 'MSG_REJECTED') setErr(String(m['message']));
    });
  }, [rt, bookingId]);

  const send = () => {
    const body = text.trim();
    if (!body) return;
    const ok = rt?.send(bookingId ? { type: 'BOOKING_MSG', bookingId, body } : { type: 'CHANNEL_MSG', body });
    if (!ok) { setErr('Radio is reconnecting — try again in a moment.'); return; }
    setErr(null);
    setText('');
  };

  return (
    <View style={{ gap: 10 }}>
      <Label>{bookingId ? 'Booking chat — just you two' : 'Channel chat — everyone nearby'}</Label>
      <ScrollView ref={(r) => { scroller.current = r as never; }} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        style={{ maxHeight: 340, backgroundColor: colors.card, borderRadius: radius.card }} contentContainerStyle={{ padding: 14, gap: 8 }}
        accessibilityLabel={bookingId ? 'Booking messages' : 'Channel messages'}>
        {msgs.length === 0 && <Text style={{ color: colors.muted }}>No messages yet. Say something to your neighbours.</Text>}
        {msgs.map((m) => {
          const mine = m.senderHandle === session?.user.handle;
          return (
            <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', backgroundColor: mine ? colors.ink : '#e4e4e1', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 12 }}>
              {!mine && <Text style={{ fontSize: 11, fontWeight: '700', color: colors.blue }}>@{m.senderHandle}</Text>}
              <Text style={{ color: mine ? colors.white : colors.ink, fontSize: 15 }}>{m.body}</Text>
            </View>
          );
        })}
      </ScrollView>
      <ErrorNote message={err} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={send} maxLength={500} placeholder="Type a message"
          accessibilityLabel="Message" style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 12, fontSize: 15, minHeight: 46 }} />
        <GhostButton title="Send" onPress={send} label="Send message" tone="blue" />
      </View>
    </View>
  );
}
