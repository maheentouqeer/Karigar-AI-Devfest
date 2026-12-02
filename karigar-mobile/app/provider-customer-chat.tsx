import React from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { useStore } from '../store';
import { platformFeePkr, PricingModel } from '../services/pricing';
import { transcribeVoice } from '../services/api';
import { showAlert } from '../services/alert';

function isoNow() {
  return new Date().toISOString();
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function ProviderCustomerChatScreen() {
  const router = useRouter();
  const {
    theme,
    role,
    currentBooking,
    selectedProvider,
    providerActiveJob,
    inAppChatMessages,
    addInAppChatMessage,
    userName,
    submitProviderQuote,
    requestAdditionalWork,
    proposeMilestones,
  } = useStore();

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
  const cardBg = isDark ? '#12121A' : '#fff';

  const bookingId = currentBooking?.id || providerActiveJob?.id;
  const threadId = bookingId ? `booking:${bookingId}` : 'provider-chat';
  const messages = inAppChatMessages[threadId] || [];
  const [text, setText] = React.useState('');
  const [typing, setTyping] = React.useState(false);
  const scrollRef = React.useRef<ScrollView>(null);
  const [quoteAmount, setQuoteAmount] = React.useState('');
  const [quoteDetails, setQuoteDetails] = React.useState('');
  const [extraAmount, setExtraAmount] = React.useState('');
  const [extraDetails, setExtraDetails] = React.useState('');
  const [milestonesDraft, setMilestonesDraft] = React.useState('Milestone 1: 5000\nMilestone 2: 5000');

  // Voice State
  const [isRecording, setIsRecording] = React.useState(false);
  const [voiceProcessing, setVoiceProcessing] = React.useState(false);
  const recordingRef = React.useRef<Audio.Recording | null>(null);

  const me: 'customer' | 'provider' = role === 'provider' ? 'provider' : 'customer';
  const other: 'customer' | 'provider' = me === 'customer' ? 'provider' : 'customer';

  const providerName = selectedProvider?.name || currentBooking?.provider_name || 'Provider';
  const title = me === 'customer'
    ? providerName
    : (providerActiveJob?.customerName || userName || 'Customer');

  const booking = currentBooking;
  const isQuoteFlow = booking?.pricingModel === PricingModel.VisitQuote;
  const isMilestoneFlow = booking?.pricingModel === PricingModel.Milestone;

  React.useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length, typing]);

  const send = (msg: string) => {
    const trimmed = msg.trim();
    if (!trimmed) return;
    setText('');
    addInAppChatMessage(threadId, { from: me, text: trimmed, id: makeId('chat'), createdAt: isoNow() });

    // Simulated typing from the other side for demo UX
    setTyping(true);
    setTimeout(() => {
      const auto =
        trimmed.toLowerCase().includes('location')
          ? 'Share your exact street / house number please.'
          : trimmed.toLowerCase().includes('time')
            ? 'I will be there in 25–30 minutes. On my way.'
            : trimmed.toLowerCase().includes('price') || trimmed.toLowerCase().includes('budget')
              ? 'Understood. I can do it in the agreed price. I will confirm once I arrive.'
              : 'Got it. I’m on it.';
      addInAppChatMessage(threadId, { from: other, text: auto, id: makeId('chat'), createdAt: isoNow() });
      setTyping(false);
    }, 650);
  };

  async function startRecording() {
    if (Platform.OS === 'web' && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)) {
      showAlert('Voice Input Unavailable', 'Browser microphone access requires HTTPS (or localhost) and a supported browser. Please type your message.');
      return;
    }
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        showAlert('Microphone', 'Allow microphone access to use voice input.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      recordingRef.current = rec;
      setIsRecording(true);
    } catch (e) {
      console.error('Failed to start recording', e);
      showAlert('Voice', 'Could not start recording on this device. Please type your message.');
    }
  }

  async function stopRecording() {
    const rec = recordingRef.current;
    if (!rec) return;
    setIsRecording(false);
    setVoiceProcessing(true);
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI() || '';
      recordingRef.current = null;
      if (!uri) throw new Error('No audio URI');
      const transcript = await transcribeVoice(uri);
      if (transcript && transcript.trim().length > 0) {
        setText(transcript);
      } else {
        showAlert('Voice', 'Transcription unavailable. Try again or type your message.');
      }
    } catch (err) {
      console.warn('stopRecording error:', err);
      showAlert('Voice', 'Could not process voice input.');
    } finally {
      setVoiceProcessing(false);
    }
  }

  const onMicPress = () => {
    if (isRecording) stopRecording();
    else startRecording();
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: textMain, fontWeight: '800', fontSize: 16 }}>{title}</Text>
          <Text style={{ color: textSub, fontSize: 11 }}>
            {currentBooking?.service_type ? currentBooking.service_type.replace('_', ' ') : 'In-app chat'}
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(tabs)/track')} style={styles.iconBtn}>
          <Ionicons name="location" size={20} color="#0D7377" />
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {me === 'provider' && booking?.id && (isQuoteFlow || isMilestoneFlow) && (
          <View style={[styles.infoCard, { backgroundColor: 'rgba(13,115,119,0.12)' }]}>
            <Ionicons name="cash-outline" size={18} color="#0D7377" />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={{ color: textMain, fontWeight: '900' }}>Provider actions</Text>
              <Text style={{ color: textSub, fontSize: 12, marginTop: 2 }}>
                Quotes/additional work must be approved by customer in-app.
              </Text>

              {isQuoteFlow && (
                <View style={{ marginTop: 10 }}>
                  <Text style={{ color: textSub, fontSize: 12, fontWeight: '800' }}>Submit inspection quote</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TextInput
                      value={quoteAmount}
                      onChangeText={setQuoteAmount}
                      placeholder="Amount (Rs)"
                      placeholderTextColor={textSub}
                      keyboardType="numeric"
                      style={[styles.actionInput, { color: textMain }]}
                    />
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => {
                        const amt = Math.round(Number(quoteAmount));
                        if (!Number.isFinite(amt) || amt <= 0) {
                          showAlert('Quote', 'Enter a valid amount.');
                          return;
                        }
                        if (!booking?.id) return;
                        submitProviderQuote(booking.id, {
                          amountPkr: amt,
                          details: quoteDetails.trim() || 'Inspection completed. Quote submitted.',
                          waiveVisitCharge: booking.visitChargePkr ? amt >= (booking.visitChargePkr * 10) : false,
                        });
                        addInAppChatMessage(threadId, {
                          from: 'provider',
                          text: `Quote submitted: Rs ${amt}. Platform fee (customer): Rs ${platformFeePkr(amt)}. Details: ${quoteDetails.trim() || '—'}`,
                        });
                        setQuoteAmount('');
                        setQuoteDetails('');
                      }}
                    >
                      <Text style={{ color: '#fff', fontWeight: '900' }}>Send</Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    value={quoteDetails}
                    onChangeText={setQuoteDetails}
                    placeholder="Quote details (parts, labor, warranty...)"
                    placeholderTextColor={textSub}
                    style={[styles.actionInput, { color: textMain, marginTop: 8, height: 70 }]}
                    multiline
                  />
                </View>
              )}

              <View style={{ marginTop: 12 }}>
                <Text style={{ color: textSub, fontSize: 12, fontWeight: '800' }}>Request additional work</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput
                    value={extraAmount}
                    onChangeText={setExtraAmount}
                    placeholder="Amount (Rs)"
                    placeholderTextColor={textSub}
                    keyboardType="numeric"
                    style={[styles.actionInput, { color: textMain }]}
                  />
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => {
                      const amt = Math.round(Number(extraAmount));
                      if (!Number.isFinite(amt) || amt <= 0) {
                        showAlert('Additional work', 'Enter a valid amount.');
                        return;
                      }
                      if (!booking?.id) return;
                      requestAdditionalWork(booking.id, { amountPkr: amt, details: extraDetails.trim() || 'Additional work requested.' });
                      addInAppChatMessage(threadId, { from: 'provider', text: `Additional work requested: Rs ${amt}. Details: ${extraDetails.trim() || '—'}` });
                      setExtraAmount('');
                      setExtraDetails('');
                    }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '900' }}>Request</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  value={extraDetails}
                  onChangeText={setExtraDetails}
                  placeholder="What changed? (scope/parts/tasks)"
                  placeholderTextColor={textSub}
                  style={[styles.actionInput, { color: textMain, marginTop: 8, height: 60 }]}
                  multiline
                />
              </View>

              {isMilestoneFlow && (
                <View style={{ marginTop: 12 }}>
                  <Text style={{ color: textSub, fontSize: 12, fontWeight: '800' }}>Propose milestones</Text>
                  <TextInput
                    value={milestonesDraft}
                    onChangeText={setMilestonesDraft}
                    placeholder="Milestone title: amount"
                    placeholderTextColor={textSub}
                    style={[styles.actionInput, { color: textMain, marginTop: 8, height: 90 }]}
                    multiline
                  />
                  <TouchableOpacity
                    style={[styles.actionBtn, { alignSelf: 'flex-start', marginTop: 8 }]}
                    onPress={() => {
                      if (!booking?.id) return;
                      const items = milestonesDraft
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line) => {
                          const [titleRaw, amountRaw] = line.split(':');
                          const title = (titleRaw || '').trim() || 'Milestone';
                          const amountPkr = Math.round(Number((amountRaw || '').trim()));
                          return { title, amountPkr };
                        })
                        .filter((x) => x.title && Number.isFinite(x.amountPkr) && x.amountPkr > 0);
                      if (!items.length) {
                        showAlert('Milestones', 'Add at least one milestone in "Title: amount" format.');
                        return;
                      }
                      proposeMilestones(booking.id, items);
                      addInAppChatMessage(threadId, { from: 'provider', text: `Milestones proposed:\n${items.map((i) => `- ${i.title}: Rs ${i.amountPkr}`).join('\n')}` });
                    }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '900' }}>Propose</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}
        <View style={[styles.infoCard, { backgroundColor: 'rgba(243,156,18,0.12)' }]}>
          <Ionicons name="person-circle-outline" size={18} color="#F39C12" />
          <Text style={{ color: textMain, marginLeft: 10, flex: 1, lineHeight: 20 }}>
            Direct customer-provider chat. This thread is not the Karigar AI assistant.
          </Text>
        </View>
        {messages.length === 0 && (
          <View style={[styles.infoCard, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#fff' }]}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#0D7377" />
            <Text style={{ color: textMain, marginLeft: 10, flex: 1, lineHeight: 20 }}>
              This is a two-way in-app chat for your booking. Messages are stored locally for the demo.
            </Text>
          </View>
        )}

        {messages.map((m) => {
          const mine = m.from === me;
          return (
            <View
              key={m.id}
              style={[
                styles.bubble,
                mine ? styles.bubbleMine : styles.bubbleOther,
                !mine && { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#E8ECEF' },
              ]}
            >
              <Text style={{ color: mine ? '#111' : textMain, fontSize: 15, lineHeight: 22 }}>{m.text}</Text>
              <Text style={{ color: mine ? 'rgba(0,0,0,0.45)' : textSub, fontSize: 10, marginTop: 6 }}>
                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          );
        })}

        {typing && (
          <View style={[styles.typing, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#E8ECEF' }]}>
            <Ionicons name="ellipsis-horizontal" size={18} color={textSub} />
            <Text style={{ color: textSub, marginLeft: 6, fontStyle: 'italic' }}>
              {other === 'provider' ? 'Provider is typing…' : 'Customer is typing…'}
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.inputRow, { backgroundColor: cardBg, borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}>
        <TouchableOpacity
          style={[styles.micBtn, isRecording && { backgroundColor: '#E74C3C' }]}
          onPress={onMicPress}
          disabled={voiceProcessing}
        >
          <Ionicons name={isRecording ? 'stop' : 'mic'} size={18} color="#fff" />
        </TouchableOpacity>
        <TextInput
          style={[styles.input, { color: textMain, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}
          placeholder={voiceProcessing ? 'Processing voice…' : 'Message…'}
          placeholderTextColor={textSub}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => send(text)}
          editable={!voiceProcessing}
        />
        <TouchableOpacity style={[styles.sendBtn, voiceProcessing && { opacity: 0.5 }]} onPress={() => send(text)} disabled={voiceProcessing}>
          <Ionicons name="send" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 50, paddingBottom: 12, paddingHorizontal: 14, borderBottomWidth: 1 },
  iconBtn: { padding: 6, width: 36, alignItems: 'center' },
  bubble: { maxWidth: '82%', padding: 14, borderRadius: 18, marginBottom: 12 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: '#F39C12', borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  typing: { alignSelf: 'flex-start', padding: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center' },
  infoCard: { padding: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  inputRow: { flexDirection: 'row', padding: 12, paddingBottom: 30, alignItems: 'center', borderTopWidth: 1 },
  input: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, marginRight: 10 },
  micBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0D7377',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0D7377', justifyContent: 'center', alignItems: 'center' },
  actionInput: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(150,150,150,0.12)',
  },
  actionBtn: {
    backgroundColor: '#0D7377',
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

