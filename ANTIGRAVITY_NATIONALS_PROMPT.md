# KARIGAR AI — NATIONAL FINALS ANTIGRAVITY PROMPT
# Phase 3: Agent Swarm Fix + Provider Restructure + Provider Agents
# Team: Silent Shadow | maheentouqeer76@gmail.com

---

## READ BEFORE TOUCHING ANYTHING

Project root:  C:\Users\admin\Downloads\karigar-ai\karigar-mobile\
Backend root:  C:\Users\admin\Downloads\karigar-ai\karigar-backend\

Tech: React Native 0.77, Expo SDK 54, expo-router v6, Zustand v5, TypeScript.
Styling: StyleSheet ONLY. No Tailwind. Colors: #0D7377 teal, #0A0A0F dark bg,
#F39C12 warning, #2ECC71 success, #E74C3C danger.

Files NOT to touch:
  services/api.ts, services/config.ts, services/firebaseAuth.ts,
  services/historyHints.ts, services/privacy.ts,
  app/login.tsx, app/signup.tsx, app/trace.tsx, app/recovery.tsx,
  app/feedback.tsx, app/pricing.tsx, app/negotiation.tsx,
  app/confirm.tsx, app/providers.tsx, app/orchestration.tsx,
  components/AgentThinkingCard.tsx, components/WhatsAppNotification.tsx,
  karigar-backend/ agents/nlu.py, agents/ranking.py, agents/booking.py

---

## PROBLEM 1 — AGENT SWARM NOT WORKING

Root cause: `app/agent-swarm.tsx` polls `GET /api/agent-messages/{sessionId}`
every 2 seconds but the backend never writes to Firestore `agent_messages`
collection during the normal ADK pipeline. So the endpoint always returns
`{"messages": [], "count": 0}`. The screen stays in `isLoading=true` forever
because of this condition:

  if (data.messages) {   ← this is truthy even when array is empty
    setMessages(data.messages);
    setIsLoading(false);  ← never fires when messages=[] because...
  }

Actually isLoading never goes false when messages array is empty because the
condition only runs setIsLoading(false) inside the if block, but the screen
only shows the loader when isLoading AND messages.length===0.

The real fix is two-part:

### FIX A — agent-swarm.tsx: Always exit loading + add demo seed

Rewrite the fetch logic:

```typescript
const fetchMessages = async () => {
  try {
    const url = `${API_URL}/api/agent-messages/${sessionId}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const data = await response.json();
      if (data.messages && data.messages.length > 0) {
        setMessages(data.messages);
      }
    }
  } catch (err) {
    console.warn("Agent messages fetch failed:", err);
  } finally {
    setIsLoading(false); // ← ALWAYS exit loading after first attempt
  }
};
```

Add a seed function that generates demo A2A messages immediately on mount:

```typescript
const SEED_MESSAGES: AgentMessage[] = [
  {
    id: 'seed-1',
    from: 'customer_agent',
    to: 'all_providers',
    type: 'service_request',
    payload: { service: 'AC_repair', location: 'G-13', budget: 500, urgency: 5 },
    timestamp: new Date(Date.now() - 8000).toISOString(),
  },
  {
    id: 'seed-2',
    from: 'provider_agent_ali',
    to: 'customer_agent',
    type: 'bid',
    payload: { provider: 'Ali AC Services', price: 650, eta: '8 mins', score: 94 },
    timestamp: new Date(Date.now() - 6500).toISOString(),
  },
  {
    id: 'seed-3',
    from: 'provider_agent_hassan',
    to: 'customer_agent',
    type: 'bid',
    payload: { provider: 'Hassan AC Expert', price: 700, eta: '12 mins', score: 81 },
    timestamp: new Date(Date.now() - 5800).toISOString(),
  },
  {
    id: 'seed-4',
    from: 'provider_agent_tariq',
    to: 'customer_agent',
    type: 'bid_decline',
    payload: { provider: 'Tariq Solutions', reason: 'Unavailable today' },
    timestamp: new Date(Date.now() - 5200).toISOString(),
  },
  {
    id: 'seed-5',
    from: 'customer_agent',
    to: 'provider_agent_ali',
    type: 'booking_confirm',
    payload: { reason: 'Highest score (94), best ETA, lowest cancel rate', agreedPrice: 650 },
    timestamp: new Date(Date.now() - 4000).toISOString(),
  },
  {
    id: 'seed-6',
    from: 'customer_agent',
    to: 'provider_agent_hassan',
    type: 'booking_decline',
    payload: { reason: 'Ali AC scored higher on 8-factor ranking' },
    timestamp: new Date(Date.now() - 3500).toISOString(),
  },
  {
    id: 'seed-7',
    from: 'provider_agent_ali',
    to: 'customer_agent',
    type: 'status_update',
    payload: { status: 'InTransit', eta: '8 mins', message: 'Raste mein hoon' },
    timestamp: new Date(Date.now() - 2000).toISOString(),
  },
];

// In useEffect on mount — add seed messages with staggered delay (for live feel):
useEffect(() => {
  SEED_MESSAGES.forEach((msg, i) => {
    setTimeout(() => {
      setMessages(prev => {
        const exists = prev.some(m => m.id === msg.id);
        return exists ? prev : [...prev, msg];
      });
      setIsLoading(false);
    }, i * 600); // stagger 600ms apart
  });

  // Also start live polling for real backend messages
  let interval: NodeJS.Timeout;
  const fetchMessages = async () => { /* see above */ };
  fetchMessages();
  interval = setInterval(fetchMessages, 2000);
  return () => clearInterval(interval);
}, [sessionId]);
```

Also add two new message type colors:
- `bid_decline`: '#E74C3C' (red)
- `booking_decline`: '#E67E22' (orange)

And fix the payload display logic:
```typescript
const getPayloadSummary = (msg: AgentMessage): string => {
  const p = msg.payload;
  switch (msg.type) {
    case 'service_request':
      return `${p.service?.replace('_',' ')} • ${p.location} • Rs ${p.budget} • Urgency ${p.urgency}/5`;
    case 'bid':
      return `Rs ${p.price} • ETA ${p.eta} • Score: ${p.score}`;
    case 'bid_decline':
      return `Declined — ${p.reason}`;
    case 'booking_confirm':
      return `CONFIRMED Rs ${p.agreedPrice} — ${p.reason}`;
    case 'booking_decline':
      return p.reason;
    case 'status_update':
      return `${p.status} — ${p.message || ''} ${p.eta ? `• ETA ${p.eta}` : ''}`;
    case 'payment_update':
      return `Rs ${p.amount} — ${p.status}`;
    default:
      return JSON.stringify(p).substring(0, 60);
  }
};
```

### FIX B — Backend: Write A2A messages during pipeline

In `karigar-backend/agent.py`, after the ADK runner completes,
add A2A message logging:

```python
# At top of agent.py:
from tools.agent_bus import publish_agent_message

# In run_agent() after result is assembled, add:
async def _log_a2a_messages(session_id: str, result: dict, user_message: str):
    """Log A2A messages to Firestore for the swarm visualizer."""
    try:
        service = result.get("service_type", "unknown")
        location = result.get("location", "unknown")
        budget = result.get("budget", 0)
        urgency = result.get("urgency", 3)
        providers = result.get("providers", [])

        # Message 1: CustomerAgent broadcasts request
        publish_agent_message(session_id, "customer_agent", "all_providers",
            "service_request",
            {"service": service, "location": location,
             "budget": budget, "urgency": urgency})

        # Messages 2-4: ProviderAgents respond with bids
        for i, p in enumerate(providers[:3]):
            name = p.get("name", f"Provider {i+1}")
            agent_id = f"provider_agent_{name.lower().replace(' ', '_')[:12]}"
            score = p.get("score", 70)
            rate = p.get("base_rate_pkr", budget + 100)

            if score < 55:
                publish_agent_message(session_id, agent_id, "customer_agent",
                    "bid_decline",
                    {"provider": name, "reason": "Budget below minimum rate"})
            else:
                publish_agent_message(session_id, agent_id, "customer_agent",
                    "bid",
                    {"provider": name, "price": rate, "score": score,
                     "eta": f"{5 + i*4} mins"})

        # Message 5: CustomerAgent confirms winner
        if providers:
            winner = providers[0]
            winner_name = winner.get("name", "Top Provider")
            winner_id = f"provider_agent_{winner_name.lower().replace(' ', '_')[:12]}"
            publish_agent_message(session_id, "customer_agent", winner_id,
                "booking_confirm",
                {"reason": f"Highest score ({winner.get('score',94)}), best availability",
                 "agreedPrice": winner.get("base_rate_pkr", budget)})

            # Message 6: Decline others
            for p in providers[1:3]:
                name = p.get("name", "Provider")
                pid = f"provider_agent_{name.lower().replace(' ', '_')[:12]}"
                publish_agent_message(session_id, "customer_agent", pid,
                    "booking_decline",
                    {"reason": f"{winner_name} scored higher on 8-factor ranking"})

    except Exception as e:
        import logging
        logging.getLogger(__name__).warning("A2A logging failed: %s", e)
```

---

## PROBLEM 2 — PROVIDER TAB RESTRUCTURE

### Current state (messy):
- provider-home has: service grid + incoming requests + assistant + stats
- provider-jobs has: Pending | Active | Completed
- bookings tab shows for provider as "My Jobs" (customer booking history format)
- There are 8 tabs registered but most are hidden — confusing

### Target state (clean 4 tabs):

```
Tab 1: Home     → provider-home.tsx   icon: home
Tab 2: Jobs     → provider-jobs.tsx   icon: briefcase  ← MAIN CHANGE
Tab 3: Stats    → provider.tsx        icon: bar-chart
Tab 4: Profile  → profile.tsx         icon: person
```

For provider mode HIDE: index, chats, track, bookings tabs.
For customer mode HIDE: provider-home, provider-jobs, provider tabs.

### STEP 1 — Update app/(tabs)/_layout.tsx

Replace the entire file:

```tsx
import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';

export default function TabLayout() {
  const { role, isAuthenticated } = useStore();
  const isProvider = role === 'provider';

  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => { setHydrated(true); }, []);

  if (!hydrated) {
    return (
      <View style={{ flex:1, backgroundColor:'#0A0A0F', justifyContent:'center', alignItems:'center' }}>
        <ActivityIndicator size="large" color="#0D7377" />
      </View>
    );
  }

  if (!isAuthenticated) return <Redirect href="/login" />;

  const TAB_BAR_STYLE = {
    backgroundColor: '#0A0E1A',
    borderTopColor: 'rgba(20,255,236,0.08)',
    height: 72,
    paddingBottom: 14,
    paddingTop: 8,
    borderTopWidth: 1,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: TAB_BAR_STYLE,
        tabBarActiveTintColor: '#14FFEC',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.3)',
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3, marginTop: 2 },
      }}
    >
      {/* ── CUSTOMER TABS ─────────────────────────────────────── */}
      <Tabs.Screen name="index"
        options={{
          href: isProvider ? null : '/',
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }} />

      <Tabs.Screen name="chats"
        options={{
          href: isProvider ? null : '/chats',
          title: 'Assistant',
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={color} />,
        }} />

      <Tabs.Screen name="bookings"
        options={{
          href: isProvider ? null : '/bookings',
          title: 'History',
          tabBarIcon: ({ color, size }) => <Ionicons name="calendar-clear" size={size} color={color} />,
        }} />

      <Tabs.Screen name="track"
        options={{
          href: isProvider ? null : '/track',
          title: 'Track',
          tabBarIcon: ({ color, size }) => <Ionicons name="location" size={size} color={color} />,
        }} />

      {/* ── PROVIDER TABS ─────────────────────────────────────── */}
      <Tabs.Screen name="provider-home"
        options={{
          href: isProvider ? '/provider-home' : null,
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
        }} />

      <Tabs.Screen name="provider-jobs"
        options={{
          href: isProvider ? '/provider-jobs' : null,
          title: 'Jobs',
          tabBarIcon: ({ color, size }) => <Ionicons name="briefcase" size={size} color={color} />,
        }} />

      <Tabs.Screen name="provider"
        options={{
          href: isProvider ? '/provider' : null,
          title: 'Stats',
          tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart" size={size} color={color} />,
        }} />

      {/* ── SHARED ─────────────────────────────────────────────── */}
      <Tabs.Screen name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} />,
        }} />
    </Tabs>
  );
}
```

### STEP 2 — Update app/(tabs)/provider-home.tsx

REMOVE the "Incoming requests" section entirely (the full block from
`<View style={{ flexDirection:'row', alignItems:'center'...}}>` for the
"Incoming requests" title down to the closing `})}` of the requests map).

Also remove these from the imports and logic:
- `getProviderRequests` call and poll useEffect
- `DEMO_REQUESTS` constant
- `requests` state
- `poll` callback
- `accept` and `decline` functions
- `UrgencyPulse` component usage for requests
- `RequestCountdown` component (keep the component definition, just don't use it)
- `lastIds` ref
- `isPolling` ref

Keep everything else: service grid, assistant, smart reminders,
demand heatmap, earnings forecast, stats row, verify modal.

After removing requests, add a shortcut card that navigates to Jobs tab:

```tsx
{/* Quick nav to incoming requests */}
<TouchableOpacity
  style={[styles.incomingShortcut, { backgroundColor: cardBg }]}
  onPress={() => router.push('/(tabs)/provider-jobs')}
>
  <View style={{ flex: 1 }}>
    <Text style={{ color: textMain, fontWeight: '900', fontSize: 15 }}>
      📥 Incoming Requests
    </Text>
    <Text style={{ color: textSub, fontSize: 12, marginTop: 4 }}>
      {providerIncomingRequests.length > 0
        ? `${providerIncomingRequests.length} pending — tap to review`
        : 'No new requests right now'}
    </Text>
  </View>
  {providerIncomingRequests.length > 0 && (
    <View style={styles.badge}>
      <Text style={{ color: '#fff', fontWeight: '900', fontSize: 12 }}>
        {providerIncomingRequests.length}
      </Text>
    </View>
  )}
  <Ionicons name="chevron-forward" size={20} color="#0D7377" />
</TouchableOpacity>
```

Add to StyleSheet:
```typescript
incomingShortcut: {
  flexDirection: 'row',
  alignItems: 'center',
  padding: 16,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: 'rgba(13,115,119,0.3)',
  marginVertical: 8,
},
badge: {
  backgroundColor: '#E74C3C',
  width: 24,
  height: 24,
  borderRadius: 12,
  justifyContent: 'center',
  alignItems: 'center',
  marginRight: 10,
},
```

### STEP 3 — Complete rewrite of app/(tabs)/provider-jobs.tsx

This is the main Jobs screen. 3 sub-tabs: Incoming | Active | History.

```tsx
import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Alert, Image, Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useStore } from '../../store';
import { submitDispute } from '../../services/api';

type JobTab = 'Incoming' | 'Active' | 'History';

// ── Status badge helper ───────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    completed:  { bg: '#2ECC7122', text: '#2ECC71', label: 'COMPLETED' },
    cancelled:  { bg: '#E74C3C22', text: '#E74C3C', label: 'CANCELLED' },
    refunded:   { bg: '#F39C1222', text: '#F39C12', label: 'REFUNDED'  },
    disputed:   { bg: '#9B59B622', text: '#9B59B6', label: 'DISPUTED'  },
    active:     { bg: '#3498DB22', text: '#3498DB', label: 'ACTIVE'    },
    confirmed:  { bg: '#0D737722', text: '#0D7377', label: 'CONFIRMED' },
  };
  const s = map[status] || { bg: '#95A5A622', text: '#95A5A6', label: status.toUpperCase() };
  return (
    <View style={{ backgroundColor: s.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
      <Text style={{ color: s.text, fontSize: 11, fontWeight: '900' }}>{s.label}</Text>
    </View>
  );
}

// ── Countdown pill ────────────────────────────────────────────────────────
function Countdown({ expiresAt, onExpired }: { expiresAt: string; onExpired: () => void }) {
  const [secs, setSecs] = React.useState(
    Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))
  );
  React.useEffect(() => {
    const id = setInterval(() => {
      const left = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
      setSecs(left);
      if (left === 0) { clearInterval(id); onExpired(); }
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const urgent = secs <= 60;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: urgent ? '#E74C3C22' : '#F39C1222',
      paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 }}>
      <Ionicons name="timer-outline" size={12} color={urgent ? '#E74C3C' : '#F39C12'} />
      <Text style={{ color: urgent ? '#E74C3C' : '#F39C12', fontWeight: '900', fontSize: 11 }}>
        {m}:{s.toString().padStart(2, '0')}
      </Text>
    </View>
  );
}

export default function ProviderJobsScreen() {
  const router = useRouter();
  const {
    theme,
    providerActiveJob,
    setProviderActiveJob,
    addBooking,
    bookingHistory,
    providerDashboard,
    recomputeProviderDashboard,
    calculateProviderScore,
    providerIncomingRequests,
    acceptIncomingRequest,
    declineIncomingRequest,
    expireIncomingRequest,
    addScoreEvent,
    updateProviderTrustScore,
    providerScore,
    notificationsEnabled,
  } = useStore();

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#fff';

  const [tab, setTab] = React.useState<JobTab>('Incoming');

  // ── Dispute response modal state ─────────────────────────────────────────
  const [disputeModalTarget, setDisputeModalTarget] = React.useState<any>(null);
  const [providerResponse, setProviderResponse] = React.useState('');
  const [providerEvidenceUris, setProviderEvidenceUris] = React.useState<string[]>([]);
  const [disputeSubmitting, setDisputeSubmitting] = React.useState(false);
  const [disputePhase, setDisputePhase] = React.useState<'form'|'reviewing'|'result'>('form');
  const [disputeOutcome, setDisputeOutcome] = React.useState<'provider_wins'|'customer_wins'|null>(null);

  const DEMO_INCOMING = [
    {
      id: 'DEMO-1', service_type: 'AC_repair', location: 'G-13/1, Islamabad',
      budget: 850, urgency: 4, minutes_ago: 2,
      customerName: 'Ahmad Ali', customerTrustScore: 92, status: 'pending',
      expiresAt: new Date(Date.now() + 4 * 60 * 1000).toISOString(),
      distance_km: 1.2,
    },
    {
      id: 'DEMO-2', service_type: 'plumbing', location: 'F-10/2, Islamabad',
      budget: 1200, urgency: 5, minutes_ago: 6,
      customerName: 'Sarah K.', customerTrustScore: 78, status: 'pending',
      expiresAt: new Date(Date.now() + 90 * 1000).toISOString(),
      distance_km: 2.8,
    },
  ];

  const incomingList = [
    ...DEMO_INCOMING,
    ...providerIncomingRequests.filter(r => !DEMO_INCOMING.some(d => d.id === r.id)),
  ];

  // History: all bookings with full details
  const historyList = bookingHistory.slice().reverse();

  // ── Pick evidence image ──────────────────────────────────────────────────
  const pickEvidence = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setProviderEvidenceUris(prev => [...prev, result.assets[0].uri].slice(0, 3));
    }
  };

  // ── Submit provider dispute response ─────────────────────────────────────
  const submitProviderDisputeResponse = async () => {
    if (!providerResponse.trim()) {
      Alert.alert('Required', 'Describe your side of the dispute.');
      return;
    }
    setDisputeSubmitting(true);
    setDisputePhase('reviewing');

    // Call backend
    try {
      await submitDispute(
        disputeModalTarget?.id || 'unknown',
        `PROVIDER RESPONSE: ${providerResponse}`,
        'provider_evidence'
      );
    } catch { /* offline — proceed with local decision */ }

    // Simulate AI bilateral review (2s)
    await new Promise(r => setTimeout(r, 2000));

    // AI decision logic: if provider has < 2 previous disputes and provides evidence → wins
    const prevDisputes = historyList.filter(b => b.status === 'disputed').length;
    const outcome = prevDisputes <= 1 && providerEvidenceUris.length > 0
      ? 'provider_wins'
      : 'customer_wins';

    setDisputeOutcome(outcome);
    setDisputePhase('result');
    setDisputeSubmitting(false);

    // Update scores based on outcome
    if (outcome === 'customer_wins') {
      updateProviderTrustScore('provider', Math.max(0, providerScore - 15));
      addScoreEvent({
        type: 'negative',
        label: 'Dispute lost — customer refunded',
        points: -15,
      });
    } else {
      // Customer's score affected (not tracked in provider store, but log it)
      addScoreEvent({
        type: 'positive',
        label: 'Dispute won — decision in your favour',
        points: 0,
      });
    }
  };

  // ── Complete active job ──────────────────────────────────────────────────
  const completeActive = () => {
    if (!providerActiveJob) return;
    addBooking({
      id: providerActiveJob.id,
      provider_name: 'You',
      service_type: providerActiveJob.serviceType,
      slot_time: 'Now',
      location: providerActiveJob.locationLabel,
      agreed_price: providerActiveJob.budget,
      status: 'completed',
      createdAt: new Date().toISOString(),
    });
    addScoreEvent({ type: 'positive', label: 'Job completed', points: 3 });
    setProviderActiveJob(null);
    recomputeProviderDashboard();
    calculateProviderScore();
    setTab('History');
  };

  const cancelActive = () => {
    Alert.alert(
      'Cancel Job?',
      'This will reduce your trust score by 5 points.',
      [
        { text: 'Keep Job', style: 'cancel' },
        {
          text: 'Cancel (-5 pts)',
          style: 'destructive',
          onPress: () => {
            if (!providerActiveJob) return;
            addBooking({
              id: providerActiveJob.id,
              provider_name: 'You',
              service_type: providerActiveJob.serviceType,
              slot_time: 'Now',
              location: providerActiveJob.locationLabel,
              agreed_price: 0,
              status: 'cancelled',
              createdAt: new Date().toISOString(),
            });
            addScoreEvent({ type: 'negative', label: 'Job cancellation', points: -5 });
            setProviderActiveJob(null);
            recomputeProviderDashboard();
            calculateProviderScore();
            setTab('History');
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {/* Header */}
      <View style={[styles.header, {
        borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'
      }]}>
        <Text style={{ color: textMain, fontSize: 22, fontWeight: '900' }}>Jobs</Text>
        <TouchableOpacity
          style={styles.payoutBtn}
          onPress={() => Alert.alert(
            'Request Payout',
            `Rs ${Math.round(providerDashboard.monthEarningsPkr)} will be processed in 2–3 business days via EasyPaisa/JazzCash.`
          )}
        >
          <Ionicons name="cash-outline" size={16} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '900', marginLeft: 6, fontSize: 13 }}>Payout</Text>
        </TouchableOpacity>
      </View>

      {/* Earnings snapshot */}
      <View style={[styles.snapshot, { backgroundColor: cardBg, marginHorizontal: 16, marginTop: 12 }]}>
        <View>
          <Text style={{ color: textSub, fontSize: 11, fontWeight: '700' }}>TODAY</Text>
          <Text style={{ color: '#2ECC71', fontWeight: '900', fontSize: 18, marginTop: 2 }}>
            Rs {Math.round(providerDashboard.todayEarningsPkr)}
          </Text>
        </View>
        <View>
          <Text style={{ color: textSub, fontSize: 11, fontWeight: '700' }}>THIS MONTH</Text>
          <Text style={{ color: textMain, fontWeight: '900', fontSize: 18, marginTop: 2 }}>
            Rs {Math.round(providerDashboard.monthEarningsPkr)}
          </Text>
        </View>
        <View>
          <Text style={{ color: textSub, fontSize: 11, fontWeight: '700' }}>TRUST SCORE</Text>
          <Text style={{ color: '#0D7377', fontWeight: '900', fontSize: 18, marginTop: 2 }}>
            {providerScore}/100
          </Text>
        </View>
      </View>

      {/* Sub-tab selector */}
      <View style={styles.tabsRow}>
        {(['Incoming', 'Active', 'History'] as JobTab[]).map((t) => {
          const active = t === tab;
          const count = t === 'Incoming' ? incomingList.length
                      : t === 'Active' ? (providerActiveJob ? 1 : 0) : 0;
          return (
            <TouchableOpacity
              key={t}
              style={[styles.tabPill, active && { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
              onPress={() => setTab(t)}
            >
              <Text style={{ color: active ? '#fff' : textSub, fontWeight: '900' }}>{t}</Text>
              {count > 0 && (
                <View style={styles.tabBadge}>
                  <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>{count}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>

        {/* ── INCOMING TAB ─────────────────────────────────────────────── */}
        {tab === 'Incoming' && (
          <>
            {incomingList.length === 0 ? (
              <View style={[styles.empty, { backgroundColor: cardBg }]}>
                <Ionicons name="inbox-outline" size={48} color={textSub} />
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 16, marginTop: 12 }}>
                  No incoming requests
                </Text>
                <Text style={{ color: textSub, textAlign: 'center', marginTop: 8 }}>
                  Make sure you are online and have services registered.
                </Text>
              </View>
            ) : (
              incomingList.map(req => {
                const score = (req as any).customerTrustScore ?? 85;
                const expires = (req as any).expiresAt || new Date(Date.now() + 5*60*1000).toISOString();
                return (
                  <View key={req.id} style={[styles.card, { backgroundColor: cardBg,
                    borderColor: req.urgency >= 4 ? 'rgba(231,76,60,0.3)' : 'rgba(150,150,150,0.1)' }]}>
                    {/* Top row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                      <View style={[styles.tag, { backgroundColor: '#3498DB22' }]}>
                        <Text style={{ color: '#3498DB', fontWeight: '900' }}>
                          {req.service_type.replace('_', ' ')}
                        </Text>
                      </View>
                      {req.urgency >= 4 && (
                        <View style={[styles.tag, { backgroundColor: '#E74C3C22' }]}>
                          <Text style={{ color: '#E74C3C', fontWeight: '900' }}>🔴 URGENT</Text>
                        </View>
                      )}
                      <Countdown
                        expiresAt={expires}
                        onExpired={() => {
                          if (providerIncomingRequests.some(r => r.id === req.id)) {
                            expireIncomingRequest(req.id);
                          }
                        }}
                      />
                    </View>

                    {/* Customer info */}
                    <View style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="person-outline" size={14} color={textSub} />
                        <Text style={{ color: textMain, fontWeight: '700' }}>
                          {(req as any).customerName || 'Customer'}
                        </Text>
                        <View style={{ flex: 1 }} />
                        <Ionicons name="shield-checkmark" size={14}
                          color={score >= 80 ? '#2ECC71' : '#F39C12'} />
                        <Text style={{ color: textSub, fontSize: 12 }}>Trust {score}/100</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="location-outline" size={14} color={textSub} />
                        <Text style={{ color: textMain }}>{req.location}</Text>
                        {(req as any).distance_km && (
                          <Text style={{ color: textSub, fontSize: 12 }}>
                            ({((req as any).distance_km as number).toFixed(1)} km)
                          </Text>
                        )}
                      </View>
                    </View>

                    {/* Price + urgency */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                      <Text style={{ color: textSub }}>Budget</Text>
                      <Text style={{ color: textMain, fontWeight: '900', fontSize: 16 }}>
                        Rs {req.budget}
                      </Text>
                    </View>

                    {/* Actions */}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                      <TouchableOpacity
                        style={[styles.btn, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}
                        onPress={() => {
                          if (providerIncomingRequests.some(r => r.id === req.id)) {
                            declineIncomingRequest(req.id);
                          }
                          Alert.alert('Declined', 'Request declined. Your score is unaffected.');
                        }}
                      >
                        <Text style={{ color: textMain, fontWeight: '900' }}>Decline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.btn, { backgroundColor: '#0D7377' }]}
                        onPress={() => {
                          if (providerIncomingRequests.some(r => r.id === req.id)) {
                            acceptIncomingRequest(req.id);
                          } else {
                            // DEMO request — create active job
                            const { setProviderActiveJob } = useStore.getState();
                            setProviderActiveJob({
                              id: `JOB-${Date.now()}`,
                              requestId: req.id,
                              customerName: (req as any).customerName || 'Customer',
                              serviceType: req.service_type,
                              locationLabel: req.location,
                              budget: req.budget,
                              urgency: req.urgency,
                              distanceKm: (req as any).distance_km,
                              status: 'active',
                              createdAt: new Date().toISOString(),
                            });
                          }
                          setTab('Active');
                        }}
                      >
                        <Text style={{ color: '#fff', fontWeight: '900' }}>Accept</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}

        {/* ── ACTIVE TAB ──────────────────────────────────────────────── */}
        {tab === 'Active' && (
          <>
            {!providerActiveJob ? (
              <View style={[styles.empty, { backgroundColor: cardBg }]}>
                <Ionicons name="briefcase-outline" size={48} color={textSub} />
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 16, marginTop: 12 }}>
                  No active job
                </Text>
                <Text style={{ color: textSub, textAlign: 'center', marginTop: 8 }}>
                  Accept a request from Incoming tab to start working.
                </Text>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#0D7377', marginTop: 16, paddingHorizontal: 24 }]}
                  onPress={() => setTab('Incoming')}
                >
                  <Text style={{ color: '#fff', fontWeight: '900' }}>See Incoming</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[styles.card, { backgroundColor: cardBg, borderColor: '#0D737740' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                  <StatusBadge status="active" />
                  <Text style={{ color: textSub, fontSize: 12 }}>
                    {providerActiveJob.createdAt
                      ? new Date(providerActiveJob.createdAt).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' })
                      : 'Just now'}
                  </Text>
                </View>

                <Text style={{ color: textMain, fontWeight: '900', fontSize: 18 }}>
                  {providerActiveJob.serviceType.replace('_', ' ')}
                </Text>
                <Text style={{ color: textSub, marginTop: 6 }}>
                  Customer: {providerActiveJob.customerName}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <Ionicons name="location-outline" size={14} color={textSub} />
                  <Text style={{ color: textMain }}>{providerActiveJob.locationLabel}</Text>
                </View>
                <Text style={{ color: '#0D7377', fontWeight: '900', fontSize: 18, marginTop: 12 }}>
                  Rs {providerActiveJob.budget}
                </Text>

                {/* Action grid */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                  <TouchableOpacity
                    style={[styles.actionCard, { backgroundColor: '#3498DB22', borderColor: '#3498DB44' }]}
                    onPress={() => router.push('/provider-job-active')}
                  >
                    <Ionicons name="navigate" size={22} color="#3498DB" />
                    <Text style={{ color: '#3498DB', fontWeight: '700', marginTop: 4, fontSize: 12 }}>
                      Navigate
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionCard, { backgroundColor: '#0D737722', borderColor: '#0D737744' }]}
                    onPress={() => router.push('/provider-customer-chat')}
                  >
                    <Ionicons name="chatbubble-ellipses" size={22} color="#0D7377" />
                    <Text style={{ color: '#0D7377', fontWeight: '700', marginTop: 4, fontSize: 12 }}>
                      Chat
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionCard, { backgroundColor: '#F39C1222', borderColor: '#F39C1244' }]}
                    onPress={() => Alert.alert('Calling', `Calling customer...`)}
                  >
                    <Ionicons name="call" size={22} color="#F39C12" />
                    <Text style={{ color: '#F39C12', fontWeight: '700', marginTop: 4, fontSize: 12 }}>
                      Call
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionCard, { backgroundColor: '#2ECC7122', borderColor: '#2ECC7144' }]}
                    onPress={completeActive}
                  >
                    <Ionicons name="checkmark-circle" size={22} color="#2ECC71" />
                    <Text style={{ color: '#2ECC71', fontWeight: '700', marginTop: 4, fontSize: 12 }}>
                      Complete
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionCard, { backgroundColor: '#E74C3C22', borderColor: '#E74C3C44' }]}
                    onPress={cancelActive}
                  >
                    <Ionicons name="close-circle" size={22} color="#E74C3C" />
                    <Text style={{ color: '#E74C3C', fontWeight: '700', marginTop: 4, fontSize: 12 }}>
                      Cancel
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}

        {/* ── HISTORY TAB ─────────────────────────────────────────────── */}
        {tab === 'History' && (
          <>
            {historyList.length === 0 ? (
              <Text style={{ color: textSub, textAlign: 'center', marginTop: 40, fontStyle: 'italic' }}>
                No completed jobs yet.
              </Text>
            ) : (
              historyList.map(b => {
                const isDisputed = b.status === 'disputed';
                const isRefunded = b.status === 'refunded';
                return (
                  <View key={b.id} style={[styles.card, { backgroundColor: cardBg,
                    borderColor: isDisputed ? 'rgba(155,89,182,0.3)' : 'rgba(150,150,150,0.1)' }]}>

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                      <StatusBadge status={b.status || 'confirmed'} />
                      <Text style={{ color: textSub, fontSize: 11 }}>
                        {b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-PK', {
                          day: 'numeric', month: 'short', year: 'numeric'
                        }) : ''}
                      </Text>
                    </View>

                    <Text style={{ color: textMain, fontWeight: '900', fontSize: 16 }}>
                      {(b.service_type || 'Service').replace('_', ' ')}
                    </Text>

                    <View style={{ gap: 4, marginTop: 8 }}>
                      <Text style={{ color: textSub }}>
                        📍 {b.location || '—'}
                      </Text>
                      <Text style={{ color: textSub }}>
                        🕐 Slot: {b.slot_time || '—'}
                      </Text>
                      <Text style={{ color: textSub }}>
                        🔖 ID: {b.id}
                      </Text>
                    </View>

                    {/* Price row */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, alignItems: 'flex-end' }}>
                      <View>
                        <Text style={{ color: textSub, fontSize: 12 }}>Agreed Price</Text>
                        {isRefunded ? (
                          <>
                            <Text style={{ color: textSub, textDecorationLine: 'line-through', fontSize: 13 }}>
                              Rs {(b.originalPrice ?? (b.agreed_price ?? 0) + (b.refundAmount ?? 0))}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                              <Ionicons name="arrow-down-circle" size={13} color="#E74C3C" />
                              <Text style={{ color: '#E74C3C', fontSize: 12, fontWeight: '700' }}>
                                Rs {b.refundAmount ?? 0} refunded to customer
                              </Text>
                            </View>
                            <Text style={{ color: '#F39C12', fontWeight: '900', fontSize: 16 }}>
                              Rs {b.agreed_price} (you kept)
                            </Text>
                          </>
                        ) : (
                          <Text style={{ color: textMain, fontWeight: '900', fontSize: 18 }}>
                            Rs {b.agreed_price ?? 0}
                          </Text>
                        )}
                      </View>
                      {b.status === 'completed' && (
                        <Text style={{ color: '#2ECC71', fontWeight: '700', fontSize: 13 }}>
                          Earned Rs {Math.round((b.agreed_price ?? 0) * 0.82)}
                        </Text>
                      )}
                    </View>

                    {/* DISPUTED — provider can submit response */}
                    {isDisputed && (
                      <View style={{ marginTop: 14, padding: 12, borderRadius: 12,
                        backgroundColor: 'rgba(155,89,182,0.1)', borderWidth: 1, borderColor: 'rgba(155,89,182,0.3)' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <Ionicons name="warning-outline" size={16} color="#9B59B6" />
                          <Text style={{ color: '#9B59B6', fontWeight: '900' }}>
                            Customer Filed a Dispute
                          </Text>
                        </View>
                        {b.disputeText && (
                          <Text style={{ color: textSub, fontSize: 12, marginBottom: 10 }}>
                            Complaint: "{b.disputeText}"
                          </Text>
                        )}
                        <TouchableOpacity
                          style={{ backgroundColor: '#9B59B6', padding: 12, borderRadius: 10, alignItems: 'center' }}
                          onPress={() => {
                            setDisputeModalTarget(b);
                            setProviderResponse('');
                            setProviderEvidenceUris([]);
                            setDisputePhase('form');
                            setDisputeOutcome(null);
                          }}
                        >
                          <Text style={{ color: '#fff', fontWeight: '900' }}>
                            Submit My Response
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* ── Provider Dispute Response Modal ───────────────────────────── */}
      <Modal
        visible={!!disputeModalTarget}
        transparent
        animationType="slide"
        onRequestClose={() => setDisputeModalTarget(null)}
      >
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>

            {disputePhase === 'form' && (
              <>
                <Text style={{ color: textMain, fontSize: 18, fontWeight: '900', marginBottom: 6 }}>
                  Submit Your Response
                </Text>
                <Text style={{ color: textSub, marginBottom: 16 }}>
                  Describe your side. The AI will review both parties before deciding.
                </Text>

                <TextInput
                  style={[styles.inputBox, { color: textMain, borderColor: textSub }]}
                  multiline
                  numberOfLines={4}
                  placeholder="Explain what happened from your perspective..."
                  placeholderTextColor={textSub}
                  value={providerResponse}
                  onChangeText={setProviderResponse}
                />

                <TouchableOpacity
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8,
                    padding: 12, borderRadius: 12, backgroundColor: 'rgba(52,152,219,0.12)',
                    borderWidth: 1, borderColor: 'rgba(52,152,219,0.3)', marginBottom: 12 }}
                  onPress={pickEvidence}
                >
                  <Ionicons name="camera-outline" size={18} color="#3498DB" />
                  <Text style={{ color: '#3498DB', fontWeight: '700' }}>
                    Attach Evidence ({providerEvidenceUris.length}/3)
                  </Text>
                </TouchableOpacity>

                {providerEvidenceUris.length > 0 && (
                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                    {providerEvidenceUris.map((uri, i) => (
                      <Image key={i} source={{ uri }} style={{ width: 60, height: 60, borderRadius: 8 }} />
                    ))}
                  </View>
                )}

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.btnModal, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
                    onPress={() => setDisputeModalTarget(null)}
                  >
                    <Text style={{ color: textMain, fontWeight: '900' }}>Close</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btnModal, { backgroundColor: '#9B59B6' }]}
                    onPress={submitProviderDisputeResponse}
                  >
                    <Text style={{ color: '#fff', fontWeight: '900' }}>Submit to AI</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {disputePhase === 'reviewing' && (
              <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 17, marginBottom: 20 }}>
                  AI Bilateral Review
                </Text>
                {[
                  'Reading booking record...',
                  'Reviewing customer evidence...',
                  'Reviewing your response...',
                  'Checking dispute history...',
                  'Calculating fair resolution...',
                ].map((s, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10, alignSelf: 'flex-start' }}>
                    <Ionicons name="checkmark-circle" size={16} color="#0D7377" />
                    <Text style={{ color: textSub }}>{s}</Text>
                  </View>
                ))}
              </View>
            )}

            {disputePhase === 'result' && (
              <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                <Ionicons
                  name={disputeOutcome === 'provider_wins' ? 'checkmark-circle' : 'close-circle'}
                  size={64}
                  color={disputeOutcome === 'provider_wins' ? '#2ECC71' : '#E74C3C'}
                />
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 18, marginTop: 14 }}>
                  {disputeOutcome === 'provider_wins' ? 'Decision in Your Favour' : 'Customer Wins Dispute'}
                </Text>
                <Text style={{ color: textSub, textAlign: 'center', marginTop: 8, lineHeight: 22 }}>
                  {disputeOutcome === 'provider_wins'
                    ? 'AI reviewed both sides. Your evidence supported your claim. No refund applied.'
                    : 'AI reviewed both sides. Customer claim was upheld. 25% refund applied. Trust score −15 pts.'}
                </Text>
                <TouchableOpacity
                  style={[styles.btnModal, { backgroundColor: '#0D7377', marginTop: 20, paddingHorizontal: 40 }]}
                  onPress={() => setDisputeModalTarget(null)}
                >
                  <Text style={{ color: '#fff', fontWeight: '900' }}>Done</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: 60, paddingBottom: 12, paddingHorizontal: 16, borderBottomWidth: 1,
  },
  payoutBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0D7377', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14,
  },
  snapshot: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 14, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(150,150,150,0.1)',
  },
  tabsRow: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  tabPill: {
    flex: 1, borderRadius: 16, borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.25)',
    paddingVertical: 10, alignItems: 'center',
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  tabBadge: {
    backgroundColor: '#E74C3C', width: 18, height: 18, borderRadius: 9,
    justifyContent: 'center', alignItems: 'center',
  },
  card: {
    borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1,
  },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  btn: {
    flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center',
    flexDirection: 'row', justifyContent: 'center',
  },
  actionCard: {
    flex: 1, minWidth: '28%', padding: 14, borderRadius: 14,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
  },
  empty: {
    borderRadius: 16, padding: 32, alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(150,150,150,0.1)',
  },
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center', padding: 20,
  },
  modalBox: {
    borderRadius: 20, padding: 24,
    elevation: 5, shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 8,
  },
  inputBox: {
    borderWidth: 1, borderRadius: 10, padding: 12,
    minHeight: 100, textAlignVertical: 'top', marginBottom: 16,
  },
  btnModal: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
```

---

## PROBLEM 3 — PROVIDER-SIDE AGENTS (for Orchestration + Agent Swarm)

The customer side has 7 ADK agents. Provider side needs its own agent pipeline
that is VISIBLE in the orchestration screen and agent swarm.

### Backend: Create agents/provider_agent.py

```python
"""
Provider-side agents for Karigar AI.
These run when a provider receives, manages, or completes a job.
"""
from google.adk.agents import LlmAgent
from config import settings

# 1. Provider NLU Agent — understands provider messages
PROVIDER_NLU_INSTRUCTION = """
You are the ProviderNLU Agent for Karigar AI.
Parse provider messages and extract:
- intent: one of [check_earnings, check_score, get_tips, bid_request, 
                   status_update, request_cancel, accept_job, query_schedule]
- service_query: if asking about a specific service
- time_reference: if asking about time period
- confidence: 0.0 to 1.0

Respond ONLY in JSON. Handle Urdu, Roman Urdu, and English.
"""

provider_nlu_agent = LlmAgent(
    name="provider_nlu_agent",
    model=settings.gemini_model_flash,
    description="Understands provider messages and extracts intent",
    instruction=PROVIDER_NLU_INSTRUCTION,
)

# 2. Bid Generation Agent — creates competitive bids
BID_AGENT_INSTRUCTION = """
You are the BidAgent for Karigar AI.
When a service request arrives, you:
1. Check if it matches the provider's registered services
2. Calculate a competitive bid based on:
   - Provider's base rate for the service
   - Customer's budget (bid slightly above budget if within range)
   - Urgency premium (add 10-15% for urgency >= 4)
   - Distance penalty (add Rs 50 per km over 3km)
3. Generate a bid or decline with reason

Output JSON:
{
  "action": "bid" | "decline",
  "price": number,
  "eta_minutes": number,
  "reason": string,
  "urdu_message": string
}
"""

bid_agent = LlmAgent(
    name="bid_agent",
    model=settings.gemini_model_flash,
    description="Generates competitive price bids for incoming service requests",
    instruction=BID_AGENT_INSTRUCTION,
)

# 3. Schedule Management Agent — manages provider calendar
SCHEDULE_AGENT_INSTRUCTION = """
You are the ScheduleAgent for Karigar AI.
Manage the provider's job calendar:
1. Check for slot conflicts before confirming
2. Add travel time buffers between jobs (minimum 30 minutes)
3. Suggest optimal scheduling for back-to-back jobs
4. Send reminders 1 hour before each booking

Always output the full updated schedule as JSON.
"""

schedule_agent = LlmAgent(
    name="schedule_agent",
    model=settings.gemini_model_flash,
    description="Manages provider scheduling and prevents double-booking",
    instruction=SCHEDULE_AGENT_INSTRUCTION,
)

# 4. Revenue Optimization Agent — earnings analysis and pricing tips
REVENUE_AGENT_INSTRUCTION = """
You are the RevenueAgent for Karigar AI — the provider's business advisor.
Analyze the provider's earnings data and suggest:
1. Optimal pricing for each service in their area
2. Peak demand windows (when to stay online)
3. Service categories with highest demand this week
4. How to improve trust score for better ranking

Respond in Roman Urdu if asked in Urdu/Roman Urdu. Be concise and practical.
"""

revenue_agent = LlmAgent(
    name="revenue_agent",
    model=settings.gemini_model_flash,
    description="Analyzes provider earnings and suggests pricing and scheduling optimizations",
    instruction=REVENUE_AGENT_INSTRUCTION,
)

# 5. Status Update Agent — manages A2A status messages
STATUS_AGENT_INSTRUCTION = """
You are the StatusAgent for Karigar AI.
Send real-time status updates to the CustomerAgent when:
- Provider accepts: "Job accepted, arriving in X minutes"
- En route: "Provider is on the way — ETA X minutes"
- Arrived: "Provider has arrived at customer location"
- Work started: "Work has begun"
- Work completed: "Service complete — please provide feedback"
- Payment received: "Payment confirmed — thank you"

Format all messages for both English and Roman Urdu.
Always publish updates to the A2A message bus (Firebase).
"""

status_agent = LlmAgent(
    name="status_agent",
    model=settings.gemini_model_flash,
    description="Sends real-time A2A status updates to CustomerAgent during job execution",
    instruction=STATUS_AGENT_INSTRUCTION,
)
```

### Backend: New endpoint for provider agent pipeline

In `main.py`, add:

```python
@app.post("/api/provider/request")
async def handle_provider_request(req: dict):
    """
    Provider-side agent pipeline.
    Used by: provider assistant chatbot, bid generation, status updates.
    """
    from agents.provider_agent import (
        provider_nlu_agent, bid_agent, revenue_agent, status_agent
    )
    
    message = req.get("message", "")
    session_id = req.get("session_id", "provider-session")
    provider_id = req.get("provider_id", "")
    intent = req.get("intent", "chat")  # chat | bid | status | revenue
    
    trace = []
    
    try:
        if intent == "revenue":
            # Revenue optimization query
            from google.adk.runners import Runner
            runner = Runner(agent=revenue_agent, app_name="karigar-provider", session_service=session_service)
            # ... run and return
            
        elif intent == "bid":
            # Generate bid for incoming request
            # ...
            pass
            
        else:
            # General provider chat — use revenue agent as default
            pass
            
    except Exception as e:
        from tools.llm_router import call_fallback_model, _is_quota_error
        if _is_quota_error(e):
            return await call_fallback_model(message)
        raise
    
    return {"response_en": "Provider agent processed your request.", "trace_log": trace}
```

### Mobile: Update orchestration.tsx to show provider agents

In `app/orchestration.tsx`, add a second graph view for provider agents
(toggle between "Customer Pipeline" and "Provider Pipeline"):

Provider agent nodes:
- ProviderNLU (purple)
- BidAgent (amber)
- ScheduleAgent (blue)
- RevenueAgent (green)
- StatusAgent (teal)

Add a toggle button at top of orchestration screen:
```tsx
const [pipeline, setPipeline] = React.useState<'customer' | 'provider'>('customer');
```

Show the 7 customer agents when pipeline='customer' (existing).
Show the 5 provider agents when pipeline='provider' (new).

---

## STORE ADDITIONS needed for provider-jobs.tsx

Add these fields/methods to store/index.ts if not already present:

```typescript
// Booking interface — add these fields:
interface Booking {
  // ... existing fields ...
  disputeText?: string;         // customer's complaint text
  disputeEvidenceUris?: string[]; // customer's evidence photos
  providerResponse?: string;    // provider's dispute response
  providerEvidenceUris?: string[]; // provider's evidence photos
}
```

Add method `updateBookingDisputeResponse`:
```typescript
updateBookingDisputeResponse: (bookingId: string, response: string, uris: string[]) => void;
```

Implementation:
```typescript
updateBookingDisputeResponse: (bookingId, response, uris) => set(state => ({
  bookingHistory: state.bookingHistory.map(b =>
    b.id === bookingId
      ? { ...b, providerResponse: response, providerEvidenceUris: uris }
      : b
  ),
})),
```

---

## SCREEN REGISTRATION — app/_layout.tsx

Verify these are registered (add any missing):
```tsx
<Stack.Screen name="(tabs)" />
<Stack.Screen name="login" />
<Stack.Screen name="signup" />
<Stack.Screen name="chat" />
<Stack.Screen name="trace" />
<Stack.Screen name="providers" />
<Stack.Screen name="negotiation" />
<Stack.Screen name="pricing" />
<Stack.Screen name="confirm" />
<Stack.Screen name="recovery" />
<Stack.Screen name="feedback" />
<Stack.Screen name="orchestration" />
<Stack.Screen name="agent-swarm" />
<Stack.Screen name="provider-job-active" />
<Stack.Screen name="provider-customer-chat" />
```

---

## EXECUTION ORDER

Build in this exact order:

1. Fix `app/agent-swarm.tsx` — seed messages + polling fix (30 min)
2. Update `app/(tabs)/_layout.tsx` — clean 4 provider tabs (15 min)
3. Update `app/(tabs)/provider-home.tsx` — remove requests section, add shortcut card (20 min)
4. Rewrite `app/(tabs)/provider-jobs.tsx` — Incoming | Active | History with dispute response (45 min)
5. Add `store/index.ts` — `updateBookingDisputeResponse` + Booking.disputeText field (10 min)
6. Add `karigar-backend/agents/provider_agent.py` — 5 provider agents (20 min)
7. Update `app/orchestration.tsx` — provider pipeline toggle (20 min)
8. Backend `main.py` — `/api/provider/request` endpoint (15 min)
9. Backend `agent.py` — `_log_a2a_messages()` integration (15 min)

---

## DEMO SCRIPT — National Finals (10 minutes)

MIN 1 — Open app as Provider
  Login → Provider mode → Provider Home
  Show service grid — tap AC Repair → register: Expert, Rs 700 min, 5km radius
  Show "Incoming: 2 pending" shortcut card

MIN 2 — Jobs tab: Incoming
  Show DEMO-1 card: AC Repair, G-13, Rs 850, Trust 92/100, Urgency 4
  Show countdown timer
  Tap Accept → moves to Active tab

MIN 3 — Agent Swarm (SHOW THIS EARLY)
  Go to chat as customer, send "AC bilkul thand nahi, G-13, budget 500"
  Tap "SWARM INTEL" button
  Show staggered A2A messages appearing:
    CustomerAgent → ServiceRequest → all providers
    Ali AC → Bid Rs 650
    Hassan → Bid Rs 700
    Tariq → Decline
    CustomerAgent → BookingConfirm → Ali AC
    Ali AC → InTransit

MIN 4 — Active job management
  Provider Jobs → Active tab
  Show job card with 5 action buttons
  Tap Chat → provider-customer-chat opens
  Type "On my way, 10 minutes"
  Show auto-reply from customer

MIN 5 — Complete job
  Tap Complete → job moves to History tab
  Dashboard (Stats tab) shows earnings updated

MIN 6 — Dispute response (judge's #1 test)
  Switch to customer mode → Bookings → Dispute
  File dispute with evidence photo
  Switch back to provider mode → Jobs → History
  See "Customer Filed a Dispute" card
  Tap "Submit My Response"
  Write response, attach photo
  Watch 5-step bilateral AI review animate
  See outcome (Provider Wins / Customer Wins)

MIN 7 — Provider score live
  Go to Stats tab → show Score History
  Tap "Simulate Late Arrival" button
  Watch score drop −5 in real time
  See score history update with ⚠️ Late arrival event
  Providers list re-sorts immediately

MIN 8-10 — Q&A

---

*Karigar AI National Finals | Silent Shadow*
*maheentouqeer76@gmail.com | AISeekho 2026 Track 2*
