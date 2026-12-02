import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Switch,
  Animated,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  useStore,
  AgentResponse,
  ServiceProfile,
  defaultServiceProfile,
  normalizeServiceProfiles,
  type CancellationPolicyOption,
  type SpecializationLevel,
} from '../../store';
import { detectLanguage, sendRequest } from '../../services/api';
import NetInfo from '@react-native-community/netinfo';

const PROVIDER_DEFAULT_LOC = { lat: 33.6844, lng: 73.0479 };

const SERVICES_15 = [
  { id: 'AC_repair', label: 'AC Repair', icon: 'snow-outline', color: '#3498DB' },
  { id: 'plumbing', label: 'Plumbing', icon: 'water-outline', color: '#34495E' },
  { id: 'electrical', label: 'Electrical', icon: 'flash-outline', color: '#E74C3C' },
  { id: 'tutoring', label: 'Tutoring', icon: 'book-outline', color: '#2ECC71' },
  { id: 'home_cleaning', label: 'Cleaning', icon: 'home-outline', color: '#16A085' },
  { id: 'driver', label: 'Driver', icon: 'car-outline', color: '#F39C12' },
  { id: 'mechanic', label: 'Mechanic', icon: 'build-outline', color: '#7F8C8D' },
  { id: 'carpenter', label: 'Carpenter', icon: 'hammer-outline', color: '#D35400' },
  { id: 'painter', label: 'Painter', icon: 'color-fill-outline', color: '#9B59B6' },
  { id: 'freelancer', label: 'Freelancer', icon: 'laptop-outline', color: '#8E44AD' },
  { id: 'cook', label: 'Cook/Chef', icon: 'restaurant-outline', color: '#C0392B' },
  { id: 'security', label: 'Security', icon: 'shield-checkmark-outline', color: '#2C3E50' },
  { id: 'gardener', label: 'Gardener', icon: 'leaf-outline', color: '#27AE60' },
  { id: 'tailor', label: 'Tailor', icon: 'cut-outline', color: '#E67E22' },
  { id: 'beautician', label: 'Beauty', icon: 'sparkles-outline', color: '#E91E63' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const HOURS = ['Morning', 'Afternoon', 'Evening', 'Night'] as const;
const TRAVEL_CHIPS: Array<{ km: 2 | 5 | 10 | 999; label: string }> = [
  { km: 2, label: '2 km' },
  { km: 5, label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 999, label: 'Anywhere' },
];
const CANCEL_OPTS: Array<{ id: CancellationPolicyOption; label: string }> = [
  { id: 'free', label: 'Free cancel' },
  { id: 'rs100', label: 'Rs 100' },
  { id: 'no_cancel', label: 'No cancel' },
];

function LiveBadge() {
  const pulse = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.35, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={styles.liveRow}>
      <Animated.View style={[styles.liveDot, { transform: [{ scale: pulse }] }]} />
      <Text style={styles.liveTxt}>LIVE</Text>
    </View>
  );
}

function DemandHeatmap({ isDark }: { isDark: boolean }) {
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
  const grid = [
    [0.1, 0.4, 0.9, 0.2, 0.1],
    [0.2, 0.8, 1.0, 0.4, 0.2],
    [0.3, 0.5, 0.7, 0.3, 0.1],
    [0.1, 0.2, 0.4, 0.2, 0.1],
    [0.1, 0.3, 0.5, 0.3, 0.2],
  ];

  return (
    <View style={styles.heatmapContainer}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <Text style={{ color: isDark ? '#fff' : '#111', fontWeight: '700', fontSize: 13 }}>Demand Heatmap (Nearby)</Text>
        <Text style={{ color: '#2ECC71', fontSize: 11, fontWeight: '800' }}>HIGH DEMAND IN G-13</Text>
      </View>
      <View style={styles.heatmapGrid}>
        {grid.map((row, i) => (
          <View key={i} style={styles.heatmapRow}>
            {row.map((val, j) => (
              <View
                key={j}
                style={[
                  styles.heatmapCell,
                  { backgroundColor: `rgba(13, 115, 119, ${val})`, borderColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }
                ]}
              >
                {val > 0.8 && <Ionicons name="flame" size={12} color="#fff" />}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function EarningsForecast({ isDark, score }: { isDark: boolean, score: number }) {
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
  
  const weeklyForecast = 12500 + (score * 50);
  
  return (
    <View style={[styles.forecastCard, { backgroundColor: cardBg }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
        <Ionicons name="trending-up" size={20} color="#2ECC71" />
        <Text style={{ color: textMain, fontWeight: '800', marginLeft: 8 }}>Weekly Earnings Forecast</Text>
      </View>
      <Text style={{ color: '#2ECC71', fontSize: 24, fontWeight: '900' }}>Rs {weeklyForecast.toLocaleString()}</Text>
      <Text style={{ color: textSub, fontSize: 12, marginTop: 4 }}>
        Based on your {score} trust score.
      </Text>
    </View>
  );
}

export default function ProviderHomeScreen() {
  const router = useRouter();
  const {
    theme,
    sessionId,
    userId,
    providerOnline,
    setProviderOnline,
    providerServiceProfiles,
    upsertProviderServiceProfile,
    providerVerified,
    setProviderVerified,
    providerDashboard,
    providerScore,
    providerAvgRatingLocal,
    bookingHistory,
    recomputeProviderDashboard,
    calculateProviderScore,
    providerActiveJob,
    userName,
    providerResponseAvgSec,
    providerIncomingRequests,
  } = useStore();

  const profiles = React.useMemo(() => normalizeServiceProfiles(providerServiceProfiles), [providerServiceProfiles]);

  const isDark = theme === 'dark' || true;
  const bg = '#0A0A0F';
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.6)';
  const cardBg = 'rgba(255,255,255,0.05)';

  const [editOpen, setEditOpen] = React.useState(false);
  const [editSvc, setEditSvc] = React.useState<(typeof SERVICES_15)[number] | null>(null);
  const [draft, setDraft] = React.useState<ServiceProfile | null>(null);

  const [verifyOpen, setVerifyOpen] = React.useState(false);
  const [otp, setOtp] = React.useState('');

  const [assistantInput, setAssistantInput] = React.useState('');
  const [assistantReply, setAssistantReply] = React.useState('Assalam o Alaikum! Rates ya trust score check karein.');
  const [assistantLoading, setAssistantLoading] = React.useState(false);

  const patchDraft = (patch: Partial<ServiceProfile>) => {
    setDraft((prev) => prev ? { ...prev, ...patch } : prev);
  };

  const toggleDay = (day: typeof DAYS[number]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const has = prev.availability.includes(day);
      return {
        ...prev,
        availability: has ? prev.availability.filter(d => d !== day) : [...prev.availability, day],
      };
    });
  };

  const toggleHour = (hour: typeof HOURS[number]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const has = prev.preferredHours.includes(hour);
      return {
        ...prev,
        preferredHours: has ? prev.preferredHours.filter(h => h !== hour) : [...prev.preferredHours, hour],
      };
    });
  };

  const openEditor = (svc: (typeof SERVICES_15)[number]) => {
    const existing = profiles[svc.id] || defaultServiceProfile(svc.id);
    setEditSvc(svc);
    setDraft({ ...existing });
    setEditOpen(true);
  };

  const saveProfile = () => {
    if (draft) upsertProviderServiceProfile(draft);
    setEditOpen(false);
    recomputeProviderDashboard();
  };

  React.useEffect(() => {
    calculateProviderScore();
    recomputeProviderDashboard();
  }, [bookingHistory]);

  const cancelled = bookingHistory.filter((b) => b.status === 'cancelled').length;
  const totalJobs = Math.max(1, bookingHistory.length);
  const cancelRate = cancelled / totalJobs;

  const smartReminders = [];
  if (!providerVerified) {
    smartReminders.push({ id: 'verify', title: 'Identity Verification', desc: 'Verified providers get 3x more bookings.', cta: 'Verify', onPress: () => setVerifyOpen(true) });
  }

  const handleAssistant = async () => {
    if (!assistantInput.trim() || assistantLoading) return;
    setAssistantLoading(true);
    try {
      const res = await sendRequest(assistantInput, sessionId, userId, undefined, { role: 'provider' });
      setAssistantReply(res.response_urdu || res.response_en || 'Consultation complete.');
    } catch (e) {
      setAssistantReply('Connection interrupted.');
    } finally {
      setAssistantLoading(false);
      setAssistantInput('');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 60, paddingBottom: 120 }}>
        
        {/* Header Section */}
        <View style={styles.headerRow}>
          <View>
            <Text style={{ color: textSub, fontWeight: '900', fontSize: 11, letterSpacing: 1 }}>KARIGAR AI V3.0</Text>
            <Text style={{ color: textMain, fontSize: 26, fontWeight: '900', marginTop: 4 }}>
                {userName ? `Hi, ${userName.split(' ')[0]}` : 'Dashboard'}
            </Text>
          </View>
          <View style={[styles.onlinePill, { backgroundColor: providerOnline ? 'rgba(46, 204, 113, 0.1)' : 'rgba(231, 76, 60, 0.1)' }]}>
            <View style={[styles.liveDot, { backgroundColor: providerOnline ? '#2ECC71' : '#E74C3C' }]} />
            <Switch value={providerOnline} onValueChange={setProviderOnline} trackColor={{ false: '#E74C3C', true: '#2ECC71' }} thumbColor="#fff" style={{ marginLeft: 8 }} />
          </View>
        </View>

        {/* Jobs Shortcut */}
        <TouchableOpacity style={styles.jobsShortcut} onPress={() => router.push('/(tabs)/provider-jobs')}>
          <View style={styles.shortcutIconWrap}>
            <Ionicons name="briefcase" size={24} color="#14FFEC" />
            {providerIncomingRequests.length > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{providerIncomingRequests.length}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={styles.shortcutTitle}>Job Hub Portal</Text>
            <Text style={styles.shortcutDesc}>
              {providerIncomingRequests.length > 0
                ? `You have ${providerIncomingRequests.length} new incoming requests`
                : 'Manage your incoming, active and history jobs'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.2)" />
        </TouchableOpacity>

        {/* Stats Row */}
        <View style={styles.statsRow}>
            <View style={styles.statBox}>
                <Text style={styles.statVal}>Rs {Math.round(providerDashboard.todayEarningsPkr)}</Text>
                <Text style={styles.statLabel}>Today's Pay</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={styles.statVal}>{providerScore}</Text>
                <Text style={styles.statLabel}>Trust Rank</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: '#F39C12' }]}>{providerAvgRatingLocal.toFixed(1)} ★</Text>
                <Text style={styles.statLabel}>Rating</Text>
            </View>
            <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: providerVerified ? '#2ECC71' : '#E74C3C' }]}>{providerVerified ? 'VERIFIED' : 'PENDING'}</Text>
                <Text style={styles.statLabel}>Status</Text>
            </View>
        </View>

        {/* Smart Reminders */}
        {smartReminders.map(r => (
           <TouchableOpacity key={r.id} style={styles.reminderCard} onPress={r.onPress}>
              <Ionicons name="bulb" size={20} color="#F39C12" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.reminderTitle}>{r.title}</Text>
                <Text style={styles.reminderDesc}>{r.desc}</Text>
              </View>
              <Text style={styles.reminderCTA}>{r.cta}</Text>
           </TouchableOpacity>
        ))}

        {/* Service Grid Section */}
        <Text style={styles.sectionHeading}>Manage Careers</Text>
        <View style={styles.grid}>
          {SERVICES_15.map((svc) => {
            const isActive = profiles[svc.id]?.isActive;
            return (
              <TouchableOpacity 
                key={svc.id} 
                style={[styles.svcCard, isActive && { borderColor: '#14FFEC', backgroundColor: 'rgba(20, 255, 236, 0.05)' }]} 
                onPress={() => openEditor(svc)}
              >
                <View style={[styles.svcIcon, { backgroundColor: svc.color + '20' }]}>
                  <Ionicons name={svc.icon as any} size={20} color={svc.color} />
                </View>
                <Text style={[styles.svcLabel, isActive && { color: '#fff' }]}>{svc.label}</Text>
                {isActive && (
                  <View style={styles.svcActiveCheck}>
                    <Ionicons name="checkmark-circle" size={16} color="#14FFEC" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Business Intelligence */}
        <DemandHeatmap isDark={isDark} />
        <EarningsForecast isDark={isDark} score={providerScore} />

        {/* AI Assistant Card */}
        <View style={styles.assistantCard}>
            <View style={styles.aiHeader}>
                <View style={styles.aiDot} />
                <Text style={styles.aiTitle}>Assistant Online</Text>
            </View>
            <Text style={styles.aiReply}>{assistantReply}</Text>
            <View style={styles.aiInputRow}>
                <TextInput 
                    style={styles.aiInput} 
                    placeholder="Ask about rates or rank..." 
                    placeholderTextColor="rgba(255,255,255,0.4)" 
                    value={assistantInput}
                    onChangeText={setAssistantInput}
                />
                <TouchableOpacity style={styles.aiSend} onPress={handleAssistant} disabled={assistantLoading}>
                    {assistantLoading ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="send" size={18} color="#fff" />}
                </TouchableOpacity>
            </View>
        </View>

      </ScrollView>

      {/* Editor Modal */}
      <Modal visible={editOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
            <View style={styles.sheetContent}>
                <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>{editSvc?.label} Profile</Text>
                    <TouchableOpacity onPress={() => setEditOpen(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
                </View>
                {draft && <ScrollView style={{ padding: 20 }}>
                     <View style={styles.field}>
                        <Text style={styles.label}>Specialization</Text>
                        <View style={styles.chipRow}>
                            {(['basic', 'intermediate', 'expert'] as SpecializationLevel[]).map(s => (
                                <TouchableOpacity key={s} style={[styles.chip, draft.specialization === s && styles.chipActive]} onPress={() => patchDraft({ specialization: s })}>
                                    <Text style={styles.chipText}>{s}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Years experience</Text>
                        <TextInput style={styles.input} keyboardType="numeric" value={String(draft.yearsExperience)} onChangeText={t => patchDraft({ yearsExperience: parseInt(t) || 0 })} />
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>On-time rate: {draft.onTimeRate}%</Text>
                        <View style={styles.sliderPlaceholder}>
                           <View style={[styles.sliderFill, { width: `${draft.onTimeRate}%` }]} />
                        </View>
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Travel radius</Text>
                        <View style={styles.chipRow}>
                            {TRAVEL_CHIPS.map(c => (
                                <TouchableOpacity key={c.km} style={[styles.chip, draft.travelRadiusKm === c.km && styles.chipActive]} onPress={() => patchDraft({ travelRadiusKm: c.km })}>
                                    <Text style={styles.chipText}>{c.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Availability</Text>
                        <View style={[styles.chipRow, { flexWrap: 'wrap' }]}>
                            {DAYS.map(d => (
                                <TouchableOpacity key={d} style={[styles.chip, { minWidth: 60, marginBottom: 8 }, draft.availability.includes(d) && styles.chipActive]} onPress={() => toggleDay(d)}>
                                    <Text style={styles.chipText}>{d}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Preferred hours</Text>
                        <View style={[styles.chipRow, { flexWrap: 'wrap' }]}>
                            {HOURS.map(h => (
                                <TouchableOpacity key={h} style={[styles.chip, { marginBottom: 8 }, draft.preferredHours.includes(h) && styles.chipActive]} onPress={() => toggleHour(h)}>
                                    <Text style={styles.chipText}>{h}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Minimum budget (Rs)</Text>
                        <TextInput style={styles.input} keyboardType="numeric" value={String(draft.minBudgetPkr)} onChangeText={t => patchDraft({ minBudgetPkr: parseInt(t) || 0 })} />
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Base rate (Rs)</Text>
                        <TextInput style={styles.input} keyboardType="numeric" value={String(draft.baseRatePkr)} onChangeText={t => patchDraft({ baseRatePkr: parseInt(t) || 0 })} />
                     </View>

                     <View style={styles.field}>
                        <Text style={styles.label}>Cancellation policy</Text>
                        <View style={styles.chipRow}>
                            {CANCEL_OPTS.map(o => (
                                <TouchableOpacity key={o.id} style={[styles.chip, draft.cancellationPolicy === o.id && styles.chipActive]} onPress={() => patchDraft({ cancellationPolicy: o.id })}>
                                    <Text style={styles.chipText}>{o.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                     </View>

                     <TouchableOpacity style={styles.saveBtn} onPress={saveProfile}>
                        <Text style={styles.saveBtnText}>{profiles[editSvc?.id!]?.isActive ? 'Update Service' : 'Activate Service'}</Text>
                     </TouchableOpacity>
                     <View style={{ height: 40 }} />
                </ScrollView>}
            </View>
        </View>
      </Modal>

      {/* Verification Modal */}
      <Modal visible={verifyOpen} transparent animationType="fade">
          <View style={styles.modalOverlay}>
              <View style={styles.verifyModal}>
                  <Text style={styles.verifyTitle}>Verify Identity</Text>
                  <Text style={styles.verifyDesc}>Enter the 4-digit code sent to your registered mobile number for Pakistan Finals validation.</Text>
                  <TextInput 
                    style={styles.otpInput} 
                    placeholder="0000" 
                    placeholderTextColor="rgba(255,255,255,0.2)"
                    keyboardType="numeric"
                    maxLength={4}
                    value={otp}
                    onChangeText={setOtp}
                  />
                  <TouchableOpacity style={styles.confirmVerify} onPress={() => {
                        if (otp === '1234') { setProviderVerified(true); setVerifyOpen(false); }
                  }}>
                      <Text style={styles.confirmVerifyText}>Confirm & Verify</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setVerifyOpen(false)}><Text style={{ color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: 15 }}>Close</Text></TouchableOpacity>
              </View>
          </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
  onlinePill: { flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)' },
  liveDot: { width: 8, height: 8, borderRadius: 4, marginLeft: 8 },
  liveRow: { flexDirection: 'row', alignItems: 'center' },
  liveTxt: { color: '#E74C3C', fontWeight: '900', fontSize: 10, marginLeft: 4 },
  jobsShortcut: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 25,
    borderWidth: 1,
    borderColor: 'rgba(20, 255, 236, 0.2)',
  },
  shortcutIconWrap: { width: 50, height: 50, borderRadius: 15, backgroundColor: 'rgba(20, 255, 236, 0.1)', justifyContent: 'center', alignItems: 'center', position: 'relative' },
  badge: { position: 'absolute', top: -5, right: -5, backgroundColor: '#E74C3C', borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#1E293B' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  shortcutTitle: { color: '#fff', fontSize: 16, fontWeight: '900' },
  shortcutDesc: { color: 'rgba(255,255,255,0.5)', fontSize: 12, marginTop: 2 },
  reminderCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F39C1215', padding: 15, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: '#F39C1230' },
  reminderTitle: { color: '#fff', fontSize: 14, fontWeight: '900' },
  reminderDesc: { color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 2 },
  reminderCTA: { color: '#F39C12', fontWeight: '900', fontSize: 12 },
  sectionHeading: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  svcCard: { width: '31%', aspectRatio: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', overflow: 'hidden' },
  svcIcon: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  svcLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '900', textAlign: 'center', paddingHorizontal: 4 },
  svcActiveCheck: { position: 'absolute', top: 10, right: 10 },
  sliderPlaceholder: { height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 3, marginTop: 5, overflow: 'hidden' },
  sliderFill: { height: '100%', backgroundColor: '#0D7377', borderRadius: 3 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 25 },
  statBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', padding: 15, borderRadius: 18, alignItems: 'center' },
  statVal: { color: '#fff', fontSize: 16, fontWeight: '900' },
  statLabel: { color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 4, fontWeight: '900' },
  heatmapContainer: { marginBottom: 25 },
  heatmapGrid: { gap: 4 },
  heatmapRow: { flexDirection: 'row', gap: 4 },
  heatmapCell: { flex: 1, height: 40, borderRadius: 6, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  forecastCard: { backgroundColor: 'rgba(46, 204, 113, 0.05)', padding: 20, borderRadius: 24, marginBottom: 25, borderWidth: 1, borderColor: 'rgba(46, 204, 113, 0.2)' },
  assistantCard: { backgroundColor: '#1E293B', padding: 20, borderRadius: 24, marginBottom: 20 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  aiDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#14FFEC', marginRight: 10 },
  aiTitle: { color: '#14FFEC', fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
  aiReply: { color: '#fff', fontSize: 14, lineHeight: 22, opacity: 0.8 },
  aiInputRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
  aiInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 15, paddingHorizontal: 15, color: '#fff' },
  aiSend: { backgroundColor: '#0D7377', width: 50, height: 50, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheetContent: { backgroundColor: '#0A0A0F', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingBottom: 50 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 25, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  sheetTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  field: { marginBottom: 20 },
  label: { color: 'rgba(255,255,255,0.5)', fontSize: 13, marginBottom: 10, fontWeight: '800' },
  input: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 15, padding: 15, color: '#fff', fontSize: 16, fontWeight: '900' },
  chipRow: { flexDirection: 'row', gap: 10 },
  chip: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.05)' },
  chipActive: { backgroundColor: '#0D7377' },
  chipText: { color: '#fff', fontWeight: '900' },
  saveBtn: { backgroundColor: '#14FFEC', padding: 18, borderRadius: 20, alignItems: 'center', marginTop: 10 },
  saveBtnText: { color: '#000', fontWeight: '900', fontSize: 16 },
  verifyModal: { backgroundColor: '#1E293B', padding: 30, borderRadius: 30, margin: 20 },
  verifyTitle: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  verifyDesc: { color: 'rgba(255,255,255,0.5)', fontSize: 14, textAlign: 'center', marginTop: 10, lineHeight: 20 },
  otpInput: { fontSize: 36, color: '#fff', fontWeight: '900', textAlign: 'center', letterSpacing: 10, marginVertical: 30, backgroundColor: 'rgba(255,255,255,0.05)', padding: 15, borderRadius: 20 },
  confirmVerify: { backgroundColor: '#0D7377', padding: 18, borderRadius: 20, alignItems: 'center' },
  confirmVerifyText: { color: '#fff', fontWeight: '900', fontSize: 16 },
});
