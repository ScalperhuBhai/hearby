import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { api } from '../lib/api';
import type { ChatMsg } from '../lib/types';
import { colors, font, radius } from '../theme';
import { useSession } from '../state/session';
import { Avatar, Button, ErrorNote, T } from './ui';

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Plain, quiet chat. scope = the channel or one booking. */
export function ChatView({ bookingId, height = 320 }: { bookingId?: string; height?: number }) {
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
    if (!ok) { setErr('Reconnecting to the channel. Try again in a moment'); return; }
    setErr(null);
    setText('');
  };

  return (
    <View style={{ gap: 12 }}>
      <ScrollView ref={(r) => { scroller.current = r as never; }} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        style={{ height, backgroundColor: colors.page, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline }} contentContainerStyle={{ padding: 12, gap: 12 }}
        accessibilityLabel={bookingId ? 'Booking messages' : 'Channel messages'}>
        {msgs.length === 0 && <T size={13} tone="muted">{bookingId ? 'No messages yet. Say when you will be there, or which gate to use' : 'No messages yet. Say hello to your neighbours'}</T>}
        {msgs.map((m) => {
          const mine = m.senderHandle === session?.user.handle;
          return (
            <View key={m.id} style={{ flexDirection: mine ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-end' }}>
              {!mine && <Avatar handle={m.senderHandle} size={28} />}
              <View style={{ maxWidth: '78%', gap: 2, alignItems: mine ? 'flex-end' : 'flex-start' }}>
                {!mine && <T size={12} tone="muted">@{m.senderHandle}</T>}
                <View style={{ backgroundColor: mine ? colors.text : colors.card, borderRadius: radius.card, borderWidth: mine ? 0 : 1, borderColor: colors.hairline, paddingVertical: 8, paddingHorizontal: 12 }}>
                  <T tone={mine ? 'white' : 'primary'}>{m.body}</T>
                </View>
                <T mono size={11} tone="muted">{time(m.sentAt)}</T>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <ErrorNote message={err} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={send} maxLength={500} placeholder="Message" placeholderTextColor={colors.muted}
          accessibilityLabel="Message" style={{ flex: 1, fontFamily: font.sans, fontSize: 14, color: colors.text, backgroundColor: colors.card, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairlineStrong, paddingHorizontal: 12, height: 40 }} />
        <Button title="Send" icon="send" onPress={send} label="Send message" />
      </View>
    </View>
  );
}
