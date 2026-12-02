import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import WhatsAppNotification from '../components/WhatsAppNotification';
import { scheduleLocalNotification } from '../services/pushNotifications';
import { platformFeePkr, PricingModel } from '../services/pricing';

const TIP_OPTIONS = [0, 50, 100, 200];
type PayMethod = 'cash' | 'bank' | 'jazzcash' | 'easypaisa';

const PAY_LABELS: Record<PayMethod, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  cash: { label: 'Cash', icon: 'cash-outline' },
  jazzcash: { label: 'JazzCash', icon: 'phone-portrait-outline' },
  easypaisa: { label: 'EasyPaisa', icon: 'wallet-outline' },
  bank: { label: 'Bank', icon: 'business-outline' },
};

export default function ConfirmScreen() {
  const router = useRouter();
  const {
    currentBooking, selectedProvider, theme, addBooking, notificationsEnabled,
    preferredSlot, recordServiceHistory, addIncomingRequest, userName,
    customerTrustScore, calculateCustomerScore, respondToQuote,
    respondToAdditionalWork, approveMilestone, releaseMilestone,
  } = useStore();

  const [showWaToast, setShowWaToast] = useState(false);
  const [tip, setTip] = useState(0);
  const [customTip, setCustomTip] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>('cash');
  const [confirmed, setConfirmed] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState(false);

  const isDark = theme === 'dark' || true;
  const bg = '#060912';
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.7)';
  const cardBg = '#1E293B';

  const booking = currentBooking || {
    id: `KAI-${Date.now()}`, provider_name: selectedProvider?.name || 'Provider',
    service_type: selectedProvider?.service_types?.[0] || 'Service',
    agreed_price: selectedProvider?.base_rate_pkr ?? 0,
    originalPrice: selectedProvider?.base_rate_pkr ?? 0,
    status: 'confirmed', slot_time: preferredSlot || 'ASAP',
  };

  // ─── PRICE CALCULATION (FIXED) ──────────────────────────────────────────
  // Root cause of Rs 3210 bug: agreed_price(1745) + additionalWork(1200) were
  // being added together, but the display only showed visit(500) + additional(1200),
  // hiding the initial work(1245) component and making the total look wrong.
  //
  // Fix: determine displayed line items FIRST, then calculate total from them.

  const isVQ = booking.pricingModel === PricingModel.VisitQuote || (booking.visitChargePkr ?? 0) > 0;
  const rawAgreed = booking.agreed_price ?? 0;
  const agreedPrice = typeof rawAgreed === 'string'
    ? (parseInt(rawAgreed.replace(/[^0-9]/g, ''), 10) || 0)
    : rawAgreed;
  const visitCharge = isVQ ? (booking.visitChargePkr || 0) : 0;
  const hasAdditionalWorkApproved = booking.additionalWork?.status === 'approved';
  const additionalWorkAmt = hasAdditionalWorkApproved ? (booking.additionalWork?.amountPkr || 0) : 0;
  const hasQuoteApproved = booking.quoteStatus === 'approved' && !!booking.quote;

  // Line items shown on screen — these drive the total, not agreed_price directly
  let lineVisit = 0;
  let lineInitialWork = 0;
  let lineAdditional = 0;
  let lineService = 0; // for non-visit-quote

  if (isVQ) {
    lineVisit = visitCharge;
    if (hasAdditionalWorkApproved) {
      // Show: original agreed price (initial service) + additional work separately
      lineInitialWork = agreedPrice;  // this IS the agreed price incl. visit
      lineAdditional = additionalWorkAmt;
    } else if (hasQuoteApproved) {
      lineInitialWork = booking.quote?.amountPkr || 0;
    } else {
      // Just initial booking — split agreed_price into visit + work for clarity
      lineInitialWork = Math.max(0, agreedPrice - visitCharge);
    }
  } else {
    lineService = agreedPrice;
  }

  // Subtotal = sum of all non-fee line items
  const subtotal = isVQ
    ? (hasAdditionalWorkApproved
      ? lineInitialWork + lineAdditional          // visit charge is inside lineInitialWork for this case
      : lineVisit + lineInitialWork)
    : lineService;

  const platformFeeNow = Math.round(subtotal * 0.09);
  const basePrice = subtotal + platformFeeNow;
  const originalPrice = booking.originalPrice ?? basePrice;
  const discountAmount = booking.discountAmount ?? Math.max(0, originalPrice - basePrice);

  const effectiveTip = useMemo(() => {
    const parsed = parseInt(customTip, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : tip;
  }, [customTip, tip]);

  const grandTotal = useMemo(() => basePrice + effectiveTip, [basePrice, effectiveTip]);

  const quoteCard = useMemo(() => {
    if (!hasQuoteApproved || !booking.quote) return null;
    const waive = Boolean(booking.quote.waiveVisitCharge);
    const visitDeduction = waive ? (booking.visitChargePkr || 0) : 0;
    const providerFinal = Math.max(0, booking.quote.amountPkr - visitDeduction);
    const fee = platformFeePkr(providerFinal);
    return { waive, visitDeduction, providerFinal, fee, totalFinal: providerFinal + fee };
  }, [booking, hasQuoteApproved]);

  useEffect(() => { calculateCustomerScore(); }, []);

  useEffect(() => {
    if (!confirmed || !currentBooking?.id) return;
    const finalSlot = preferredSlot === 'time' ? 'Tomorrow Morning'
      : (currentBooking.slot_time || preferredSlot || 'ASAP').replace(/^(Urgent|Today|Tomorrow|Later):\s*/i, '');

    addBooking({
      ...currentBooking,
      agreed_price: subtotal, // Store BASE price for provider earnings
      total_paid: grandTotal, // Store TOTAL for customer history
      slot_time: finalSlot,
      tipAmount: effectiveTip,
      platformFee: platformFeeNow,
      paymentMethod,
      status: 'confirmed',
    } as any);

    if (currentBooking.service_type) recordServiceHistory(currentBooking.service_type);

    addIncomingRequest({
      id: currentBooking.id,
      service_type: currentBooking.service_type || 'Service',
      location: currentBooking.location || 'Customer Location',
      budget: subtotal, // Provider sees their base earning
      total_customer_pays: grandTotal,
      tip: effectiveTip,
      urgency: currentBooking.urgency ?? 3,
      minutes_ago: 0,
      status: 'pending',
      customerName: userName || 'Customer',
      customerId: currentBooking.id,
      customerTrustScore,
    });

    if (notificationsEnabled) setShowWaToast(true);
    scheduleLocalNotification(
      'Booking Confirmed! ✅',
      `${booking.provider_name} — Rs ${grandTotal} (${booking.slot_time}).`,
      { enabled: notificationsEnabled }
    );
  }, [confirmed]);

  if (!currentBooking && !selectedProvider) {
    return (
      <View style={[styles.container, { backgroundColor: bg, justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Ionicons name="calendar-outline" size={64} color={textSub} />
        <Text style={{ color: textMain, fontSize: 18, fontWeight: 'bold', marginTop: 16 }}>No booking to confirm</Text>
        <TouchableOpacity style={{ marginTop: 20, backgroundColor: '#0D7377', padding: 14, borderRadius: 12 }}
          onPress={() => router.replace('/(tabs)')}>
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>Go Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (confirmed) {
    return (
      <View style={[styles.container, { backgroundColor: bg }]}>
        <WhatsAppNotification visible={showWaToast}
          message={`Booking confirmed! ${booking.provider_name} — ${booking.slot_time}`}
          onDismiss={() => setShowWaToast(false)} />
        <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
          <TouchableOpacity onPress={() => router.push('/(tabs)')} style={styles.backBtn}>
            <Ionicons name="home" size={22} color={textMain} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: textMain }]}>Booking Confirmed</Text>
          <TouchableOpacity onPress={() => router.push('/trace')} style={styles.backBtn}>
            <Ionicons name="analytics-outline" size={22} color="#0D7377" />
          </TouchableOpacity>
        </View>
        <View style={styles.content}>
          <Ionicons name="checkmark-circle" size={80} color="#2ECC71" style={{ alignSelf: 'center' }} />
          <Text style={[styles.successTxt, { color: textMain }]}>You're all set!</Text>
          <View style={[styles.card, { backgroundColor: cardBg, width: '100%' }]}>
            <Text style={{ color: textSub, fontSize: 12 }}>Booking ID</Text>
            <Text style={{ color: textMain, fontFamily: 'monospace', marginBottom: 12 }}>{booking.id}</Text>
            <View style={styles.row}>
              <Text style={{ color: textSub }}>Total paid</Text>
              <Text style={{ color: '#0D7377', fontWeight: '900', fontSize: 20 }}>Rs {grandTotal}</Text>
            </View>
            <View style={styles.row}>
              <Text style={{ color: textSub }}>Payment</Text>
              <Text style={{ color: textMain }}>{PAY_LABELS[paymentMethod].label}</Text>
            </View>
          </View>
          <View style={styles.actionGrid}>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#3498DB' }]} onPress={() => router.push('/(tabs)/track')}>
              <Ionicons name="location" size={20} color="#fff" />
              <Text style={styles.actionBtnTxt}>Track</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#F39C12' }]} onPress={() => router.push('/provider-customer-chat')}>
              <Ionicons name="chatbubbles" size={20} color="#fff" />
              <Text style={styles.actionBtnTxt}>Message</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textMain }]}>Confirm Booking</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 140, paddingTop: 10 }}>
        {/* ── Booking Card ── */}
        <View style={[styles.bookingCard, { backgroundColor: cardBg }]}>
          <Text style={[styles.sectionLabel, { color: textSub }]}>BOOKING DETAILS</Text>
          <Text style={{ color: textSub, marginBottom: 8, fontSize: 12 }}>
            Customer: {userName || 'Customer'}{' '}
            <Text style={{ color: customerTrustScore >= 90 ? '#2ECC71' : customerTrustScore >= 75 ? '#0D7377' : '#F39C12', fontWeight: 'bold' }}>
              ({customerTrustScore >= 90 ? 'Trusted' : customerTrustScore >= 75 ? 'Reliable' : 'Building Trust'})
            </Text>
            {' '}• Location: {booking.location || 'Not provided'}
          </Text>

          <View style={styles.providerRow}>
            <View style={styles.avatar}>
              <Text style={{ color: '#0D7377', fontWeight: '800', fontSize: 18 }}>
                {(booking.provider_name || 'P').charAt(0)}
              </Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={{ color: textMain, fontWeight: '800', fontSize: 17 }}>{booking.provider_name}</Text>
              <Text style={{ color: textSub, fontSize: 13 }}>
                {(booking.service_type || 'Service').replace('_', ' ')} • {booking.slot_time}
              </Text>
            </View>
            {booking.priceLocked && (
              <View style={styles.lockBadge}>
                <Ionicons name="lock-closed" size={12} color="#fff" />
                <Text style={styles.lockTxt}>Locked</Text>
              </View>
            )}
          </View>

          <View style={styles.divider} />

          <View style={[styles.row, { paddingVertical: 4, marginBottom: 8 }]}>
            <View>
              <Text style={{ color: textSub, fontSize: 12 }}>Scheduled Time</Text>
              <Text style={{ color: '#00BFA5', fontWeight: '900', fontSize: 17 }}>
                {currentBooking?.slot_time || preferredSlot || 'ASAP'}
              </Text>
            </View>
            <TouchableOpacity style={{ padding: 8, borderRadius: 8, backgroundColor: 'rgba(0,191,165,0.1)' }}
              onPress={() => setShowTimeModal(true)}>
              <Text style={{ color: '#00BFA5', fontWeight: 'bold', fontSize: 13 }}>Change</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* ── PRICE BREAKDOWN (FIXED) ── */}
          <Text style={[styles.sectionLabel, { color: textSub, marginTop: 16, marginBottom: 8 }]}>PRICE BREAKDOWN</Text>

          {isVQ && !hasAdditionalWorkApproved ? (
            // Initial VisitQuote booking — show visit + work separately
            <>
              <View style={styles.row}>
                <Text style={{ color: textSub }}>Visit / Inspection Charge</Text>
                <Text style={{ color: textMain, fontWeight: '700' }}>Rs {lineVisit}</Text>
              </View>
              {lineInitialWork > 0 && (
                <View style={styles.row}>
                  <Text style={{ color: textSub }}>Service / Work Amount</Text>
                  <Text style={{ color: textMain, fontWeight: '700' }}>Rs {lineInitialWork}</Text>
                </View>
              )}
            </>
          ) : isVQ && hasAdditionalWorkApproved ? (
            // Booking with additional on-site work — show agreed + additional clearly
            <>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: textSub }}>Agreed Service Price</Text>
                  <Text style={{ color: textSub, fontSize: 11 }}>Includes visit + initial work</Text>
                </View>
                <Text style={{ color: textMain, fontWeight: '700' }}>Rs {lineInitialWork}</Text>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: textSub }}>Additional On-Site Work</Text>
                  <Text style={{ color: textSub, fontSize: 11 }}>{booking.additionalWork?.details || 'Labor and material'}</Text>
                </View>
                <Text style={{ color: textMain, fontWeight: '700' }}>Rs {lineAdditional}</Text>
              </View>
            </>
          ) : (
            // Fixed price / hourly / package
            <View style={styles.row}>
              <Text style={{ color: textSub }}>Service Amount</Text>
              <Text style={{ color: textMain, fontWeight: '700' }}>Rs {lineService}</Text>
            </View>
          )}

          <View style={styles.row}>
            <Text style={{ color: textSub }}>Platform service fee (9%)</Text>
            <Text style={{ color: textMain, fontWeight: '700' }}>Rs {platformFeeNow}</Text>
          </View>

          {discountAmount > 0 && (
            <View style={styles.row}>
              <Text style={{ color: '#2ECC71', fontSize: 13 }}>Discount</Text>
              <Text style={{ color: '#2ECC71', fontWeight: '700' }}>− Rs {discountAmount}</Text>
            </View>
          )}

          <View style={[styles.divider, { marginVertical: 12 }]} />

          {/* ── TOTAL — always equals sum of lines above ── */}
          <View style={styles.row}>
            <Text style={{ color: textMain, fontWeight: '900', fontSize: 18 }}>Total Amount</Text>
            <Text style={{ color: '#0D7377', fontWeight: '900', fontSize: 20 }}>Rs {basePrice}</Text>
          </View>

          {booking.cancellationPolicy && (
            <View style={[styles.policyBox, { backgroundColor: isDark ? 'rgba(243,156,18,0.1)' : 'rgba(243,156,18,0.08)' }]}>
              <Ionicons name="document-text-outline" size={14} color="#F39C12" />
              <Text style={{ color: textSub, fontSize: 12, marginLeft: 8, flex: 1 }}>
                Cancellation:{' '}
                {booking.cancellationPolicy === 'free' ? 'Free cancellation'
                  : booking.cancellationPolicy === 'rs100' ? 'Rs 100 cancellation fee'
                    : 'No cancellation after confirm'}
              </Text>
            </View>
          )}

          <View style={[styles.policyBox, { backgroundColor: isDark ? 'rgba(52,152,219,0.1)' : 'rgba(52,152,219,0.05)', marginTop: 12 }]}>
            <Ionicons name="shield-checkmark-outline" size={14} color="#3498DB" />
            <Text style={{ color: textSub, fontSize: 11, marginLeft: 8, flex: 1 }}>
              <Text style={{ fontWeight: '700', color: '#3498DB' }}>Scope Protection:</Text>{' '}
              Additional work found on-site must be requested via app and approved by you.
            </Text>
          </View>
        </View>

        {/* ── Post-inspection quote approval ── */}
        {quoteCard && (
          <View style={[styles.bookingCard, { backgroundColor: cardBg, marginBottom: 20 }]}>
            <Text style={[styles.sectionLabel, { color: textSub }]}>POST-INSPECTION QUOTE</Text>
            <View style={styles.row}><Text style={{ color: textSub }}>Quoted amount</Text><Text style={{ color: textMain, fontWeight: '800' }}>Rs {booking.quote?.amountPkr}</Text></View>
            <View style={styles.row}><Text style={{ color: textSub }}>Visit charge deduction</Text><Text style={{ color: quoteCard.visitDeduction > 0 ? '#2ECC71' : textMain, fontWeight: '800' }}>{quoteCard.visitDeduction > 0 ? `− Rs ${quoteCard.visitDeduction}` : 'Rs 0'}</Text></View>
            <View style={styles.row}><Text style={{ color: textSub }}>Platform fee (9%)</Text><Text style={{ color: textMain, fontWeight: '800' }}>Rs {quoteCard.fee}</Text></View>
            <View style={[styles.totalCard, { backgroundColor: '#0D7377', marginTop: 10 }]}>
              <Text style={{ color: 'rgba(255,255,255,0.8)' }}>Total if approved</Text>
              <Text style={{ color: '#fff', fontSize: 28, fontWeight: '900' }}>Rs {quoteCard.totalFinal}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity style={[styles.payCard, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)', width: '48%' }]}
                onPress={() => respondToQuote(booking.id, 'decline')}>
                <Text style={{ color: textMain, fontWeight: '900' }}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.payCard, { backgroundColor: '#2ECC71', width: '48%' }]}
                onPress={() => { respondToQuote(booking.id, 'approve'); addBooking({ ...booking, agreed_price: quoteCard.providerFinal, status: 'confirmed' } as any); }}>
                <Text style={{ color: '#fff', fontWeight: '900' }}>Approve & proceed</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── Additional work approval ── */}
        {booking.additionalWork?.status === 'requested' && (
          <View style={[styles.bookingCard, { backgroundColor: cardBg, marginBottom: 20 }]}>
            <Text style={[styles.sectionLabel, { color: textSub }]}>ADDITIONAL WORK REQUEST</Text>
            <Text style={{ color: textMain, fontWeight: '800' }}>Rs {booking.additionalWork.amountPkr}</Text>
            <Text style={{ color: textSub, marginTop: 6 }}>{booking.additionalWork.details}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <TouchableOpacity style={[styles.payCard, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)', width: '48%' }]}
                onPress={() => respondToAdditionalWork(booking.id, 'decline')}>
                <Text style={{ color: textMain, fontWeight: '900' }}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.payCard, { backgroundColor: '#0D7377', width: '48%' }]}
                onPress={() => respondToAdditionalWork(booking.id, 'approve')}>
                <Text style={{ color: '#fff', fontWeight: '900' }}>Approve</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── Tip section ── */}
        <Text style={[styles.sectionLabel, { color: textSub }]}>ADD A TIP (OPTIONAL)</Text>
        <View style={styles.tipRow}>
          {TIP_OPTIONS.map((t) => (
            <TouchableOpacity key={t} style={[styles.tipChip, tip === t && styles.tipChipOn]}
              onPress={() => { setCustomTip(''); setTip(t); }}>
              <Text style={{ color: tip === t ? '#fff' : textMain, fontWeight: '700' }}>
                {t === 0 ? 'None' : `Rs ${t}`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={[styles.customTipInput, { color: textMain, borderColor: textSub }]}
          placeholder="Custom tip amount" placeholderTextColor={textSub}
          keyboardType="numeric" value={customTip} onChangeText={setCustomTip} />

        <View style={[styles.gestureBox, { backgroundColor: isDark ? 'rgba(13,115,119,0.1)' : 'rgba(13,115,119,0.05)', borderColor: 'rgba(13,115,119,0.2)' }]}>
          <Text style={{ color: textMain, fontSize: 13, textAlign: 'center' }}>
            💧 <Text style={{ fontWeight: 'bold' }}>Gesture of kindness:</Text> Offer your Karigar a glass of water when they arrive!
          </Text>
        </View>

        {/* ── Payment method ── */}
        <Text style={[styles.sectionLabel, { color: textSub }]}>PAYMENT METHOD</Text>
        <View style={styles.payGrid}>
          {(Object.keys(PAY_LABELS) as PayMethod[]).map((m) => (
            <TouchableOpacity key={m} style={[styles.payCard, { backgroundColor: cardBg }, paymentMethod === m && styles.payCardOn]}
              onPress={() => setPaymentMethod(m)}>
              <Ionicons name={PAY_LABELS[m].icon} size={22} color={paymentMethod === m ? '#0D7377' : textSub} />
              <Text style={{ color: paymentMethod === m ? '#0D7377' : textMain, fontWeight: '600', marginTop: 6, fontSize: 12 }}>
                {PAY_LABELS[m].label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.totalCard, { backgroundColor: '#0D7377' }]}>
          <Text style={{ color: 'rgba(255,255,255,0.8)' }}>Total to confirm</Text>
          <Text style={{ color: '#fff', fontSize: 32, fontWeight: '900' }}>Rs {grandTotal}</Text>
          {effectiveTip > 0 && <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>Includes Rs {effectiveTip} tip</Text>}
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: bg, borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }]}>
        <TouchableOpacity style={styles.confirmBtn} onPress={() => setConfirmed(true)}>
          <Ionicons name="shield-checkmark" size={20} color="#fff" />
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 10 }}>
            Confirm — Rs {grandTotal}
          </Text>
        </TouchableOpacity>
      </View>

      {showTimeModal && (
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: cardBg }]}>
            <Text style={[styles.modalTitle, { color: textMain }]}>Select Timing</Text>
            <View style={styles.slotList}>
              {['ASAP', 'Today Evening', 'Tomorrow Morning', 'Tomorrow Afternoon'].map((slot) => (
                <TouchableOpacity key={slot}
                  style={[styles.slotOption, { borderColor: currentBooking?.slot_time === slot ? '#0D7377' : 'rgba(150,150,150,0.3)' }]}
                  onPress={() => { useStore.getState().setCurrentBooking({ ...currentBooking!, slot_time: slot }); setShowTimeModal(false); }}>
                  <Text style={{ color: textMain }}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => setShowTimeModal(false)}>
              <Text style={{ color: '#fff', fontWeight: 'bold' }}>Close</Text>
            </TouchableOpacity>
          </View>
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
    paddingBottom: 20,
    paddingHorizontal: 20,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '900', textAlign: 'center', letterSpacing: 0.5 },
  content: { padding: 20, flex: 1, alignItems: 'center' },
  successTxt: { fontSize: 24, fontWeight: '900', marginVertical: 24, letterSpacing: -0.5 },
  bookingCard: {
    borderRadius: 24, padding: 20, marginBottom: 20,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.06)',
  },
  providerRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 52, height: 52, borderRadius: 18,
    backgroundColor: '#14FFEC22', justifyContent: 'center', alignItems: 'center'
  },
  lockBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#3498DB', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10
  },
  lockTxt: { color: '#fff', fontSize: 10, fontWeight: '900' },
  divider: { height: 1.5, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  policyBox: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, marginTop: 10 },
  sectionLabel: { fontSize: 11, fontWeight: '900', letterSpacing: 1.2, marginBottom: 12, opacity: 0.8 },
  tipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  tipChip: {
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)'
  },
  tipChipOn: { backgroundColor: '#14FFEC', borderColor: '#14FFEC' },
  customTipInput: {
    borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 16,
    paddingVertical: 12, marginTop: -6, marginBottom: 20,
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  payGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  payCard: {
    width: '47%', padding: 16, borderRadius: 18,
    alignItems: 'center', borderWidth: 1.8, borderColor: 'rgba(255,255,255,0.05)',
  },
  payCardOn: { borderColor: '#14FFEC', backgroundColor: '#14FFEC15' },
  totalCard: { borderRadius: 24, padding: 24, alignItems: 'center', marginBottom: 20 },
  footer: {
    position: 'absolute', bottom: 0, width: '100%', padding: 20,
    paddingBottom: Platform.OS === 'android' ? 24 : 40,
    borderTopWidth: 1.5, borderTopColor: 'rgba(255,255,255,0.1)'
  },
  confirmBtn: {
    backgroundColor: '#14FFEC', padding: 18, borderRadius: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#14FFEC', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 12,
  },
  card: { padding: 24, borderRadius: 24, marginBottom: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)' },
  actionGrid: { flexDirection: 'row', gap: 14, width: '100%' },
  actionBtn: { flex: 1, padding: 18, borderRadius: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 },
  actionBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  gestureBox: { padding: 16, borderRadius: 16, borderWidth: 1.5, marginBottom: 24 },
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', zIndex: 1000 },
  modalContent: { width: '85%', padding: 28, borderRadius: 28, alignItems: 'center' },
  modalTitle: { fontSize: 22, fontWeight: '900', marginBottom: 24 },
  slotList: { width: '100%', gap: 12, marginBottom: 24 },
  slotOption: { width: '100%', padding: 18, borderRadius: 16, borderWidth: 1.8, alignItems: 'center' },
  closeBtn: { backgroundColor: '#E74C3C', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12 },
});
