import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Animated } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { detectLanguage, sendRequest } from '../services/api';
import { sanitizeForLLM } from '../services/privacy';
import * as Location from 'expo-location';
import AgentThinkingCard from '../components/AgentThinkingCard';
import CompactVoiceButton from '../components/CompactVoiceButton';

export default function ChatScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; prefill?: string; serviceType?: string }>();
  const scrollRef = useRef<ScrollView>(null);
  const {
    messages, isLoading, addMessage, setResponse, setLoading,
    currentResponse, sessionId, userId, setProviders, theme, saveCurrentSession,
    role, pendingServiceType, serviceHistory, bookingHistory, getUserContext,
  } = useStore();
  const [inputText, setInputText] = useState('');
  const prefillApplied = useRef(false);

  // Animations
  const cursorOpacity = useRef(new Animated.Value(0)).current;
  const scanAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isLoading) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(cursorOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(cursorOpacity, { toValue: 0, duration: 500, useNativeDriver: true }),
        ])
      ).start();
    } else {
      cursorOpacity.setValue(0);
    }
  }, [isLoading]);

  useEffect(() => {
    Animated.loop(
      Animated.timing(scanAnim, { toValue: 1, duration: 2000, useNativeDriver: false })
    ).start();
  }, []);

  const isDark = theme === 'dark';
  const bg = '#060912'; // True midnight
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.6)';

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages, isLoading]);

  // Prefill input from Home category tap (no auto-send)
  useEffect(() => {
    if (prefillApplied.current) return;
    const p = typeof params.prefill === 'string' ? params.prefill : '';
    if (p.trim()) {
      prefillApplied.current = true;
      setInputText(p);
    }
  }, [params.prefill]);

  // Auto-start voice removed

  // Auto-greet removed — caused duplicate messages when navigating back/forward
  // and fired an unnecessary API call on every chat open.

  const isProvider = role === 'provider';

  function buildAppendContext(): string {
    const recentServices = (serviceHistory || []).slice(0, 3).join(', ');
    const lastBooking = (bookingHistory || [])[0];
    const lastBookingCtx = lastBooking
      ? `Last booking: ${lastBooking.service_type || 'service'} at ${lastBooking.slot_time || 'ASAP'} (status: ${lastBooking.status || 'n/a'}).`
      : '';
    const serviceCtx = recentServices ? `Recent services: ${recentServices}.` : '';
    const langCtx = "IMPORTANT: If user speaks Roman Urdu (English letters but Urdu language), ALWAYS reply in Roman Urdu. NEVER use Urdu script unless requested.";
    return [serviceCtx, lastBookingCtx, langCtx].filter(Boolean).join('\n');
  }

  async function handleSendText(text: string) {
    const msg = text.trim();
    if (!msg) return;

    setInputText('');
    addMessage('user', msg);
    setLoading(true);
    let locationData: { latitude: number; longitude: number } | undefined;
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        locationData = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
      }
    } catch { /* location optional */ }

    try {
      // ─── Privacy Guardrail Layer ──────────────────────────────────────────
      const privacy = sanitizeForLLM(msg);
      if (privacy.blocked) {
        setLoading(false);
        addMessage('ai', `⚠️ ${privacy.blockReason || 'Inappropriate content detected.'}`);
        return;
      }
      if (privacy.piiFound) {
        addMessage('ai', `🔒 Safety Note: ${privacy.piiTypes.join(', ')} hidden for privacy.`);
      }
      // Send the "clean" (redacted) message to the AI, but show 'msg' to user
      const messageToLLM = privacy.clean;

      const lang = detectLanguage(messageToLLM);
      const hinted =
        (typeof params.serviceType === 'string' && params.serviceType.trim())
          ? params.serviceType.trim()
          : pendingServiceType || undefined;
      const appendContext = buildAppendContext();
      const userContext = getUserContext();

      const result = await sendRequest(messageToLLM, sessionId, userId, locationData, {
        serviceTypeHint: hinted,
        appendContext,
        userContext,
        role: role as 'customer' | 'provider'
      });
      setResponse(result);
      if (result.providers?.length) setProviders(result.providers);

      const replyBody = lang === 'urdu'
        ? (result.response_urdu || result.response_en)
        : (result.response_en || result.response_urdu);

      if (result.needs_clarification) {
        const clarify =
          lang === 'urdu'
            ? (result.clarification_question_urdu || result.clarification_question_en)
            : (result.clarification_question_en || result.clarification_question_urdu);
        addMessage('ai', clarify || replyBody || 'Please provide more details.');
      } else {
        addMessage('ai', replyBody || 'Request processed!');
      }
      saveCurrentSession();
    } catch (e: any) {
      addMessage('ai', `⚠️ Backend unreachable (${e?.message || 'network error'}). Make sure your phone and laptop are on the same WiFi and the backend is running.`);
      saveCurrentSession();
    } finally {
      setLoading(false);
    }
  }

  async function handleSend() {
    await handleSendText(inputText);
  }



  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {/* Header */}
      <View style={styles.v3Header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={24} color="#14FFEC" />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.v3HeaderTitle}>KARIGAR <Text style={{ color: '#14FFEC' }}>AI</Text></Text>
          <View style={[styles.v3SafetyBadge, { overflow: 'hidden' }]}>
            <Ionicons name="shield-checkmark" size={10} color="#14FFEC" />
            <Text style={styles.v3SafetyText}>PRIVACY ACTIVE</Text>
            <Animated.View style={{
              position: 'absolute', width: '100%', height: 2, backgroundColor: '#14FFEC', opacity: 0.6,
              top: scanAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] })
            }} />
          </View>
        </View>
        <TouchableOpacity onPress={() => router.push('/trace')} style={styles.v3TraceBtn}>
          <Ionicons name="pulse" size={20} color="#14FFEC" />
        </TouchableOpacity>
      </View>

      {/* Live Agent Console (V3 Trace Widget) */}
      <View style={styles.v3Console}>
        <View style={styles.v3ConsoleHeader}>
          <View style={styles.v3PulseDot} />
          <Text style={styles.v3ConsoleText}>LIVE AGENT CONSOLE</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.v3ConsoleStatus}>
            {isLoading ? "🔍 Scanning Islamabad radius..." : 
             currentResponse?.providers?.length ? `✓ Matches found. Negotiating with ${currentResponse.providers.length} Karigars.` :
             "Ready for your service request."}
          </Text>
          {isLoading && (
            <Animated.View style={{ width: 6, height: 14, backgroundColor: '#fff', marginLeft: 4, opacity: cursorOpacity }} />
          )}
        </View>
      </View>

      {/* Chat Area */}
      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {messages.length === 0 && !isLoading && (
          <View style={{ alignItems: 'center', marginTop: 40 }}>
            <Ionicons name="chatbubbles-outline" size={48} color={textSub} />
            <Text style={{ color: textSub, marginTop: 12, fontSize: 14, textAlign: 'center' }}>
              Describe your service need in Urdu, Roman Urdu, or English.{'\n'}e.g. "AC thand nahi, G-13, budget 500"
            </Text>
          </View>
        )}

        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          return (
            <View key={idx} style={[styles.bubble, isUser ? styles.userBubble : [styles.aiBubble, { backgroundColor: isDark ? '#1A1A24' : '#E8ECEF' }]]}>
              <Text style={[styles.msgText, { color: isUser ? '#111' : textMain }]}>{msg.content}</Text>
            </View>
          );
        })}

        {isLoading && <AgentThinkingCard />}



        {/* Clarification banner removed (redundant with AI message) */}

        {/* Action card after AI responds */}
        {!isLoading && messages.length > 0 && messages[messages.length - 1].role === 'ai' && currentResponse && !currentResponse.needs_clarification && currentResponse.service_type && (
          <View style={styles.v3GlassCard}>
            <View style={styles.chipRow}>
              {currentResponse.service_type && (
                <View style={[styles.v3Chip, { backgroundColor: '#3498DB22', borderColor: '#3498DB' }]}>
                  <Text style={{ color: '#3498DB', fontSize: 11, fontWeight: '800' }}>{currentResponse.service_type.toUpperCase()}</Text>
                </View>
              )}
              {currentResponse.location && (
                <View style={[styles.v3Chip, { backgroundColor: '#14FFEC22', borderColor: '#14FFEC' }]}>
                  <Text style={{ color: '#14FFEC', fontSize: 11, fontWeight: '800' }}>📍 {currentResponse.location.split(',')[0].toUpperCase()}</Text>
                </View>
              )}
            </View>

            <View style={styles.v3ActionGrid}>
              {currentResponse?.providers?.length > 0 && (
                <TouchableOpacity
                  style={[styles.v3SpecialBtn, { flex: 1.1 }]}
                  onPress={() => router.push('/agent-swarm')}
                >
                  <Ionicons name="people-circle" size={22} color="#000" />
                  <Text style={styles.v3SpecialBtnText}>SWARM</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.v3PrimaryBtn, { flex: 1.5, backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                onPress={() => router.push('/providers')}
                disabled={!currentResponse.providers || currentResponse.providers.length === 0}
              >
                <Text style={styles.v3PrimaryBtnText}>VIEW KARIGARS</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Input Bar */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        style={[styles.inputContainer, { borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)', backgroundColor: isDark ? '#12121A' : '#ffffff' }]}
      >
        <CompactVoiceButton
          onTranscript={(t) => handleSendText(t)}
          isLoading={isLoading}
        />
        <TextInput
          style={[styles.input, { color: textMain, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}
          placeholder={'Type or speak...'}
          placeholderTextColor={textSub}
          value={inputText}
          onChangeText={setInputText}
          onSubmitEditing={handleSend}
          editable={!isProvider}
        />
        <TouchableOpacity style={[styles.sendBtn, isProvider && { opacity: 0.5 }]} onPress={handleSend} disabled={isProvider}>
          <Ionicons name="send" size={20} color="#000" />
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  v3Header: {
    paddingTop: 50, paddingBottom: 15, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0F172A',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)'
  },
  v3HeaderTitle: { color: '#fff', fontSize: 18, fontWeight: '900', letterSpacing: 1 },
  v3SafetyBadge: { 
    flexDirection: 'row', alignItems: 'center', gap: 4, 
    backgroundColor: '#14FFEC20', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 2 
  },
  v3SafetyText: { color: '#14FFEC', fontSize: 9, fontWeight: '900' },
  v3TraceBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#14FFEC15', justifyContent: 'center', alignItems: 'center' },
  v3Console: {
    backgroundColor: '#1E293B',
    margin: 16, borderRadius: 16, padding: 14,
    borderLeftWidth: 4, borderLeftColor: '#14FFEC',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8
  },
  v3ConsoleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  v3PulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#14FFEC' },
  v3ConsoleText: { color: '#14FFEC', fontSize: 10, fontWeight: '900', letterSpacing: 1.2, opacity: 0.8 },
  v3ConsoleStatus: { color: '#fff', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  v3GlassCard: {
    backgroundColor: '#1E293B', borderRadius: 24, padding: 20,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.4, shadowRadius: 24,
    marginTop: 10
  },
  v3Chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1.5 },
  v3ActionGrid: { flexDirection: 'row', gap: 12, marginTop: 12 },
  v3SpecialBtn: { 
    flex: 1.3, backgroundColor: '#14FFEC', padding: 16, borderRadius: 14, 
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 
  },
  v3SpecialBtnText: { color: '#000', fontWeight: '900', fontSize: 15 },
  v3PrimaryBtn: { 
    flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', padding: 16, borderRadius: 14, 
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' 
  },
  v3PrimaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  bubble: { maxWidth: '85%', padding: 18, borderRadius: 24, marginBottom: 16 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: '#3498DB', borderBottomRightRadius: 4 },
  aiBubble: { 
    alignSelf: 'flex-start', backgroundColor: '#1E293B', borderBottomLeftRadius: 4, 
    borderLeftWidth: 3, borderLeftColor: '#0D7377',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)' 
  },
  msgText: { color: '#fff', fontSize: 16, lineHeight: 24, fontWeight: '500' },
  inputContainer: { 
    flexDirection: 'row', padding: 16, paddingBottom: Platform.OS === 'android' ? 20 : 40, alignItems: 'center', 
    backgroundColor: '#0F172A', borderTopWidth: 1.5, borderTopColor: 'rgba(255,255,255,0.1)' 
  },
  input: { 
    flex: 1, height: 52, borderRadius: 26, paddingHorizontal: 22, 
    backgroundColor: '#1E293B', marginRight: 12, color: '#fff', fontSize: 15
  },
  sendBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#14FFEC', justifyContent: 'center', alignItems: 'center' },
  chipRow: { flexDirection: 'row', gap: 8 },
  iconBtn: { padding: 8 }
});
