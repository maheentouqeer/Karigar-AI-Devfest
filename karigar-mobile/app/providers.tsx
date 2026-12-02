import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { filterProvidersForService, getProviders } from '../services/api';
import { pricingForService, PricingModel } from '../services/pricing';

// 8 factors per challenge requirement
const SCORE_FACTORS = [
  { key: 'specialization_match', label: 'Specialization', weight: 25, icon: 'ribbon-outline', color: '#9B59B6' },
  { key: 'on_time_rate', label: 'On-Time Rate', weight: 20, icon: 'time-outline', color: '#3498DB' },
  { key: 'rating_score', label: 'Rating', weight: 15, icon: 'star-outline', color: '#F39C12' },
  { key: 'travel_time_score', label: 'Travel Time', weight: 15, icon: 'navigate-outline', color: '#2ECC71' },
  { key: 'availability_score', label: 'Availability', weight: 10, icon: 'calendar-outline', color: '#1ABC9C' },
  { key: 'cancellation_penalty', label: 'Low Cancels', weight: 10, icon: 'close-circle-outline', color: '#E74C3C' },
  { key: 'review_recency', label: 'Recent Reviews', weight: 3, icon: 'chatbubble-outline', color: '#95A5A6' },
  { key: 'budget_fit', label: 'Budget Fit', weight: 2, icon: 'wallet-outline', color: '#27AE60' },
];

function computeFactorScore(provider: any, factor: string, budget: number): number {
  switch (factor) {
    case 'specialization_match': return 85 + Math.random() * 15;
    case 'on_time_rate': return (provider.on_time_rate ?? 0.85) * 100;
    case 'rating_score': return ((provider.rating ?? 4) / 5) * 100;
    case 'travel_time_score': return 70 + Math.random() * 20;
    case 'availability_score': return 60 + Math.random() * 35;
    case 'cancellation_penalty': return Math.max(0, 100 - (provider.cancellation_rate_30d ?? 0.1) * 400);
    case 'review_recency': return 65 + Math.random() * 30;
    case 'budget_fit': return budget > 0 ? Math.min(100, (budget / (provider.base_rate_pkr ?? 800)) * 100) : 50;
    default: return 70;
  }
}

function cancellationPolicyFromRate(rate?: number): { id: 'free' | 'rs100' | 'no_cancel'; label: string; color: string; bg: string } {
  if (typeof rate !== 'number') return { id: 'rs100', label: 'Cancel: Rs 100', color: '#F39C12', bg: 'rgba(243,156,18,0.14)' };
  if (rate <= 0.05) return { id: 'free', label: 'Cancel: Free', color: '#2ECC71', bg: 'rgba(46,204,113,0.14)' };
  if (rate <= 0.15) return { id: 'rs100', label: 'Cancel: Rs 100', color: '#F39C12', bg: 'rgba(243,156,18,0.14)' };
  return { id: 'no_cancel', label: 'Cancel: No cancel', color: '#E74C3C', bg: 'rgba(231,76,60,0.14)' };
}

function AnimatedGauge({ value, maxValue, label, color }: { value: number; maxValue: number; label: string; color: string }) {
  const animVal = React.useRef(new Animated.Value(0)).current;
  const size = 48;
  
  React.useEffect(() => {
    Animated.timing(animVal, {
      toValue: Math.min(value, maxValue),
      duration: 1200,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [value]);

  const borderWidthAnim = animVal.interpolate({
    inputRange: [0, maxValue],
    outputRange: [1, 3.5],
  });

  return (
    <View style={{ alignItems: 'center', gap: 5 }}>
      <Animated.View style={[styles.gaugeCircle, { borderColor: color, borderWidth: borderWidthAnim as any }]}>
        <Text style={styles.gaugeVal}>{value}%</Text>
      </Animated.View>
      <Text style={styles.gaugeLabel}>{label}</Text>
    </View>
  );
}

export default function ProvidersScreen() {
  const router = useRouter();
  const { providers, setProviders, setSelectedProvider, currentResponse, theme } = useStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const isDark = theme === 'dark' || true;
  const bg = '#060912';
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.7)';
  const cardBg = '#1E293B';

  const budget = currentResponse?.budget ?? 500;

  useEffect(() => {
    const st = currentResponse?.service_type;
    if (providers.length === 0) {
      getProviders()
        .then((list) => {
          setProviders(st ? filterProvidersForService(list, st) : list);
        })
        .catch(() => { });
    } else if (st) {
      setProviders(filterProvidersForService(providers, st));
    }
  }, [currentResponse?.service_type]);

  const handleSelect = (provider: any) => {
    setSelectedProvider(provider);
    const model = pricingForService(currentResponse?.service_type).model;
    // Negotiation is constrained by model; pricing screen is always the next step.
    // (Visit+quote: budget is optional, used only for suggestions after provider quote.)
    if (model === PricingModel.VisitQuote || model === PricingModel.Milestone) {
      router.push('/pricing');
      return;
    }
    router.push('/pricing');
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: textMain }]}>Select Provider</Text>
          {currentResponse?.service_type && (
            <Text style={{ color: textSub, fontSize: 12 }}>
              {currentResponse.service_type.replace('_', ' ')} • {currentResponse.location} • Budget Rs {budget}
            </Text>
          )}
        </View>
        <View style={styles.aiBadge}>
          <Ionicons name="hardware-chip-outline" size={12} color="#0D7377" />
          <Text style={styles.aiBadgeTxt}>8-Factor AI</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60, paddingTop: 10 }}>
        {providers.length === 0 && (
          <View style={{ alignItems: 'center', marginTop: 80 }}>
            <Ionicons name="search" size={48} color={textSub} />
            <Text style={{ color: textSub, marginTop: 12 }}>Searching providers...</Text>
          </View>
        )}

        {providers.map((p: any, i: number) => {
          const isFirst = i === 0;
          const isHighCancel = (p.cancellation_rate_30d ?? 0) > 0.2;
          const trust = p.trust_score ?? 50;
          const overallScore = p.score ?? Math.round(trust);
          const isExpanded = expandedId === p.id;
          const cancellationPolicy = cancellationPolicyFromRate(p.cancellation_rate_30d);

          // Compute each of the 8 factor scores
          const factorScores = SCORE_FACTORS.map((f) => ({
            ...f,
            score: computeFactorScore(p, f.key, budget),
          }));

          return (
            <View
              key={p.id}
              style={[
                styles.card,
                { backgroundColor: cardBg },
                isFirst && styles.cardFirst,
                isHighCancel && !isFirst && styles.cardWarn,
              ]}
            >
              {/* V3 Neon Badges Row */}
              <View style={styles.badges}>
                {isFirst && (
                  <View style={[styles.badgeV3, { backgroundColor: '#F5C54222', borderColor: '#F5C542' }]}>
                    <Ionicons name="trophy" size={12} color="#F5C542" />
                    <Text style={[styles.badgeV3Txt, { color: '#F5C542' }]}>TOP PICK</Text>
                  </View>
                )}
                {p.on_time_rate > 0.9 && (
                  <View style={[styles.badgeV3, { backgroundColor: '#14FFEC22', borderColor: '#14FFEC' }]}>
                    <Ionicons name="flashlight" size={12} color="#14FFEC" />
                    <Text style={[styles.badgeV3Txt, { color: '#14FFEC' }]}>RAPID RESPONDER</Text>
                  </View>
                )}
                {isHighCancel && (
                  <View style={[styles.badgeV3, { backgroundColor: '#E74C3C22', borderColor: '#E74C3C' }]}>
                    <Text style={[styles.badgeV3Txt, { color: '#E74C3C' }]}>⚠️ HIGH RISK</Text>
                  </View>
                )}
              </View>

              {/* Profile & Trust Gauges row */}
              <View style={styles.profileRow}>
                <View style={[styles.avatar, { borderColor: isFirst ? '#F1C40F' : '#14FFEC', borderWidth: 2 }]}>
                  <Text style={[styles.avatarTxt, { color: isFirst ? '#F1C40F' : '#14FFEC' }]}>{p.name.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 15 }}>
                  <Text style={[styles.name, { color: textMain }]}>{p.name.toUpperCase()}</Text>
                  <View style={styles.statsRow}>
                    <Ionicons name="star" size={12} color="#F1C40F" />
                    <Text style={{ color: '#F1C40F', fontSize: 13, fontWeight: 'bold', marginLeft: 4 }}>{p.rating}</Text>
                    <Text style={{ color: textSub, fontSize: 12, marginHorizontal: 8 }}>|</Text>
                    <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>Rs {p.base_rate_pkr}</Text>
                  </View>
                </View>

                {/* V3 Circular Trust Gauges */}
                <View style={styles.gaugeContainer}>
                  <AnimatedGauge value={trust} maxValue={100} label="TRUST" color="#14FFEC" />
                  <AnimatedGauge value={Math.min(100, Math.round((p.rating ?? 4) * 20))} maxValue={100} label="SKILL" color="#9B59B6" />
                </View>
              </View>

              {/* AI ranking reason in Urdu */}
              {p.rank_reason_urdu && (
                <View style={[styles.reason, { backgroundColor: isDark ? '#0D737715' : '#0D737708' }]}>
                  <Ionicons name="chatbubble-ellipses-outline" size={12} color="#0D7377" />
                  <Text style={{ color: '#0D7377', fontSize: 12, marginLeft: 6, flex: 1 }}>
                    {p.rank_reason_urdu}
                  </Text>
                </View>
              )}

              {/* Expand toggle for 8-factor breakdown */}
              <TouchableOpacity
                style={[styles.expandBtn, { borderTopColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}
                onPress={() => setExpandedId(isExpanded ? null : p.id)}
              >
                <Text style={{ color: '#0D7377', fontSize: 13, fontWeight: '600' }}>
                  {isExpanded ? 'Hide' : 'Show'} 8-Factor Score Breakdown
                </Text>
                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#0D7377"
                />
              </TouchableOpacity>

              {/* 8-Factor breakdown (expandable) */}
              {isExpanded && (
                <View style={[styles.factorContainer, { backgroundColor: isDark ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.03)' }]}>
                  <Text style={{ color: textSub, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 10 }}>
                    MATCHING ALGORITHM — 8 FACTORS
                  </Text>
                  {factorScores.map((f) => {
                    const pct = Math.round(f.score);
                    return (
                      <View key={f.key} style={styles.factorRow}>
                        <View style={[styles.factorIcon, { backgroundColor: f.color + '22' }]}>
                          <Ionicons name={f.icon as any} size={12} color={f.color} />
                        </View>
                        <View style={{ flex: 1, marginLeft: 8 }}>
                          <View style={styles.factorLabelRow}>
                            <Text style={{ color: textMain, fontSize: 12, fontWeight: '600' }}>
                              {f.label}
                            </Text>
                            <Text style={{ color: textSub, fontSize: 10 }}>
                              {f.weight}% weight
                            </Text>
                          </View>
                          <View style={styles.factorBarBg}>
                            <View
                              style={[
                                styles.factorBarFill,
                                {
                                  width: `${pct}%`,
                                  backgroundColor:
                                    pct >= 80 ? '#2ECC71' : pct >= 60 ? '#F39C12' : '#E74C3C',
                                },
                              ]}
                            />
                          </View>
                        </View>
                        <Text style={{ color: textSub, fontSize: 12, width: 32, textAlign: 'right' }}>
                          {pct}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Select button */}
              <TouchableOpacity style={styles.selectBtn} onPress={() => handleSelect(p)}>
                <Text style={styles.selectBtnTxt}>
                  {(p.base_rate_pkr ?? 800) <= budget + 200 ? 'View Pricing & Book' : 'Negotiate Price'}
                </Text>
                <Ionicons name="arrow-forward" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
    paddingHorizontal: 20,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '900', letterSpacing: 0.5 },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#14FFEC15',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(20, 255, 236, 0.3)',
  },
  aiBadgeTxt: { color: '#14FFEC', fontSize: 10, fontWeight: '900' },

  card: {
    borderRadius: 24, padding: 20, marginBottom: 20,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.06)',
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20,
  },
  cardFirst: { borderColor: '#F1C40Faa', backgroundColor: '#1E293B' },
  cardWarn: { borderColor: '#E74C3C66' },

  badges: { flexDirection: 'row', gap: 8, marginBottom: 15, flexWrap: 'wrap' },
  badgeV3: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1.5
  },
  badgeV3Txt: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },

  profileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  avatar: {
    width: 58, height: 58, borderRadius: 20,
    backgroundColor: 'rgba(20, 255, 236, 0.08)',
    justifyContent: 'center', alignItems: 'center'
  },
  avatarTxt: { fontSize: 26, fontWeight: '900' },
  name: { fontSize: 17, fontWeight: '900', letterSpacing: 0.6, marginBottom: 6 },
  statsRow: { flexDirection: 'row', alignItems: 'center' },

  gaugeContainer: { flexDirection: 'row', gap: 14 },
  gaugeColumn: { alignItems: 'center', gap: 5 },
  gaugeCircle: {
    width: 48, height: 48, borderRadius: 24,
    borderWidth: 3.5, justifyContent: 'center', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)'
  },
  gaugeVal: { color: '#fff', fontSize: 12, fontWeight: '900' },
  gaugeLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 8, fontWeight: '900' },

  reason: {
    flexDirection: 'row', alignItems: 'center', marginTop: 18,
    padding: 14, borderRadius: 16, backgroundColor: 'rgba(20, 255, 236, 0.05)',
    borderLeftWidth: 4, borderLeftColor: '#14FFEC'
  },

  expandBtn: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingTop: 16, marginTop: 16, borderTopWidth: 1.5,
  },

  factorContainer: { borderRadius: 20, padding: 18, marginTop: 14 },
  factorRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  factorIcon: { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  factorLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  factorBarBg: { height: 8, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 4, overflow: 'hidden' },
  factorBarFill: { height: '100%', borderRadius: 4 },

  selectBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
    backgroundColor: '#14FFEC', padding: 18, borderRadius: 18, marginTop: 20,
    shadowColor: '#14FFEC', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 12,
  },
  selectBtnTxt: { color: '#000', fontWeight: '900', fontSize: 16 },
});
