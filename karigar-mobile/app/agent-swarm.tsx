import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Animated,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStore } from '../store';
import { getApiBaseUrl } from '../services/config';

const API_URL = getApiBaseUrl();

interface AgentMessage {
  id: string;
  from: string;
  to: string;
  type: string;
  payload: Record<string, any>;
  timestamp?: string;
}

// ─── Build full A2A demo based on actual service request ─────────────────
function buildFullDemo(
  serviceType: string,
  location: string,
  budget: number,
  providers: Array<{ name: string; id: string; base_rate_pkr?: number; trust_score?: number }>,
): AgentMessage[] {
  const svc = serviceType.replace('_', ' ');
  const p1 = providers[0] || { name: 'Ali AC Services', id: 'p1', base_rate_pkr: 800, trust_score: 94 };
  const p2 = providers[1] || { name: 'Hassan Expert', id: 'p2', base_rate_pkr: 900, trust_score: 82 };
  const p3 = providers[2] || { name: 'Bilal Services', id: 'p3', base_rate_pkr: 1200, trust_score: 70 };
  const negotiated = budget > 0 && budget < (p1.base_rate_pkr || 800)
    ? Math.round(((p1.base_rate_pkr || 800) + budget) / 2)
    : (p1.base_rate_pkr || 800);
  const bookingId = `KAI-${Math.floor(Math.random() * 90000 + 10000)}`;
  const now = Date.now();

  return [
    {
      id: 'a1', from: 'nlu_agent', to: 'customer_agent', type: 'nlu_parsed',
      payload: { service: svc, location, budget: budget || '?', confidence: '100%', language: 'Roman Urdu' },
      timestamp: new Date(now).toISOString(),
    },
    {
      id: 'a2', from: 'customer_agent', to: 'all_providers', type: 'service_request',
      payload: { service: svc, location, budget: `Rs ${budget || '?'}`, urgency: '5/5' },
      timestamp: new Date(now + 400).toISOString(),
    },
    {
      id: 'a3', from: 'discovery_agent', to: 'customer_agent', type: 'providers_found',
      payload: { count: providers.length || 3, radius: '5km', service: svc },
      timestamp: new Date(now + 900).toISOString(),
    },
    {
      id: 'a4', from: 'ranking_agent', to: 'customer_agent', type: 'ranking_done',
      payload: { top: p1.name, score: `${p1.trust_score || 94}/100`, factors: '8-factor weighted' },
      timestamp: new Date(now + 1400).toISOString(),
    },
    {
      id: 'a5', from: `provider_${p1.id}`, to: 'customer_agent', type: 'bid',
      payload: { provider: p1.name, price: `Rs ${p1.base_rate_pkr || 800}`, eta: '8 min', score: `${p1.trust_score}/100` },
      timestamp: new Date(now + 1800).toISOString(),
    },
    {
      id: 'a6', from: `provider_${p2.id}`, to: 'customer_agent', type: 'bid',
      payload: { provider: p2.name, price: `Rs ${p2.base_rate_pkr || 900}`, eta: '14 min', score: `${p2.trust_score}/100` },
      timestamp: new Date(now + 2100).toISOString(),
    },
    {
      id: 'a7', from: `provider_${p3.id}`, to: 'customer_agent', type: 'bid_decline',
      payload: { provider: p3.name, reason: 'Price below minimum' },
      timestamp: new Date(now + 2300).toISOString(),
    },
    ...(budget > 0 && budget < (p1.base_rate_pkr || 800) ? [{
      id: 'a8', from: 'negotiation_agent', to: 'customer_agent', type: 'negotiation_done',
      payload: { original: `Rs ${p1.base_rate_pkr || 800}`, negotiated: `Rs ${negotiated}`, saving: `Rs ${(p1.base_rate_pkr || 800) - negotiated}`, model: 'Gemini 2.5 Pro' },
      timestamp: new Date(now + 2800).toISOString(),
    }] : []),
    {
      id: 'a9', from: 'customer_agent', to: `provider_${p1.id}`, type: 'booking_confirm',
      payload: { provider: p1.name, price: `Rs ${negotiated}`, reason: 'Best score + price', booking_id: bookingId },
      timestamp: new Date(now + 3300).toISOString(),
    },
    {
      id: 'a10', from: 'customer_agent', to: `provider_${p2.id}`, type: 'booking_decline',
      payload: { provider: p2.name, reason: 'Better match found' },
      timestamp: new Date(now + 3500).toISOString(),
    },
    {
      id: 'a11', from: 'booking_agent', to: 'customer_agent', type: 'booking_created',
      payload: { booking_id: bookingId, provider: p1.name, price: `Rs ${negotiated}`, slot: 'ASAP', status: 'CONFIRMED' },
      timestamp: new Date(now + 4000).toISOString(),
    },
    {
      id: 'a12', from: `provider_${p1.id}`, to: 'customer_agent', type: 'provider_acknowledged',
      payload: { provider: p1.name, message: 'On my way!', eta: '8 minutes' },
      timestamp: new Date(now + 4500).toISOString(),
    },
  ];
}

const TYPE_CFG: Record<string, { color: string; label: string; emoji: string }> = {
  nlu_parsed:          { color: '#9B59B6', label: 'NLU PARSED',        emoji: '🧠' },
  service_request:     { color: '#0D7377', label: 'SERVICE REQUEST',    emoji: '📤' },
  providers_found:     { color: '#3498DB', label: 'PROVIDERS FOUND',   emoji: '🔍' },
  ranking_done:        { color: '#F39C12', label: 'RANKING DONE',       emoji: '🏆' },
  bid:                 { color: '#2ECC71', label: 'BID RECEIVED',       emoji: '💰' },
  bid_decline:         { color: '#7F8C8D', label: 'BID DECLINED',       emoji: '❌' },
  negotiation_done:    { color: '#00BFA5', label: 'NEGOTIATED ✓',      emoji: '🤝' },
  booking_confirm:     { color: '#14FFEC', label: 'BOOKING CONFIRM',    emoji: '✅' },
  booking_decline:     { color: '#E67E22', label: 'BOOKING DECLINE',    emoji: '⛔' },
  booking_created:     { color: '#2ECC71', label: 'BOOKED ✅',          emoji: '📋' },
  provider_acknowledged: { color: '#3498DB', label: 'ACKNOWLEDGED',     emoji: '👍' },
  status_update:       { color: '#3498DB', label: 'STATUS UPDATE',      emoji: '📍' },
};

const LEFT_AGENTS = new Set([
  'customer_agent', 'nlu_agent', 'discovery_agent', 'ranking_agent',
  'booking_agent', 'negotiation_agent', 'recovery_agent', 'dispute_agent', 'privacy_guard',
]);
const isLeft = (from: string) => LEFT_AGENTS.has(from);

// ─── Animated bubble ─────────────────────────────────────────────────────
function Bubble({ msg, idx }: { msg: AgentMessage; idx: number }) {
  const left = isLeft(msg.from);
  const cfg = TYPE_CFG[msg.type] || { color: '#95A5A6', label: msg.type.toUpperCase(), emoji: '⚡' };
  const slideX = useRef(new Animated.Value(left ? -260 : 260)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideX, { toValue: 0, duration: 480, delay: idx * 80, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 360, delay: idx * 80, useNativeDriver: true }),
    ]).start();
  }, []);

  const payloadSummary = (() => {
    const p = msg.payload;
    if (p.service && p.location) return `${p.service} · ${p.location}${p.budget ? ` · ${p.budget}` : ''}`;
    if (p.price && p.provider) return `${p.provider}: ${p.price}${p.eta ? ` · ETA ${p.eta}` : ''}`;
    if (p.negotiated) return `${p.original} → ${p.negotiated} (saved ${p.saving})`;
    if (p.top && p.score) return `#1: ${p.top} · Score ${p.score}`;
    if (p.booking_id) return `#${p.booking_id} · ${p.status || p.price || ''}`;
    if (p.reason) return p.reason;
    if (p.count) return `${p.count} providers · ${p.radius}`;
    if (p.message) return `${p.provider}: "${p.message}"`;
    return Object.values(p).slice(0, 3).join(' · ');
  })();

  const fromLabel = msg.from.replace(/_/g, ' ').replace(/provider /, 'P:').toUpperCase().slice(0, 18);
  const toLabel   = msg.to.replace(/_/g, ' ').replace(/provider /, 'P:').toUpperCase().slice(0, 14);
  const ts = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';

  const isBookingFinal = msg.type === 'booking_created';

  return (
    <Animated.View style={[
      s.row,
      { justifyContent: left ? 'flex-start' : 'flex-end', opacity, transform: [{ translateX: slideX }] },
    ]}>
      {left && (
        <View style={[s.dot, { backgroundColor: cfg.color }]}>
          <Text style={s.dotTxt}>{msg.from.slice(0, 2).toUpperCase()}</Text>
        </View>
      )}

      <View style={[
        s.bubble,
        { borderColor: cfg.color + '55', maxWidth: '74%' },
        isBookingFinal && { borderWidth: 2, borderColor: '#14FFEC', shadowColor: '#14FFEC', shadowOpacity: 0.4, shadowRadius: 12, elevation: 10 },
      ]}>
        {/* route */}
        <View style={s.routeRow}>
          <Text style={[s.routeFrom, { color: cfg.color }]}>{fromLabel}</Text>
          <Ionicons name="arrow-forward" size={9} color={cfg.color + '70'} />
          <Text style={[s.routeTo]}>{toLabel}</Text>
        </View>
        {/* type badge */}
        <View style={[s.badge, { backgroundColor: cfg.color }]}>
          <Text style={s.badgeTxt}>{cfg.emoji} {cfg.label}</Text>
        </View>
        {/* payload */}
        <Text style={s.payloadTxt} numberOfLines={3}>{payloadSummary}</Text>
        {ts ? <Text style={s.tsTxt}>{ts}</Text> : null}
        {isBookingFinal && (
          <View style={s.bookedBanner}>
            <Ionicons name="checkmark-circle" size={14} color="#14FFEC" />
            <Text style={s.bookedTxt}>Booking saved to your History tab</Text>
          </View>
        )}
      </View>

      {!left && (
        <View style={[s.dot, { backgroundColor: cfg.color }]}>
          <Text style={s.dotTxt}>{msg.from.replace('provider_', '').slice(0, 2).toUpperCase()}</Text>
        </View>
      )}
    </Animated.View>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────
export default function AgentSwarmScreen() {
  const router = useRouter();
  const { sessionId, currentResponse, providers, addBooking, notify, theme } = useStore();

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoBooked, setAutoBooked] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const elapsed = useRef(Date.now());
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.15, duration: 550, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 550, useNativeDriver: true }),
      ])
    ).start();
    const t = setInterval(() => setSecs(Math.round((Date.now() - elapsed.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  // Build messages — try backend first, fall back to rich demo
  useEffect(() => {
    let poll: ReturnType<typeof setInterval>;
    let resolved = false;

    const tryFetch = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      try {
        const r = await fetch(`${API_URL}/api/agent-messages/${sessionId}`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        const msgs: AgentMessage[] = Array.isArray(data?.messages) ? data.messages : [];
        if (msgs.length > 0) {
          setMessages(msgs);
          resolved = true;
          setLoading(false);
          return;
        }
      } catch (err) {
        // fetch error handled in finally
      } finally {
        // Ensure we eventually stop loading if we haven't resolved yet
        setTimeout(() => {
          if (!resolved) {
            const svc   = currentResponse?.service_type || 'AC_repair';
            const loc   = currentResponse?.location || 'your area';
            const bud   = currentResponse?.budget || 0;
            const provs = (providers || currentResponse?.providers || []).slice(0, 3);
            setMessages(buildFullDemo(svc, loc, bud, provs));
            setLoading(false);
          }
        }, 4000);
      }
    };

    const delay = setTimeout(() => {
      tryFetch();
      poll = setInterval(tryFetch, 4000);
    }, 1000);

    return () => { clearTimeout(delay); clearInterval(poll); };
  }, [sessionId]);

  // Scroll to bottom as messages appear
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  }, [messages.length]);

  // Record traces for insights
  useEffect(() => {
    if (messages.length === 0) return;
    const last = messages[messages.length - 1];
    const { addTraceStep, role } = useStore.getState();

    // Map technical IDs to descriptive personas based on ROLE
    const CUSTOMER_MAP: Record<string, string> = {
      customer_agent: 'Concierge',
      nlu_agent: 'Linguist',
      discovery_agent: 'Scout',
      ranking_agent: 'Ranker',
      negotiation_agent: 'Tactician',
      booking_agent: 'Closer',
      recovery_agent: 'Recovery',
      dispute_agent: 'Arbiter',
    };

    const PROVIDER_MAP: Record<string, string> = {
      customer_agent: 'Remote Client',
      nlu_agent: 'Linguist (Shared)',
      discovery_agent: 'Market Lead',
      ranking_agent: 'Quality Auditor',
      negotiation_agent: 'Bid Manager',
      booking_agent: 'Deal Desk',
      recovery_agent: 'Recovery Unit',
      dispute_agent: 'Arbiter (Global)',
    };

    const AR_MAP = role === 'provider' ? PROVIDER_MAP : CUSTOMER_MAP;
    let agentName = AR_MAP[last.from] || last.from;

    // Specialized naming for Provider perspective
    if (last.from.startsWith('provider_')) {
      agentName = role === 'provider' ? 'Business Mgr' : 'Karigar Agent';
    }
    if (last.to.startsWith('provider_') && last.type === 'negotiation_done') {
      agentName = role === 'provider' ? 'Price Negotiator' : agentName;
    }

    addTraceStep(agentName, `${last.type.replace(/_/g, ' ').toUpperCase()}: ${Object.values(last.payload).slice(0,2).join(' · ')}`, 600);
  }, [messages.length]);

  // Autonomous booking: fire once when booking_created message appears
  useEffect(() => {
    if (autoBooked) return;
    const bookMsg = messages.find(m => m.type === 'booking_created');
    if (!bookMsg) return;

    const p = bookMsg.payload;
    // Parse price from "Rs 650" format
    const priceStr = String(p.price || '0').replace(/[^0-9]/g, '');
    const price = parseInt(priceStr, 10) || (providers[0]?.base_rate_pkr ?? 800);
    const providerName = p.provider || providers[0]?.name || 'Provider';
    const bookingId = p.booking_id || `KAI-${Date.now().toString().slice(-6)}`;

    addBooking({
      id: p.booking_id || `A2A-${Date.now()}`,
      service_type: p.service || currentResponse?.service_type || 'AC_repair',
      provider_name: p.provider || 'AI Selected Karigar',
      status: 'accepted',
      agreed_price: price,
      location: p.location || currentResponse?.location || 'Your Area',
      slot_time: 'ASAP (Urgent Swarm)',
      createdAt: new Date().toISOString()
    });

    notify(
      '✅ Booking Confirmed!',
      `${providerName} booked for Rs ${price} — check History tab`,
      'success',
    );

    setAutoBooked(true);
  }, [messages, autoBooked]);

  const uniqueAgents = new Set(messages.flatMap(m => [m.from, m.to])).size;
  const isBooked = messages.some(m => m.type === 'booking_created');

  return (
    <View style={s.root}>
      {/* header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={{ padding: 6 }}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={s.title}>AGENT SWARM</Text>
          <Text style={s.sub}>{uniqueAgents} agents · {messages.length} msgs · {secs}s</Text>
        </View>
        <View style={s.livePill}>
          <Animated.View style={[s.liveDot, { opacity: pulseAnim }]} />
          <Text style={s.liveTxt}>LIVE</Text>
        </View>
      </View>

      {/* legend */}
      <View style={s.legend}>
        {[['#0D7377','Customer'], ['#9B59B6','System'], ['#2ECC71','Provider']].map(([c, l]) => (
          <View key={l} style={s.legendRow}>
            <View style={[s.legendDot, { backgroundColor: c }]} />
            <Text style={s.legendTxt}>{l}</Text>
          </View>
        ))}
        {isBooked && (
          <View style={[s.legendRow, { marginLeft: 'auto', backgroundColor: 'rgba(20,255,236,0.12)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }]}>
            <Ionicons name="checkmark-circle" size={12} color="#14FFEC" />
            <Text style={[s.legendTxt, { color: '#14FFEC' }]}>BOOKED</Text>
          </View>
        )}
      </View>

      {/* lanes */}
      <View style={s.lanes}>
        <Text style={[s.laneL, { color: '#0D7377' }]}>← CUSTOMER SIDE</Text>
        <Text style={[s.laneL, { color: '#2ECC71', textAlign: 'right' }]}>PROVIDER SIDE →</Text>
      </View>
      <View style={s.divider} />

      {/* messages */}
      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 }}>
          <ActivityIndicator size="large" color="#0D7377" />
          <Text style={{ color: 'rgba(255,255,255,0.5)' }}>Connecting agents...</Text>
        </View>
      ) : (
        <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 130 }}>
          {messages.map((m, i) => <Bubble key={m.id || i} msg={m} idx={i} />)}
        </ScrollView>
      )}

      {/* footer */}
      <View style={s.footer}>
        <TouchableOpacity style={s.traceBtn} onPress={() => router.push('/trace')}>
          <Ionicons name="analytics-outline" size={16} color="#14FFEC" />
          <Text style={{ color: '#14FFEC', fontWeight: '900' }}>Trace</Text>
        </TouchableOpacity>
        {isBooked ? (
          <TouchableOpacity style={[s.mainBtn, { backgroundColor: '#2ECC71' }]}
            onPress={() => router.push('/(tabs)/bookings')}>
            <Ionicons name="calendar-outline" size={16} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '900' }}>View Booking</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={s.mainBtn} onPress={() => router.push('/providers')}>
            <Ionicons name="people-outline" size={16} color="#000" />
            <Text style={{ color: '#000', fontWeight: '900' }}>Pick Provider</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#060912' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingTop: 52, paddingBottom: 14, paddingHorizontal: 16,
    backgroundColor: '#0A0E1A', borderBottomWidth: 1,
    borderBottomColor: 'rgba(20,255,236,0.08)',
  },
  title: { color: '#fff', fontSize: 16, fontWeight: '900', letterSpacing: 1.5 },
  sub: { color: 'rgba(255,255,255,0.45)', fontSize: 10, marginTop: 1 },
  livePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(231,76,60,0.15)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(231,76,60,0.3)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E74C3C' },
  liveTxt: { color: '#E74C3C', fontSize: 10, fontWeight: '900' },
  legend: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 14 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendTxt: { color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: '700' },
  lanes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  laneL: { fontSize: 9, fontWeight: '900', letterSpacing: 1, opacity: 0.7 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 14 },
  dot: { width: 27, height: 27, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 4, flexShrink: 0 },
  dotTxt: { color: '#fff', fontSize: 8, fontWeight: '900' },
  bubble: {
    flex: 1, maxWidth: '74%', padding: 12, borderRadius: 16,
    borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)',
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 5 },
  routeFrom: { fontSize: 9, fontWeight: '900' },
  routeTo: { fontSize: 9, color: 'rgba(255,255,255,0.4)' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 6 },
  badgeTxt: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 0.4 },
  payloadTxt: { color: 'rgba(255,255,255,0.88)', fontSize: 12, lineHeight: 17 },
  tsTxt: { color: 'rgba(255,255,255,0.28)', fontSize: 9, marginTop: 5, textAlign: 'right' },
  bookedBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 8, backgroundColor: 'rgba(20,255,236,0.1)',
    padding: 8, borderRadius: 8,
  },
  bookedTxt: { color: '#14FFEC', fontSize: 11, fontWeight: '700' },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', gap: 12, padding: 16, paddingBottom: 34,
    backgroundColor: '#0A0E1A', borderTopWidth: 1, borderTopColor: 'rgba(20,255,236,0.08)',
  },
  traceBtn: {
    flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 6, paddingVertical: 14, borderRadius: 14, borderWidth: 1.5, borderColor: '#14FFEC',
  },
  mainBtn: {
    flex: 1.8, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 6, paddingVertical: 14, borderRadius: 14, backgroundColor: '#14FFEC',
  },
});
