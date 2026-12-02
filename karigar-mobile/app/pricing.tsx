import React, { useMemo, useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { getProviderSlots } from '../services/api';
import { scheduleLocalNotification } from '../services/pushNotifications';
import {
  clampInt,
  platformFeePkr,
  pricingForService,
  PricingModel,
} from '../services/pricing';

type PricingLine = {
  label: string;
  amount: number;
  color: string;
  icon: string;
  note: string;
  isDiscount?: boolean;
};

export default function PricingScreen() {
  const router = useRouter();
  const { selectedProvider, currentResponse, theme, setPreferredSlot, setCurrentBooking, preferredSlot, notificationsEnabled } = useStore();
  const [revealed, setRevealed] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(preferredSlot || 'ASAP');
  const [timeSlots, setTimeSlots] = useState<string[]>(['ASAP', 'Today 4:00 PM', 'Today 6:00 PM', 'Tomorrow Morning']);
  const fadeAnims = useRef(Array.from({ length: 6 }, () => new Animated.Value(0))).current;

  const serviceTypeId = currentResponse?.service_type || selectedProvider?.service_types?.[0] || '';
  const pricing = useMemo(() => pricingForService(serviceTypeId), [serviceTypeId]);
  const model = pricing.model;

  useEffect(() => {
    const pid = selectedProvider?.id;
    if (!pid) return;
    const today = new Date().toISOString().slice(0, 10);
    getProviderSlots(pid, today).then((data) => {
      const slots = (data.slots || [])
        .filter((s: { available?: boolean }) => s.available !== false)
        .map((s: { time: string }) => s.time);
      if (slots.length) setTimeSlots(slots);
    });
  }, [selectedProvider?.id]);

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#fff';

  const urgency = currentResponse?.urgency ?? 3;
  const budget = currentResponse?.budget ?? undefined;
  const baseRate = selectedProvider?.base_rate_pkr ?? selectedProvider?.baseRate ?? 700;
  const providerName = selectedProvider?.name ?? 'Provider';
  const serviceType = currentResponse?.service_type?.replace('_', ' ') ?? 'Service';
  const location = currentResponse?.location ?? 'Location';
  const providerCancelRate = selectedProvider?.cancellation_rate_30d;
  const cancellationPolicy: 'free' | 'rs100' | 'no_cancel' =
    typeof providerCancelRate === 'number'
      ? providerCancelRate <= 0.05
        ? 'free'
        : providerCancelRate <= 0.15
          ? 'rs100'
          : 'no_cancel'
      : 'rs100';
  const cancellationLabel =
    cancellationPolicy === 'free'
      ? 'Free cancellation'
      : cancellationPolicy === 'rs100'
        ? 'Rs 100 cancellation fee'
        : 'No cancellation after confirm';

  // ── Model inputs ─────────────────────────────────────────────────────────
  const [fixedUnits, setFixedUnits] = useState(2);
  const [hourlyHours, setHourlyHours] = useState(2);
  const [sessionsPerWeek, setSessionsPerWeek] = useState(3);
  const [problemCategoryId, setProblemCategoryId] = useState<string>('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [milestoneNote, setMilestoneNote] = useState('');

  useEffect(() => {
    if (model === PricingModel.Fixed && 'fixed' in pricing) {
      setFixedUnits(pricing.fixed.defaultUnits);
    }
    if (model === PricingModel.Hourly && 'hourly' in pricing) {
      setHourlyHours(pricing.hourly.defaultHours);
      setSessionsPerWeek(pricing.hourly.suggestedSessionsPerWeek[0] || 3);
    }
    if (model === PricingModel.VisitQuote && 'visitQuote' in pricing) {
      setProblemCategoryId(pricing.visitQuote.problemCategories[0]?.id || 'other');
    }
    if (model === PricingModel.Milestone && 'milestone' in pricing) {
      setSelectedPackageId(pricing.milestone.packages?.[0]?.id || '');
    }
  }, [model, pricing]);

  const scopeCreepRule =
    'Scope creep protection: Any additional work (extra parts/rooms/tasks) must be requested in-app and approved by the customer before it starts.';

  // ── Price computation (customer pays provider amount + 9% platform fee) ──
  // ── Price computation (customer pays provider amount + 9% platform fee) ──
  const computed = useMemo(() => {
    // ── Transparency logic: Surcharges ──
    const isPeakHour = selectedSlot.includes('6:00 PM') || selectedSlot.includes('8:00 PM') || selectedSlot.includes('10:00 PM');
    const homeServices = ['beautician', 'home_cleaning', 'cook', 'tailor', 'security', 'gardener', 'painter', 'carpenter', 'electrical', 'plumbing', 'AC_repair', 'mechanic'];
    const hasTravelFee = homeServices.includes(serviceTypeId);
    const travelFee = hasTravelFee ? 200 : 0;

    if (model === PricingModel.VisitQuote && 'visitQuote' in pricing) {
      const visitCharge = pricing.visitQuote.visitChargePkr;
      const peakSurcharge = isPeakHour ? Math.round(visitCharge * 0.15) : 0;
      const payNow = visitCharge + peakSurcharge;

      return {
        modelLabel: 'Visit Charge + Post-Inspection Quote',
        payNowProviderPkr: payNow,
        platformFee: 0,
        payNowTotal: payNow,
        lines: [
          {
            label: 'Visit charge (Base)',
            amount: visitCharge,
            color: '#9B59B6',
            icon: 'car-outline',
            note: 'Standard fee for travel & diagnostics.',
          },
          {
            label: 'Peak hour surcharge',
            amount: peakSurcharge,
            color: '#F39C12',
            icon: 'time-outline',
            note: '15% added for high-demand evening slot.',
          },
          {
            label: 'Platform fee (9%)',
            amount: 0,
            color: '#95A5A6',
            icon: 'receipt-outline',
            note: 'Fee applied ONLY on the final job quote, not the visit charge.',
          },
        ] as PricingLine[],
        meta: { payNowProviderPkr: payNow },
      };
    }

    if (model === PricingModel.Hourly && 'hourly' in pricing) {
      const hours = clampInt(hourlyHours, pricing.hourly.minHours || 1, pricing.hourly.maxHours || 24);
      const isTutoring = serviceTypeId === 'tutoring';
      
      const sessionBase = Math.round(baseRate * hours);
      const peakSurcharge = isPeakHour ? Math.round(sessionBase * 0.15) : 0;
      const providerSubtotal = sessionBase + peakSurcharge + travelFee;
      const fee = platformFeePkr(providerSubtotal);
      
      const weeklyTotal = providerSubtotal * sessionsPerWeek;
      
      return {
        modelLabel: isTutoring ? 'Recurring Academic Tutoring' : 'Hourly Rate',
        payNowProviderPkr: providerSubtotal,
        platformFee: fee,
        payNowTotal: providerSubtotal + fee,
        lines: [
          {
            label: `Base rate (${hours}h)`,
            amount: sessionBase,
            color: '#0D7377',
            icon: isTutoring ? 'school-outline' : 'time-outline',
            note: `${providerName}'s per-session base rate.`,
          },
          ...(peakSurcharge > 0 ? [{
            label: 'Peak time surcharge',
            amount: peakSurcharge,
            color: '#F39C12',
            icon: 'flash-outline',
            note: 'Demand-based pricing for evening sessions.',
          }] : []),
          ...(travelFee > 0 ? [{
            label: 'Travel & Equipment',
            amount: travelFee,
            color: '#34495E',
            icon: 'bicycle-outline',
            note: 'Fixed fuel and gear transport fee.',
          }] : []),
          {
            label: `Weekly (${sessionsPerWeek} sessions)`,
            amount: weeklyTotal,
            color: '#3498DB',
            icon: 'stats-chart-outline',
            note: `Total estimate for ${sessionsPerWeek} classes/week.`,
            isEstimate: true,
          },
          {
            label: 'Platform fee (9%)',
            amount: fee,
            color: '#95A5A6',
            icon: 'receipt-outline',
            note: 'Service protection & support fee.',
          },
        ] as PricingLine[],
        meta: { hours, sessionsPerWeek, weeklyTotal },
      };
    }

    if (model === PricingModel.Milestone && 'milestone' in pricing) {
      const pkg = pricing.milestone.packages?.find((p) => p.id === selectedPackageId) || pricing.milestone.packages?.[0];
      const milestones = pkg?.milestones?.length
        ? pkg.milestones
        : [{ title: 'Milestone 1', amountPkr: pkg?.pricePkr || Math.round(baseRate * 5) }];
      const first = milestones[0];
      const providerNow = Math.max(0, Math.round(first.amountPkr));
      const fee = platformFeePkr(providerNow);
      return {
        modelLabel: 'Milestone-Based Project',
        payNowProviderPkr: providerNow,
        platformFee: fee,
        payNowTotal: providerNow + fee,
        lines: [
          {
            label: pkg?.title || 'Package',
            amount: pkg?.pricePkr || 0,
            color: '#8E44AD',
            icon: 'cube-outline',
            note: 'Total project value.',
          },
          {
            label: 'Deposit (Milestone 1)',
            amount: providerNow,
            color: '#2ECC71',
            icon: 'lock-closed-outline',
            note: `First milestone: ${first.title}.`,
          },
          {
            label: 'Platform fee (9%)',
            amount: fee,
            color: '#3498DB',
            icon: 'receipt-outline',
            note: 'Protection & escrow fee.',
          },
        ] as PricingLine[],
        meta: { pkg, milestones },
      };
    }

    // Fixed by default
    const fixedCfg = 'fixed' in pricing ? pricing.fixed : { unitLabel: 'unit', perUnit: true, defaultUnits: 1 };
    const units = clampInt(fixedUnits, fixedCfg.minUnits || 1, fixedCfg.maxUnits || 999);
    const sessionBase = Math.round(baseRate * units);
    const peakSurcharge = isPeakHour ? Math.round(sessionBase * 0.15) : 0;
    const providerSubtotal = sessionBase + peakSurcharge + travelFee;
    const fee = platformFeePkr(providerSubtotal);
    
    return {
      modelLabel: 'Fixed Price (Direct Book)',
      payNowProviderPkr: providerSubtotal,
      platformFee: fee,
      payNowTotal: providerSubtotal + fee,
      lines: [
        {
          label: `Base (${units} ${fixedCfg.unitLabel}${units > 1 ? 's' : ''})`,
          amount: sessionBase,
          color: '#0D7377',
          icon: 'pricetag-outline',
          note: `Base rate for requested items/units.`,
        },
        ...(peakSurcharge > 0 ? [{
          label: 'Peak time surcharge',
          amount: peakSurcharge,
          color: '#F39C12',
          icon: 'flash-outline',
          note: 'Evening demand surcharge applied.',
        }] : []),
        ...(travelFee > 0 ? [{
          label: 'Travel & Setup',
          amount: travelFee,
          color: '#34495E',
          icon: 'bicycle-outline',
          note: 'Fixed travel cost for provider.',
        }] : []),
        {
          label: 'Platform fee (9%)',
          amount: fee,
          color: '#3498DB',
          icon: 'receipt-outline',
          note: 'Service protection & support fee.',
        },
      ] as PricingLine[],
      meta: { units, unitLabel: fixedCfg.unitLabel },
    };
  }, [
    baseRate,
    fixedUnits,
    hourlyHours,
    model,
    pricing,
    providerName,
    selectedPackageId,
    sessionsPerWeek,
    selectedSlot,
    serviceTypeId
  ]);

  const agreedPrice = computed.payNowProviderPkr;
  const platformFee = computed.platformFee;
  const totalNow = computed.payNowTotal;
  const lines = computed.lines;
  const modelLabel = computed.modelLabel;

  // Animate lines appearing one by one with stagger
  useEffect(() => {
    lines.forEach((_, i) => {
      setTimeout(() => {
        setRevealed(i + 1);
        Animated.timing(fadeAnims[i], {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }).start();
      }, i * 280);
    });
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textMain }]}>Price Breakdown</Text>
        <View style={styles.aiBadge}>
          <Ionicons name="hardware-chip-outline" size={14} color="#0D7377" />
          <Text style={styles.aiBadgeTxt}>{modelLabel}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {/* Provider summary banner */}
        <View style={[styles.providerBanner, { backgroundColor: cardBg }]}>
          <View style={styles.providerAvatar}>
            <Text style={styles.avatarTxt}>{providerName.charAt(0)}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ color: textMain, fontWeight: '700', fontSize: 15 }}>{providerName}</Text>
            <Text style={{ color: textSub, fontSize: 12 }}>{serviceType} • {location}</Text>
          </View>
          <View>
            <Text style={{ color: '#0D7377', fontWeight: '900', fontSize: 22 }}>Rs {totalNow}</Text>
            <Text style={{ color: textSub, fontSize: 11, textAlign: 'right' }}>Pay now</Text>
          </View>
        </View>
        <View style={[styles.priceLockBanner, { backgroundColor: isDark ? 'rgba(46,204,113,0.12)' : 'rgba(46,204,113,0.08)', borderColor: 'rgba(46,204,113,0.25)' }]}>
          <Ionicons name="shield-checkmark-outline" size={18} color="#2ECC71" />
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Text style={{ color: '#2ECC71', fontWeight: '800', fontSize: 13 }}>Before booking</Text>
            <Text style={{ color: textSub, fontSize: 11, marginTop: 2 }}>{scopeCreepRule}</Text>
          </View>
        </View>
        <View style={[styles.priceLockBanner, { backgroundColor: isDark ? 'rgba(243,156,18,0.2)' : 'rgba(243,156,18,0.1)', borderColor: 'rgba(243,156,18,0.4)' }]}>
          <Ionicons name="document-text-outline" size={18} color="#F39C12" />
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Text style={{ color: '#F39C12', fontWeight: '800', fontSize: 13 }}>Cancellation policy</Text>
            <Text style={{ color: textSub, fontSize: 11, marginTop: 2 }}>{cancellationLabel}</Text>
          </View>
        </View>

        {/* Model inputs */}
        {model === PricingModel.Fixed && (
          <View style={[styles.card, { backgroundColor: cardBg, padding: 14 }]}>
            <Text style={[styles.sectionLabel, { color: textSub, marginBottom: 8 }]}>UNITS</Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <TouchableOpacity
                style={[styles.slotChip, { paddingVertical: 10, paddingHorizontal: 14 }]}
                onPress={() => setFixedUnits((u) => Math.max(1, u - 1))}
              >
                <Text style={{ color: textMain, fontWeight: '900' }}>−</Text>
              </TouchableOpacity>
              <Text style={{ color: textMain, fontSize: 16, fontWeight: '900' }}>{fixedUnits}</Text>
              <TouchableOpacity
                style={[styles.slotChip, { paddingVertical: 10, paddingHorizontal: 14 }]}
                onPress={() => setFixedUnits((u) => u + 1)}
              >
                <Text style={{ color: textMain, fontWeight: '900' }}>+</Text>
              </TouchableOpacity>
              <Text style={{ color: textSub, fontSize: 12, flex: 1 }}>
                Select units. If your budget is low, we’ll suggest reducing scope rather than heavy negotiation.
              </Text>
            </View>
          </View>
        )}

        {model === PricingModel.Hourly && 'hourly' in pricing && (
          <View style={[styles.card, { backgroundColor: cardBg, padding: 14 }]}>
            <Text style={[styles.sectionLabel, { color: textSub, marginBottom: 8 }]}>HOURS & FREQUENCY</Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Text style={{ color: textSub, fontSize: 12, width: 110 }}>Hours</Text>
              <TouchableOpacity style={[styles.slotChip, { paddingVertical: 10, paddingHorizontal: 14 }]} onPress={() => setHourlyHours((h) => Math.max(1, h - 1))}>
                <Text style={{ color: textMain, fontWeight: '900' }}>−</Text>
              </TouchableOpacity>
              <Text style={{ color: textMain, fontWeight: '900' }}>{hourlyHours}</Text>
              <TouchableOpacity style={[styles.slotChip, { paddingVertical: 10, paddingHorizontal: 14 }]} onPress={() => setHourlyHours((h) => h + 1)}>
                <Text style={{ color: textMain, fontWeight: '900' }}>+</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 10 }}>
              <Text style={{ color: textSub, fontSize: 12, width: 110 }}>Sessions/week</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {pricing.hourly.suggestedSessionsPerWeek.map((n) => (
                  <TouchableOpacity
                    key={n}
                    style={[styles.slotChip, sessionsPerWeek === n && { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                    onPress={() => setSessionsPerWeek(n)}
                  >
                    <Text style={{ color: sessionsPerWeek === n ? '#fff' : textSub, fontSize: 12, fontWeight: '700' }}>{n}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <Text style={{ color: textSub, fontSize: 11, marginTop: 10 }}>
              Estimates: weekly Rs {totalNow * sessionsPerWeek} • monthly (4w) Rs {totalNow * sessionsPerWeek * 4}
            </Text>
          </View>
        )}

        {model === PricingModel.VisitQuote && 'visitQuote' in pricing && (
          <View style={[styles.card, { backgroundColor: cardBg, padding: 14 }]}>
            <Text style={[styles.sectionLabel, { color: textSub, marginBottom: 8 }]}>PROBLEM CATEGORY</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {pricing.visitQuote.problemCategories.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.slotChip, problemCategoryId === c.id && { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                  onPress={() => setProblemCategoryId(c.id)}
                >
                  <Text style={{ color: problemCategoryId === c.id ? '#fff' : textSub, fontSize: 12, fontWeight: '700' }}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={{ color: '#E74C3C', fontSize: 11, marginTop: 10, fontWeight: '700' }}>
              Final price will be quoted after inspection. Visit charge is non-refundable.
            </Text>
            <Text style={{ color: textSub, fontSize: 11, marginTop: 6 }}>
              Visit charge is waived (deducted) if the approved quote is ≥ Rs {pricing.visitQuote.waiveIfQuoteAbovePkr}.
            </Text>
          </View>
        )}

        {model === PricingModel.Milestone && 'milestone' in pricing && (
          <View style={[styles.card, { backgroundColor: cardBg, padding: 14 }]}>
            <Text style={[styles.sectionLabel, { color: textSub, marginBottom: 8 }]}>PACKAGE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(pricing.milestone.packages || []).map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.slotChip, selectedPackageId === p.id && { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                  onPress={() => setSelectedPackageId(p.id)}
                >
                  <Text style={{ color: selectedPackageId === p.id ? '#fff' : textSub, fontSize: 12, fontWeight: '800' }}>
                    {p.title}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {(() => {
              const pkg = pricing.milestone.packages?.find((p) => p.id === selectedPackageId);
              if (!pkg) return null;
              return (
                <View style={{ marginTop: 10 }}>
                  {pkg.deliverables.map((d) => (
                    <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <Ionicons name="checkmark-circle-outline" size={14} color="#2ECC71" />
                      <Text style={{ color: textSub, fontSize: 12, flex: 1 }}>{d}</Text>
                    </View>
                  ))}
                  <TextInput
                    value={milestoneNote}
                    onChangeText={setMilestoneNote}
                    placeholder="Optional: add deliverables / notes"
                    placeholderTextColor={textSub}
                    style={[styles.noteInput, { color: textMain, borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)' }]}
                  />
                </View>
              );
            })()}
          </View>
        )}

        {/* Animated Line-by-Line Breakdown */}
        <Text style={[styles.sectionLabel, { color: textSub }]}>TRANSPARENT BREAKDOWN</Text>
        <View style={[styles.card, { backgroundColor: cardBg }]}>
          {lines.map((line, i) =>
            i < revealed ? (
              <Animated.View
                key={i}
                style={[
                  styles.lineRow,
                  { opacity: fadeAnims[i] },
                  i < lines.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
                  },
                ]}
              >
                <View style={[styles.lineIcon, { backgroundColor: line.color + '22' }]}>
                  <Ionicons name={line.icon as any} size={16} color={line.color} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ color: textMain, fontWeight: '600', fontSize: 14 }}>{line.label}</Text>
                  <Text style={{ color: textSub, fontSize: 11, marginTop: 2 }}>{line.note}</Text>
                </View>
                <Text
                  style={[
                    styles.lineAmt,
                    { color: line.isDiscount ? '#2ECC71' : line.amount === 0 ? textSub : textMain },
                  ]}
                >
                  {line.isDiscount ? '−' : line.amount === 0 ? '' : '+'}
                  Rs {Math.abs(line.amount)}
                  {line.isEstimate && (
                    <Text style={{ fontSize: 9, color: textSub }}>\n(Estimate)</Text>
                  )}
                </Text>
              </Animated.View>
            ) : null
          )}
        </View>


        {/* Total Card */}
        {revealed >= lines.length && (
          <View style={[styles.priceLockBanner, { backgroundColor: isDark ? 'rgba(13,115,119,0.2)' : 'rgba(13,115,119,0.1)', borderColor: 'rgba(13,115,119,0.4)' }]}>
            <Ionicons name="lock-closed" size={18} color="#0D7377" />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={{ color: '#0D7377', fontWeight: '800', fontSize: 13 }}>Price locked for 15 minutes</Text>
              <Text style={{ color: textSub, fontSize: 11, marginTop: 2 }}>
                Rs {totalNow} won't change unless you edit scope or time slot.
              </Text>
            </View>
          </View>
        )}

        {revealed >= lines.length && (
          <View style={[styles.totalCard, { backgroundColor: '#0D7377' }]}>
            <View>
              <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Pay now</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={{ color: '#fff', fontSize: 34, fontWeight: '900' }}>Rs {totalNow}</Text>
              </View>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '700' }}>Provider: Rs {agreedPrice} • Platform fee: Rs {platformFee}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
               <View style={{ backgroundColor: 'rgba(255,255,255,0.15)', padding: 6, borderRadius: 8 }}>
                 <Ionicons name="shield-checkmark" size={16} color="#fff" />
               </View>
               <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, marginTop: 4 }}>{model === PricingModel.Milestone ? 'Mock Escrow' : 'Secure payment'}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {revealed >= lines.length && (
        <>
          <Text style={[styles.sectionLabel, { color: textSub, marginTop: 8 }]}>PREFERRED TIME</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {timeSlots.map((slot) => (
              <TouchableOpacity
                key={slot}
                style={[
                  styles.slotChip,
                  selectedSlot === slot && { backgroundColor: '#0D7377', borderColor: '#0D7377' },
                ]}
                onPress={() => setSelectedSlot(slot)}
              >
                <Text style={{ color: selectedSlot === slot ? '#fff' : textSub, fontSize: 13, fontWeight: '600' }}>
                  {slot}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {/* Footer CTA */}
      {revealed >= lines.length && (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: isDark ? '#12121A' : '#fff',
              borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
            },
          ]}
        >
          <TouchableOpacity style={styles.negotiateBtn} onPress={() => router.push('/negotiation')}>
            <Ionicons name="chatbubbles-outline" size={18} color="#0D7377" />
            <Text style={{ color: '#0D7377', fontWeight: 'bold' }}>Negotiate</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={async () => {
              setPreferredSlot(selectedSlot);
              const bookingId = `KAI-${Date.now()}`;
              const base: any = {
                id: bookingId,
                provider_name: providerName,
                service_type: currentResponse?.service_type || serviceTypeId || serviceType,
                location,
                agreed_price: agreedPrice,
                platformFeePkr: platformFee,
                totalCustomerPkr: totalNow,
                urgency,
                status: 'pending_confirm',
                slot_time: selectedSlot,
                cancellationPolicy,
                pricingModel: model,
                customerBudgetPkr: typeof budget === 'number' ? budget : undefined,
              };

              if (model === PricingModel.Fixed) {
                base.fixedUnits = fixedUnits;
                base.fixedUnitLabel = 'fixed' in pricing ? pricing.fixed.unitLabel : 'unit';
              }
              if (model === PricingModel.Hourly) {
                base.hourlyHours = hourlyHours;
                base.hourlySessionsPerWeek = sessionsPerWeek;
              }
              if (model === PricingModel.VisitQuote && 'visitQuote' in pricing) {
                base.visitChargePkr = pricing.visitQuote.visitChargePkr;
                base.visitPaid = true;
                base.problemCategoryId = problemCategoryId;
                base.status = 'visit_paid_pending_inspection';
              }
              if (model === PricingModel.Milestone && 'milestone' in pricing) {
                const pkg = pricing.milestone.packages?.find((p) => p.id === selectedPackageId) || pricing.milestone.packages?.[0];
                const ms = (pkg?.milestones || []).map((m) => ({
                  id: `MS-${Date.now()}-${Math.random().toString(16).slice(2)}`,
                  title: m.title,
                  amountPkr: m.amountPkr,
                  status: 'proposed',
                }));
                base.milestones = ms;
                base.status = 'milestones_proposed';
              }
              setCurrentBooking({
                ...base,
                priceLocked: true,
                priceLockExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
              });
              await scheduleLocalNotification(
                'Price locked',
                `${providerName} — Rs ${totalNow} pay-now locked for 15 min (${selectedSlot}).`,
                { enabled: notificationsEnabled }
              );
              router.push('/confirm');
            }}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>
              Accept & Book — Rs {totalNow}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 15,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 4, marginRight: 12 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold' },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(13,115,119,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  aiBadgeTxt: { color: '#0D7377', fontSize: 11, fontWeight: '700' },
  providerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    marginBottom: 20,
  },
  providerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0D737730',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarTxt: { color: '#0D7377', fontWeight: '800', fontSize: 18 },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 8 },
  card: { borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  lineRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  lineIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lineAmt: { fontSize: 14, fontWeight: '700', minWidth: 68, textAlign: 'right' },
  totalCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    marginBottom: 4,
  },
  fairRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 8 },
  fairLabel: { fontSize: 13, width: 52 },
  barBg: {
    flex: 1,
    height: 8,
    backgroundColor: 'rgba(150,150,150,0.2)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 4 },
  fairPct: { fontSize: 13, width: 36, textAlign: 'right' },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
  },
  altBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    paddingBottom: 34,
    borderTopWidth: 1,
    position: 'absolute',
    bottom: 0,
    width: '100%',
  },
  negotiateBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1.5,
    borderColor: '#0D7377',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    flex: 2,
    backgroundColor: '#0D7377',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  slotChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.35)',
  },
  priceLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
});
