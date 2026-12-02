import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ScrollView, Modal, TextInput, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';
import { simulateCancel, submitDispute } from '../../services/api';
import { showAlert } from '../../services/alert';
import * as ImagePicker from 'expo-image-picker';

// ─── types ───────────────────────────────────────────────────────────────────
interface Booking {
  id: string;
  provider_name?: string;
  service_type?: string;
  slot_time?: string;
  location?: string;
  agreed_price?: number;
  originalPrice?: number;
  refundAmount?: number;
  status?: string;
  createdAt?: string;
  urgency?: number;
  disputeEvidence?: string[];
  customerRating?: number;
  cancellationPolicy?: 'free' | 'rs100' | 'no_cancel';
  additionalWork?: {
    amountPkr: number;
    details: string;
    status: 'requested' | 'approved' | 'declined';
  };
}

const DISPUTE_CATEGORIES = [
  'Price Dispute', 'No Show', 'Poor Quality', 'Late Arrival', 'Overcharge',
];

export default function BookingsScreen() {
  const router = useRouter();
  const {
    role, currentBooking, bookingHistory, theme,
    notificationsEnabled, addBooking, resolveDispute, notify,
    submitProviderReviewOfCustomer, recordCustomerReviewReceived, addDispute,
  } = useStore();
  const isProvider = role === 'provider';

  const isDark = theme === 'dark' || true;
  const bg     = '#060912';
  const textMain = '#fff';
  const textSub  = 'rgba(255,255,255,0.6)';
  const cardBg   = '#1E293B';

  // ── dispute modal state ─────────────────────────────────────────────────
  const [disputeVisible, setDisputeVisible]     = React.useState(false);
  const [disputeTarget, setDisputeTarget]       = React.useState<Booking | null>(null);
  const [disputeText, setDisputeText]           = React.useState('');
  const [disputeCategory, setDisputeCategory]   = React.useState('');
  const [disputePhase, setDisputePhase] =
    React.useState<'form' | 'searching' | 'result'>('form');
  const [refundResult, setRefundResult]         = React.useState(0);
  const [disputeEvidence, setDisputeEvidence]   = React.useState<string[]>([]);
  const [evidenceNote, setEvidenceNote]         = React.useState('');
  const [expectedResolution, setExpectedResolution] = React.useState('');

  const [customerReviewVisible, setCustomerReviewVisible] = React.useState(false);
  const [customerReviewTarget, setCustomerReviewTarget] = React.useState<Booking | null>(null);
  const [customerStars, setCustomerStars] = React.useState(4);
  const [customerReviewText, setCustomerReviewText] = React.useState('');

  // ── rating modal state ──────────────────────────────────────────────────
  const [ratingVisible, setRatingVisible] = React.useState(false);
  const [ratingTarget, setRatingTarget]   = React.useState<Booking | null>(null);
  const [stars, setStars]                 = React.useState(5);
  const [feedbackText, setFeedbackText]   = React.useState('');
  
  // ── recovery / alternate providers after cancel ───────────────
  const [recoveryVisible, setRecoveryVisible] = React.useState(false);
  const [recoveryTarget, setRecoveryTarget] = React.useState<Booking | null>(null);
  const alternates = [
    { name: 'Sajid Ali', rating: 4.9, bio: 'Expert plumber, 500+ jobs done.' },
    { name: 'Imran Khan', rating: 4.8, bio: 'Reliable and fast response.' },
    { name: 'Asif Mehmood', rating: 4.7, bio: 'Professional service, verified.' },
  ];

  // ── deduplicated list ───────────────────────────────────────────────────
  const allBookings: Booking[] = [
    ...(currentBooking ? [currentBooking] : []),
    ...bookingHistory,
  ].filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);

  // ── open dispute for a specific booking ─────────────────────────────────
  const openDispute = (booking: Booking) => {
    setDisputeTarget(booking);
    setDisputeText('');
    setDisputeCategory('');
    setDisputePhase('form');
    setRefundResult(0);
    setDisputeEvidence([]);
    setEvidenceNote('');
    setExpectedResolution('');
    setDisputeVisible(true);
  };

  const addEvidence = () => {
    const note = evidenceNote.trim();
    if (!note) {
      showAlert('Evidence', 'Describe what happened or attach a note.');
      return;
    }
    setDisputeEvidence((prev) => [...prev, note]);
    setEvidenceNote('');
  };

  const pickEvidence = async () => {
    if (disputeEvidence.length >= 3) {
      showAlert('Limit reached', 'You can attach up to 3 evidence items.');
      return;
    }
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showAlert(
          'Permission needed',
          'Photo access was denied. You can still add a text evidence note instead.'
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.7,
        selectionLimit: Math.max(1, 3 - disputeEvidence.length),
        allowsMultipleSelection: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const uris = result.assets
        .map((a) => a.uri)
        .filter(Boolean)
        .slice(0, 3 - disputeEvidence.length);
      if (!uris.length) {
        showAlert('Attachment skipped', 'Could not read selected image path. Add a text note instead.');
        return;
      }
      setDisputeEvidence((prev) => [...prev, ...uris].slice(0, 3));
    } catch {
      showAlert('Attachment failed', 'Could not open gallery. Add text evidence note as fallback.');
    }
  };

  // ── submit dispute ───────────────────────────────────────────────────────
  const submitDisputeFlow = async () => {
    if (!disputeTarget) return;
    if (!disputeText.trim() || disputeText.trim().length < 20) {
      showAlert('Required', 'Please enter at least 20 characters.');
      return;
    }
    setDisputePhase('searching');
    addBooking({
      ...disputeTarget,
      status: 'disputed',
      disputeEvidence: disputeEvidence.length ? disputeEvidence : [disputeText],
    });
    addDispute({
      id: `DISP-${Date.now()}`,
      bookingId: disputeTarget.id,
      category: disputeCategory || 'General',
      description: disputeText,
      expectedResolution,
      evidenceUris: disputeEvidence.slice(0, 3),
      status: 'open',
      createdAt: new Date().toISOString(),
    });

    let res;
    try {
      res = await submitDispute(
        disputeTarget.id,
        `${disputeText}\nEvidence: ${(disputeEvidence.length ? disputeEvidence : [disputeText]).join(' | ')}`,
        disputeCategory || undefined,
      );
    } catch {
      /* fallback to mock if backend fails */
      res = { triage_category: 'auto_resolve', status: 'resolved' };
    }

    // Simulate AI review delay (1.8 s)
    const { addTraceStep } = useStore.getState();
    addTraceStep('arbiter', 'Performing legal cross-audit of booking agreement and provided evidence.', 1400);
    await new Promise(r => setTimeout(r, 1800));

    // Apply triage result from backend
    const refund = resolveDispute(disputeTarget.id, {
      category: res.triage_category,
      status: res.status,
      eta: res.resolution_eta || '24-48 hours'
    });
    
    setRefundResult(refund);
    setDisputePhase('result');

    if (notificationsEnabled) {
      if (res.triage_category === 'human_review') {
        notify('Dispute Escalated ⚖️', 'Case sent to Human Admin for review.', 'info');
      } else {
        notify('Dispute Resolved ✅', `Rs ${refund} refunded. Booking updated.`, 'success');
      }
    }
  };

  // ── close dispute modal ──────────────────────────────────────────────────
  const closeDispute = () => {
    setDisputeVisible(false);
    setDisputeTarget(null);
    setDisputePhase('form');
  };

  // ── submit rating ────────────────────────────────────────────────────────
  const submitRating = () => {
    if (!ratingTarget) return;
    useStore.getState().recordProviderReviewReceived(stars);
    addBooking({ ...ratingTarget, status: 'completed' });
    setRatingVisible(false);
    showAlert('Thank you!', 'Your feedback helps improve our community trust score.');
  };

  // ── cancel booking ───────────────────────────────────────────────────────
  const cancelBooking = async (bookingId: string) => {
    const target = allBookings.find((b) => b.id === bookingId);
    if (!target) return;
    if (target.cancellationPolicy === 'no_cancel') {
      showAlert('Cancellation blocked', 'This booking does not allow cancellation after confirmation.');
      return;
    }

    const { addTraceStep } = useStore.getState();
    addTraceStep('booking', 'Auditing historical booking agreement for cancellation eligibility.', 600);
    addTraceStep('negotiate', 'Reviewing price impact and provider commission adjustments.', 800);
    addTraceStep('recovery', 'Customer cancellation detected: Re-synchronizing regional demand and updating standby availability.', 1100);

    if (target.cancellationPolicy === 'rs100') {
      showAlert('Cancellation fee', 'Rs 100 cancellation fee will apply.', [
        { text: 'Keep booking', style: 'cancel' },
        { text: 'Cancel anyway', style: 'destructive', onPress: async () => {
          const result = await simulateCancel(bookingId).catch(() => ({ status: 'cancelled' }));
          addBooking({ ...target, id: bookingId, status: result.status || 'cancelled', refundAmount: 100 });
          notify('Cancelled', 'Booking cancelled with Rs 100 fee.', 'warning');
        } },
      ]);
      return;
    }
    const result = await simulateCancel(bookingId).catch(() => ({ status: 'cancelled' }));
    addBooking({
      ...target,
      id: bookingId,
      status: result.status || 'cancelled',
    });
    setRecoveryTarget(target);
    setRecoveryVisible(true);
    notify('Booking Cancelled', 'Need another option? We’ve found 3 top-rated alternatives for you.', 'info');
  };

  // ── status badge colour ──────────────────────────────────────────────────
  const badgeStyle = (status?: string) => {
    switch (status) {
      case 'refunded':  return { bg: 'rgba(243, 156, 18, 0.15)', text: '#F39C12', border: 'rgba(243, 156, 18, 0.3)' };
      case 'cancelled': return { bg: 'rgba(231, 76, 60, 0.15)', text: '#E74C3C', border: 'rgba(231, 76, 60, 0.3)' };
      case 'completed': return { bg: 'rgba(46, 204, 113, 0.15)', text: '#2ECC71', border: 'rgba(46, 204, 113, 0.3)' };
      case 'disputed':  return { bg: 'rgba(155, 89, 182, 0.15)', text: '#9B59B6', border: 'rgba(155, 89, 182, 0.3)' };
      default:          return { bg: 'rgba(20, 255, 236, 0.15)', text: '#14FFEC', border: 'rgba(20, 255, 236, 0.3)' };
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: textMain }]}>
          {isProvider ? 'Service Queue' : 'My Bookings'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {allBookings.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="calendar-outline" size={60} color={textSub} />
            <Text style={{ color: textMain, fontSize: 18, marginTop: 16 }}>No bookings yet</Text>
            <TouchableOpacity style={styles.bookBtn} onPress={() => router.push('/(tabs)')}>
              <Text style={styles.bookBtnTxt}>Book a Service</Text>
            </TouchableOpacity>
          </View>
        ) : (
          allBookings.map(booking => {
            const bs = badgeStyle(booking.status);
            const isRefunded = booking.status === 'refunded';
            const isDisputed = booking.status === 'disputed' || booking.status === 'refunded';
            return (
              <View key={booking.id} style={[styles.card, { backgroundColor: cardBg, borderColor: bs.border }]}>
                {/* Status + ID row */}
                <View style={styles.statusRow}>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={[styles.badge, { backgroundColor: bs.bg, borderColor: bs.border, borderWidth: 1 }]}>
                    <Text style={{ color: bs.text, fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>
                      {(booking.status || 'BOOKED').toUpperCase()}
                    </Text>
                  </View>
                  {isProvider && isDisputed && (
                    <View style={[styles.badge, { backgroundColor: 'rgba(155, 89, 182, 0.15)', borderColor: 'rgba(155, 89, 182, 0.3)', borderWidth: 1 }]}>
                      <Text style={{ color: '#9B59B6', fontSize: 10, fontWeight: '900' }}>⚠️ DISPUTE</Text>
                    </View>
                  )}
                  </View>
                  <Text style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: '700' }}>
                    ID: {booking.id?.substring(0, 8).toUpperCase()}
                  </Text>
                </View>

                <Text style={[styles.serviceType, { color: textMain }]}>
                  {booking.service_type}
                </Text>
                <Text style={[styles.providerName, { color: textSub }]}>
                  {isProvider
                    ? `Customer: Client`
                    : `Provider: ${booking.provider_name || 'Assigned'}`}
                </Text>
                <Text style={{ color: textSub, fontSize: 12, marginBottom: 10 }}>
                  Cancellation: {booking.cancellationPolicy === 'free'
                    ? 'Free cancellation'
                    : booking.cancellationPolicy === 'rs100'
                      ? 'Rs 100 cancellation fee'
                      : booking.cancellationPolicy === 'no_cancel'
                        ? 'No cancellation'
                        : 'Standard policy'}
                </Text>

                {/* Price block */}
                <View style={styles.detailsRow}>
                  <View>
                    <Text style={{ color: textSub, fontSize: 12 }}>
                      {isRefunded ? 'Amount Paid' : 'Agreed Price'}
                    </Text>

                    {isRefunded ? (
                      /* ── Refund breakdown ─────────────────────────────── */
                      <View>
                        {/* original price struck through */}
                        <Text style={{ color: textSub, fontSize: 13, textDecorationLine: 'line-through' }}>
                          Rs {booking.originalPrice ?? ((Number(booking.agreed_price) || 0) + (booking.refundAmount ?? 0))}
                        </Text>
                        {/* refund chip */}
                        <View style={styles.refundChip}>
                          <Ionicons name="arrow-down-circle" size={13} color="#2ECC71" />
                          <Text style={{ color: '#2ECC71', fontSize: 12, fontWeight: '700', marginLeft: 4 }}>
                            Rs {booking.refundAmount ?? 0} refunded (25%)
                          </Text>
                        </View>
                        {/* final amount */}
                        <Text style={{ color: '#F39C12', fontWeight: 'bold', fontSize: 18 }}>
                          Rs {booking.agreed_price}
                        </Text>
                      </View>
                    ) : (
                      <View>
                        <Text style={{ color: textMain, fontWeight: 'bold', fontSize: 18 }}>
                          Rs {(() => {
                            const rawPrice = booking.agreed_price ?? (booking as any).budget ?? (booking as any).total_paid ?? 0;
                            const base = typeof rawPrice === 'string' 
                              ? (parseInt(rawPrice.replace(/[^0-9]/g, ''), 10) || 0)
                              : (Number(rawPrice) || 0);
                            
                            const tip = Number((booking as any).tipAmount) || 0;
                            // For customer view, show the full amount they confirmed
                            if (!isProvider && booking.status !== 'cancelled' && base > 0) {
                              // If total_paid exists, use it as is, otherwise add fee
                              if ((booking as any).total_paid) return (booking as any).total_paid;
                              return Math.round(base * 1.09) + tip;
                            }
                            return base + tip; // Fallback or provider view
                          })()}
                        </Text>
                        {!isProvider && (
                           <Text style={{ color: textSub, fontSize: 10 }}>
                             Incl. 9% platform fee {(booking as any).tipAmount ? `+ Rs ${(booking as any).tipAmount} tip` : ''}
                           </Text>
                        )}
                      </View>
                    )}
                  </View>

                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: textSub, fontSize: 12 }}>Slot</Text>
                    <Text style={{ color: textMain }}>{booking.slot_time || '—'}</Text>
                  </View>
                </View>

                {/* Additional Work Prompt — customer only */}
                {!isProvider && booking.additionalWork?.status === 'requested' && (
                  <View style={[styles.additionalWorkBox, { backgroundColor: isDark ? 'rgba(243,156,18,0.1)' : 'rgba(243,156,18,0.05)', borderColor: '#F39C12' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <Ionicons name="warning" size={16} color="#F39C12" />
                      <Text style={{ color: '#F39C12', fontWeight: '800', fontSize: 13 }}>ADDITIONAL CHARGE REQUESTED</Text>
                    </View>
                    {booking.additionalWork.breakdown ? (
                      <View style={{ marginBottom: 12, gap: 4 }}>
                        {Object.entries(booking.additionalWork.breakdown).map(([k, v]) => {
                          if (k === 'total' || !v || v === 0) return null;
                          return (
                            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                              <Text style={{ color: textSub, fontSize: 11, textTransform: 'capitalize' }}>{k}</Text>
                              <Text style={{ color: textMain, fontSize: 11, fontWeight: '700' }}>Rs {v}</Text>
                            </View>
                          );
                        })}
                        <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(243,156,18,0.3)', marginTop: 4, paddingTop: 4, flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '900' }}>TOTAL</Text>
                          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '900' }}>Rs {booking.additionalWork.amountPkr}</Text>
                        </View>
                      </View>
                    ) : (
                      <>
                        <Text style={{ color: textMain, fontWeight: '700', fontSize: 15 }}>Rs {booking.additionalWork.amountPkr}</Text>
                        <Text style={{ color: textSub, fontSize: 12, marginTop: 2, marginBottom: 12 }}>{booking.additionalWork.details}</Text>
                      </>
                    )}
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity 
                        style={[styles.miniBtn, { backgroundColor: '#E74C3C' }]}
                        onPress={() => {
                          useStore.getState().respondToAdditionalWork(booking.id, 'decline');
                          notify('Request Declined', 'Additional work request was declined.', 'warning');
                        }}
                      >
                        <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>Decline</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={[styles.miniBtn, { backgroundColor: '#2ECC71' }]}
                          onPress={() => {
                            useStore.getState().respondToAdditionalWork(booking.id, 'approve');
                            notify('Payment Approved', `Rs ${booking.additionalWork?.amountPkr || 0} added to total.`, 'success');
                          }}
                      >
                        <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>Approve & Pay</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Action buttons — customer only */}
                {!isProvider && (
                  <View style={styles.actionGrid}>
                    {booking.status === 'completed' && (
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#F39C12', borderColor: '#F39C12' }]}
                        onPress={() => {
                          setRatingTarget(booking);
                          setStars(5);
                          setFeedbackText('');
                          setRatingVisible(true);
                        }}
                      >
                        <Ionicons name="star" size={13} color="#fff" />
                        <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13, marginLeft: 4 }}>Rate</Text>
                      </TouchableOpacity>
                    )}

                    {booking.status === 'completed' && (
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                        onPress={() => {
                          const svc = booking.service_type || 'service';
                          router.push({
                            pathname: '/chat',
                            params: { prefill: `I need a ${svc.replace('_', ' ')} again please.`, serviceType: svc }
                          });
                        }}
                      >
                        <Ionicons name="repeat" size={13} color="#fff" />
                        <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13, marginLeft: 4 }}>Book Again</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[styles.actionBtn, { borderColor: '#3498DB' }]}
                      onPress={() => {
                        useStore.getState().setCurrentBooking(booking);
                        router.push('/confirm');
                      }}
                    >
                      <Text style={{ color: '#3498DB', fontWeight: 'bold', fontSize: 13 }}>Details</Text>
                    </TouchableOpacity>

                    {booking.status !== 'cancelled' &&
                      booking.status !== 'refunded' &&
                      booking.status !== 'completed' && (
                        <TouchableOpacity
                          style={[styles.actionBtn, { borderColor: '#F39C12' }]}
                          onPress={() => cancelBooking(booking.id)}
                        >
                          <Text style={{ color: '#F39C12', fontWeight: 'bold', fontSize: 13 }}>Cancel</Text>
                        </TouchableOpacity>
                      )}

                    {booking.status !== 'refunded' &&
                      booking.status !== 'completed' &&
                      booking.status !== 'cancelled' && (
                        <TouchableOpacity
                          style={[styles.actionBtn, { borderColor: '#E74C3C' }]}
                          onPress={() => openDispute(booking)}   // ← fixed: passes booking
                        >
                          <Text style={{ color: '#E74C3C', fontWeight: 'bold', fontSize: 13 }}>Dispute</Text>
                        </TouchableOpacity>
                      )}
                  </View>
                )}

                {/* Provider actions */}
                {isProvider && booking.status !== 'cancelled' && (
                  <View style={styles.actionGrid}>
                    {(booking.status === 'completed' || booking.status === 'confirmed') && !booking.customerRating && (
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#F39C12', borderColor: '#F39C12' }]}
                        onPress={() => {
                          setCustomerReviewTarget(booking);
                          setCustomerStars(4);
                          setCustomerReviewText('');
                          setCustomerReviewVisible(true);
                        }}
                      >
                        <Ionicons name="star" size={13} color="#fff" />
                        <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13, marginLeft: 4 }}>Rate Customer</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#0D7377', borderColor: '#0D7377' }]}
                      onPress={() => {
                        // Set this as the active job for the provider to enable tracking
                        const activeJob = {
                          id: booking.id,
                          customerName: 'Client',
                          customerPhone: useStore.getState().customerPhone || '+923001234567',
                          serviceType: booking.service_type || 'Service',
                          locationLabel: booking.location || 'Islamabad',
                          location: booking.location || 'Islamabad',
                          budget: booking.agreed_price || 0,
                          urgency: booking.urgency || 3,
                          status: 'active' as const,
                          createdAt: new Date().toISOString()
                        };
                        useStore.getState().setProviderActiveJob(activeJob);
                        router.push('/(tabs)/track');
                      }}
                    >
                      <Text style={{ color: '#fff', fontWeight: 'bold' }}>Start Job</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { borderColor: textSub }]}
                      onPress={() => router.push('/provider-customer-chat')}
                    >
                      <Text style={{ color: textMain, fontWeight: 'bold' }}>Message</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* ── Dispute Modal ──────────────────────────────────────────────────── */}
      <Modal visible={disputeVisible} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>

            {/* PHASE: form */}
            {disputePhase === 'form' && (
              <>
                <Text style={[styles.modalTitle, { color: textMain }]}>Open Dispute</Text>
                <Text style={{ color: textSub, marginBottom: 12 }}>
                  Select the issue type and describe what happened.
                </Text>

                {/* Category chips */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {DISPUTE_CATEGORIES.map(cat => (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.catChip,
                        disputeCategory === cat && { backgroundColor: '#E74C3C', borderColor: '#E74C3C' },
                      ]}
                      onPress={() => setDisputeCategory(cat === disputeCategory ? '' : cat)}
                    >
                      <Text style={{
                        color: disputeCategory === cat ? '#fff' : textSub,
                        fontSize: 12, fontWeight: '600',
                      }}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TextInput
                  style={[styles.inputBox, { color: textMain, borderColor: textSub }]}
                  multiline
                  numberOfLines={4}
                  placeholder="What went wrong? Describe in detail..."
                  placeholderTextColor={textSub}
                  value={disputeText}
                  onChangeText={setDisputeText}
                />
                <TextInput
                  style={[styles.inputBox, { color: textMain, borderColor: textSub, minHeight: 64 }]}
                  multiline
                  placeholder="Expected resolution (refund/rebook/apology)"
                  placeholderTextColor={textSub}
                  value={expectedResolution}
                  onChangeText={setExpectedResolution}
                />

                <Text style={{ color: textSub, fontWeight: '700', marginBottom: 8, marginTop: 10 }}>Evidence (Photo/Gallery)</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
                   <TouchableOpacity 
                     style={[styles.evidenceAddBtn, { backgroundColor: '#3498DB', flex: 1, height: 44 }]} 
                     onPress={async () => {
                       if (disputeEvidence.length >= 3) {
                         showAlert('Limit reached', 'You can attach up to 3 evidence items.');
                         return;
                       }
                       try {
                         const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.5 });
                         const uri = result.assets?.[0]?.uri;
                         if (!result.canceled && uri) {
                           setDisputeEvidence([uri, ...disputeEvidence].slice(0, 3));
                         }
                       } catch {
                         showAlert('Gallery unavailable', 'Could not open image picker. Add a text description instead.');
                       }
                     }}
                   >
                     <Ionicons name="images" size={16} color="#fff" />
                     <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 8 }}>Gallery</Text>
                   </TouchableOpacity>
                   <TouchableOpacity 
                     style={[styles.evidenceAddBtn, { backgroundColor: '#0D7377', flex: 1, height: 44 }]}
                     onPress={async () => {
                       if (disputeEvidence.length >= 3) {
                         showAlert('Limit reached', 'You can attach up to 3 evidence items.');
                         return;
                       }
                       try {
                         const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.5 });
                         const uri = result.assets?.[0]?.uri;
                         if (!result.canceled && uri) {
                           setDisputeEvidence([uri, ...disputeEvidence].slice(0, 3));
                         }
                       } catch {
                         showAlert('Camera unavailable', 'Camera capture is unavailable in this browser. Please select an image from Gallery or add a text note.');
                       }
                     }}
                   >
                     <Ionicons name="camera" size={16} color="#fff" />
                     <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 8 }}>Camera</Text>
                   </TouchableOpacity>
                </View>

                {disputeEvidence.length > 0 && (
                   <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                      {disputeEvidence.map((uri, idx) => (
                        <View key={idx} style={{ width: 50, height: 50, borderRadius: 8, backgroundColor: '#333', overflow: 'hidden' }}>
                           <Text style={{ color: '#fff', fontSize: 10, textAlign: 'center', marginTop: 18 }}>PIC {idx+1}</Text>
                        </View>
                      ))}
                   </View>
                )}
                <TouchableOpacity
                  style={[styles.mockPhotoBtn, { borderColor: 'rgba(13,115,119,0.4)', opacity: disputeEvidence.length >= 3 ? 0.5 : 1 }]}
                  disabled={disputeEvidence.length >= 3}
                  onPress={pickEvidence}
                >
                  <Ionicons name="camera-outline" size={16} color="#0D7377" />
                  <Text style={{ color: '#0D7377', marginLeft: 8, fontWeight: '600' }}>Attach photo evidence ({disputeEvidence.length}/3)</Text>
                </TouchableOpacity>

                <View style={styles.modalActions}>
                  <TouchableOpacity onPress={closeDispute} style={styles.btnCancel}>
                    <Text style={{ color: textSub, fontWeight: 'bold' }}>Later</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSubmit} onPress={submitDisputeFlow}>
                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>Submit to AI</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* PHASE: searching / AI reviewing */}
            {disputePhase === 'searching' && (
              <View style={{ alignItems: 'center', paddingVertical: 32 }}>
                <ActivityIndicator size="large" color="#0D7377" />
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 18, marginTop: 20 }}>
                  BILATERAL AI REVIEW
                </Text>
                <View style={{ marginTop: 24, alignSelf: 'stretch', gap: 12 }}>
                   <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="checkmark-circle" size={18} color="#2ECC71" />
                      <Text style={{ color: textMain }}>1. Reading booking record...</Text>
                   </View>
                   <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name={disputeEvidence.length > 0 ? "checkmark-circle" : "time-outline"} size={18} color={disputeEvidence.length > 0 ? "#2ECC71" : textSub} />
                      <Text style={{ color: textMain }}>2. Reviewing customer evidence...</Text>
                   </View>
                   <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="search" size={18} color="#F39C12" />
                      <Text style={{ color: textMain }}>3. Requesting provider response...</Text>
                   </View>
                   <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="shield-outline" size={18} color={textSub} />
                      <Text style={{ color: textMain }}>4. Checking provider history...</Text>
                   </View>
                   <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name="calculator-outline" size={18} color={textSub} />
                      <Text style={{ color: textMain }}>5. Calculating fair resolution...</Text>
                   </View>
                </View>
              </View>
            )}

            {/* PHASE: result */}
            {disputePhase === 'result' && (
              <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                <Ionicons 
                  name={disputeTarget?.triageCategory === 'human_review' ? "shield-checkmark" : "checkmark-circle"} 
                  size={64} 
                  color={disputeTarget?.triageCategory === 'human_review' ? "#3498DB" : "#2ECC71"} 
                />
                <Text style={{ color: textMain, fontWeight: '900', fontSize: 20, marginTop: 14 }}>
                  {disputeTarget?.triageCategory === 'human_review' ? 'Escalated to Admin' : 'Dispute Resolved'}
                </Text>
                <Text style={{ color: textSub, marginTop: 6, textAlign: 'center' }}>
                  {disputeTarget?.triageCategory === 'human_review' 
                    ? "Subjective matter detected. Our Human Admin team will review the evidence and finalize the decision."
                    : "Our AI agent reviewed your case and approved a refund."
                  }
                </Text>

                {disputeTarget?.triageCategory === 'human_review' ? (
                  /* ── Escalation Info ─────────────────────────────────── */
                  <View style={[styles.refundCard, { backgroundColor: 'rgba(52,152,219,0.1)', borderColor: 'rgba(52,152,219,0.3)' }]}>
                    <Text style={{ color: textMain, fontWeight: '800', textAlign: 'center' }}>
                      RESOLUTION ETA: {disputeTarget.resolutionEta || '24-48 Hours'}
                    </Text>
                    <Text style={{ color: textSub, fontSize: 11, textAlign: 'center', marginTop: 4 }}>
                      We will notify you once a decision is made.
                    </Text>
                  </View>
                ) : (
                  /* ── Refund breakdown card ─────────────────────────────── */
                  <View style={[styles.refundCard, { backgroundColor: isDark ? 'rgba(46,204,113,0.1)' : 'rgba(46,204,113,0.05)', borderColor: 'rgba(46,204,113,0.3)' }]}>
                    <View style={styles.refundRow}>
                      <Text style={{ color: textSub }}>Original price</Text>
                      <Text style={{ color: textMain, textDecorationLine: 'line-through' }}>
                        Rs {(disputeTarget?.agreed_price ?? 0) + refundResult}
                      </Text>
                    </View>
                    <View style={styles.refundRow}>
                      <Text style={{ color: '#2ECC71', fontWeight: '700' }}>25 % Refund</Text>
                      <Text style={{ color: '#2ECC71', fontWeight: '700' }}>− Rs {refundResult}</Text>
                    </View>
                    <View style={[styles.refundRow, { borderTopWidth: 1, borderTopColor: 'rgba(46,204,113,0.3)', paddingTop: 10, marginTop: 4 }]}>
                      <Text style={{ color: textMain, fontWeight: '700' }}>Amount charged</Text>
                      <Text style={{ color: textMain, fontWeight: '900', fontSize: 18 }}>
                        Rs {disputeTarget?.agreed_price ?? 0}
                      </Text>
                    </View>
                  </View>
                )}

                <Text style={{ color: textSub, fontSize: 12, textAlign: 'center', marginTop: 10 }}>
                  Refund will reflect in your wallet within 2–3 business days.
                </Text>

                <TouchableOpacity style={[styles.btnSubmit, { marginTop: 20, paddingHorizontal: 40 }]} onPress={closeDispute}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>Done</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Provider rates customer ───────────────────────────────────────── */}
      <Modal visible={customerReviewVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: textMain }]}>Rate Customer</Text>
            <Text style={{ color: textSub, marginBottom: 12 }}>Mutual reviews keep the marketplace fair.</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 12 }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setCustomerStars(s)}>
                  <Ionicons name={s <= customerStars ? 'star' : 'star-outline'} size={32} color="#F39C12" />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.inputBox, { color: textMain, borderColor: textSub, height: 70 }]}
              placeholder="Professionalism, payment, access to home..."
              placeholderTextColor={textSub}
              value={customerReviewText}
              onChangeText={setCustomerReviewText}
              multiline
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setCustomerReviewVisible(false)} style={styles.btnCancel}>
                <Text style={{ color: textSub, fontWeight: 'bold' }}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnSubmit, { backgroundColor: '#0D7377' }]}
                onPress={() => {
                  if (!customerReviewTarget) return;
                  submitProviderReviewOfCustomer(
                    customerReviewTarget.id,
                    customerStars,
                    customerReviewText || `Rated ${customerStars}/5`
                  );
                  recordCustomerReviewReceived(
                    customerStars,
                    customerReviewText,
                    customerReviewTarget.id
                  );
                  setCustomerReviewVisible(false);
                  showAlert('Thanks', 'Customer trust score updated.');
                }}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Recovery Modal (Post-Cancel) ──────────────────────────────────── */}
      <Modal visible={recoveryVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>
            <View style={{ alignItems: 'center', marginBottom: 16 }}>
              <View style={{ backgroundColor: 'rgba(243,156,18,0.1)', padding: 12, borderRadius: 30 }}>
                <Ionicons name="search" size={24} color="#F39C12" />
              </View>
              <Text style={[styles.modalTitle, { color: textMain, marginTop: 12 }]}>Find a replacement?</Text>
              <Text style={{ color: textSub, textAlign: 'center' }}>
                We're sorry your booking for {recoveryTarget?.service_type} was cancelled. Here are the top 3 available pros in your area:
              </Text>
            </View>

            {alternates.map((alt, idx) => (
              <TouchableOpacity 
                key={alt.name} 
                style={[styles.altCard, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8F9FA' }]}
                onPress={() => {
                  setRecoveryVisible(false);
                  router.push({
                    pathname: '/chat',
                    params: { prefill: `I need a ${recoveryTarget?.service_type} pro like ${alt.name}.` }
                  });
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: textMain, fontWeight: '700' }}>{alt.name}</Text>
                  <Text style={{ color: textSub, fontSize: 11 }}>{alt.bio}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                    <Ionicons name="star" size={12} color="#F39C12" />
                    <Text style={{ color: textMain, fontWeight: 'bold' }}>{alt.rating}</Text>
                  </View>
                  <Text style={{ color: '#0D7377', fontSize: 11, fontWeight: '700', marginTop: 4 }}>SELECT</Text>
                </View>
              </TouchableOpacity>
            ))}

            <TouchableOpacity 
              onPress={() => setRecoveryVisible(false)} 
              style={{ padding: 12, alignItems: 'center', marginTop: 10 }}
            >
              <Text style={{ color: textSub, fontWeight: 'bold' }}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Rating Modal ───────────────────────────────────────────────────── */}
      <Modal visible={ratingVisible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: textMain }]}>Rate Service</Text>

            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 20 }}>
              {[1, 2, 3, 4, 5].map(s => (
                <TouchableOpacity key={s} onPress={() => setStars(s)}>
                  <Ionicons
                    name={s <= stars ? 'star' : 'star-outline'}
                    size={32}
                    color="#F39C12"
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[styles.inputBox, { color: textMain, borderColor: textSub, height: 80 }]}
              placeholder="How was your experience?"
              placeholderTextColor={textSub}
              value={feedbackText}
              onChangeText={setFeedbackText}
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setRatingVisible(false)} style={styles.btnCancel}>
                <Text style={{ color: textSub, fontWeight: 'bold' }}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btnSubmit, { backgroundColor: '#2ECC71' }]}
                onPress={submitRating}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>Submit Feedback</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: 64,
    paddingBottom: 24,
    paddingHorizontal: 20,
    backgroundColor: '#0F172A',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  headerTitle: { fontSize: 24, fontWeight: '900', letterSpacing: 0.5 },
  emptyState: { alignItems: 'center', marginTop: 100, paddingHorizontal: 40 },
  bookBtn: { backgroundColor: '#14FFEC', paddingHorizontal: 30, paddingVertical: 14, borderRadius: 16, marginTop: 24 },
  bookBtnTxt: { color: '#000', fontWeight: '900', fontSize: 16 },
  card: {
    borderRadius: 24,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3, shadowRadius: 15,
    elevation: 8,
  },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  serviceType: { fontSize: 18, fontWeight: '900', marginBottom: 6, letterSpacing: 0.5 },
  providerName: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  detailsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  refundChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(46, 204, 113, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginTop: 4, marginBottom: 4 },
  additionalWorkBox: { padding: 14, borderRadius: 16, borderWidth: 1, marginTop: 14 },
  miniBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 20 },
  modalBox: { borderRadius: 28, padding: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modalTitle: { fontSize: 22, fontWeight: '900', marginBottom: 8 },
  catChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  inputBox: { backgroundColor: 'rgba(0,0,0,0.2)', borderWidth: 1, borderRadius: 16, padding: 14, fontSize: 15, textAlignVertical: 'top', marginTop: 10 },
  evidenceAddBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  mockPhotoBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: 16, borderStyle: 'dashed', borderWidth: 1.5, marginTop: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 24 },
  btnCancel: { padding: 14 },
  btnSubmit: { backgroundColor: '#E74C3C', paddingHorizontal: 24, paddingVertical: 14, borderRadius: 16 },
  refundCard: { padding: 16, borderRadius: 20, borderWidth: 1, marginVertical: 16, alignSelf: 'stretch' },
  refundRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  altCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 18, marginBottom: 10 },
});
