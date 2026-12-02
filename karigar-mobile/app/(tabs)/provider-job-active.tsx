import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Linking, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStore } from '../../store';
import { scheduleLocalNotification } from '../../services/pushNotifications';
import { PricingModel } from '../../services/pricing';
import { showAlert } from '../../services/alert';

type Stage = 'accepted' | 'arrived' | 'started' | 'completed' | 'cancelled';

export default function ProviderJobActiveScreen() {
  const router = useRouter();
  const {
    theme,
    providerActiveJob,
    setProviderActiveJob,
    addBooking,
    calculateProviderScore,
    recomputeProviderDashboard,
    notificationsEnabled,
    requestAdditionalWork,
    bookingHistory,
    addTraceStep,
  } = useStore();

  const [quoteAmount, setQuoteAmount] = React.useState('');
  const [quoteDetails, setQuoteDetails] = React.useState('');
  const [showForms, setShowForms] = React.useState(false);
  const [ratingVisible, setRatingVisible] = React.useState(false);
  const [stars, setStars] = React.useState(5);
  const [feedback, setFeedback] = React.useState('');

  // Get current booking metadata for pricing model
  const bookingData = bookingHistory.find(b => b.id === providerActiveJob?.id);
  const pricingModel = bookingData?.pricingModel || PricingModel.Fixed;

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.55)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#fff';

  const [stage, setStage] = React.useState<Stage | 'inspecting'>(() => {
    if (!providerActiveJob) return 'accepted';
    if (providerActiveJob.status === 'arrived') return 'arrived';
    if (providerActiveJob.status === 'active') return 'started';
    if (providerActiveJob.status === 'awaiting_quote_approval') return 'inspecting';
    return 'accepted';
  });

  React.useEffect(() => {
    if (!providerActiveJob) return;
    if (providerActiveJob.status === 'arrived' && stage === 'accepted') setStage('arrived');
    if (providerActiveJob.status === 'active' && stage !== 'started') setStage('started');
    if (providerActiveJob.status === 'awaiting_quote_approval' && stage !== 'inspecting') setStage('inspecting');
  }, [providerActiveJob?.status]);

  const [priceInsp, setPriceInsp] = React.useState('');
  const [priceVisit, setPriceVisit] = React.useState('');
  const [priceSetup, setPriceSetup] = React.useState('');
  const [priceParts, setPriceParts] = React.useState('');

  if (!providerActiveJob) {
    return (
      <View style={[styles.container, { backgroundColor: bg, justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Ionicons name="briefcase-outline" size={64} color={textSub} />
        <Text style={{ color: textMain, fontWeight: '900', fontSize: 18, marginTop: 16 }}>No active job</Text>
        <TouchableOpacity style={styles.cta} onPress={() => router.replace('/(tabs)/provider-home')}>
          <Text style={{ color: '#fff', fontWeight: '900' }}>Go to Provider Home</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const finish = async (status: 'completed' | 'cancelled') => {
    if (status === 'completed' && !ratingVisible) {
      setRatingVisible(true);
      return;
    }
    
    useStore.getState().updateBookingStatus(providerActiveJob.id, status);
    addBooking({
      ...bookingData,
      id: providerActiveJob.id,
      provider_name: 'You',
      service_type: providerActiveJob.serviceType,
      status,
      createdAt: new Date().toISOString(),
    } as any);
    
    if (status === 'completed') {
      addTraceStep('booking', `Job ${providerActiveJob.id} marked complete.`, 300);
      await scheduleLocalNotification('Service complete ✅', `Marked complete. Rs ${providerActiveJob.budget} earned.`, { enabled: notificationsEnabled });
    }
    setProviderActiveJob(null);
    recomputeProviderDashboard();
    calculateProviderScore();
    router.replace('/(tabs)/provider-jobs');
  };

  const handleSendQuote = () => {
    const p1 = parseFloat(priceInsp) || 0;
    const p2 = parseFloat(priceVisit) || 0;
    const p3 = parseFloat(priceSetup) || 0;
    const p4 = parseFloat(priceParts) || 0;
    const total = p1 + p2 + p3 + p4;
    
    if (total <= 0) {
      showAlert('Invalid Amount', 'Please enter at least one charge.');
      return;
    }

    const breakdown = {
      inspection: p1,
      visit: p2,
      setup: p3,
      parts: p4,
      total
    };

    requestAdditionalWork(providerActiveJob.id, { 
      amountPkr: total, 
      details: quoteDetails || 'Itemized service quote',
      breakdown 
    } as any);

    addTraceStep('negotiation', `Provider submitted Rs ${total} itemized quote.`, 500);
    showAlert('Quote Sent', `Rs ${total} quote sent to customer for approval.`);
    setPriceInsp(''); setPriceVisit(''); setPriceSetup(''); setPriceParts('');
    setQuoteDetails('');
    setShowForms(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ color: textMain, fontWeight: '900', fontSize: 16 }}>Job Management</Text>
          <Text style={{ color: textSub, fontSize: 11 }}>{providerActiveJob.serviceType.replace('_', ' ')}</Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/provider-customer-chat')} style={styles.iconBtn}>
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#0D7377" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} bounces={false}>
        {/* Map mock */}
        <View style={[styles.map, { backgroundColor: isDark ? '#1C1C24' : '#E8ECEF' }]}>
          <View style={[styles.gridLine, { top: '20%' }]} />
          <View style={[styles.gridLine, { top: '50%' }]} />
          <View style={[styles.gridLine, { top: '80%' }]} />
          <View style={[styles.gridLineVertical, { left: '30%' }]} />
          <View style={[styles.gridLineVertical, { left: '70%' }]} />
          <View style={styles.providerMarker}>
            <Ionicons name="car" size={22} color="#fff" />
          </View>
          <View style={styles.customerMarker}>
            <Ionicons name="home" size={22} color="#fff" />
          </View>
          <View style={styles.routeLine} />
        </View>

        <View style={[styles.sheet, { backgroundColor: cardBg }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: textMain, fontWeight: '900', fontSize: 20 }}>
                {providerActiveJob.customerName}
              </Text>
              <Text style={{ color: textSub, marginTop: 4 }}>
                📍 {providerActiveJob.locationLabel}
              </Text>
            </View>
            <TouchableOpacity style={styles.phoneBtn} onPress={() => Linking.openURL('tel:+923001234567')}>
              <Ionicons name="call" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* Pricing Display */}
          <View style={{ marginBottom: 15 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: textSub, fontSize: 13 }}>Your Base Earning</Text>
              <Text style={{ color: '#fff', fontWeight: '900', fontSize: 22 }}>Rs {providerActiveJob.budget}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
              <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>Platform Fee (9%)</Text>
              <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>+ Rs {Math.round(providerActiveJob.budget * 0.09)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
              <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '700' }}>Customer Total Payment</Text>
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>Rs {Math.round(providerActiveJob.budget * 1.09)}</Text>
            </View>
          </View>

          {/* Breakdown Section */}
          {(providerActiveJob.breakdown || providerActiveJob.additionalWork?.breakdown) && (
            <View style={{ backgroundColor: 'rgba(13, 115, 119, 0.1)', padding: 16, borderRadius: 18, marginBottom: 15, borderWidth: 1, borderColor: 'rgba(13, 115, 119, 0.2)' }}>
              <Text style={{ color: '#14FFEC', fontWeight: '900', fontSize: 11, letterSpacing: 1, marginBottom: 10 }}>APPROVED BREAKDOWN</Text>
              {(() => {
                const bd = providerActiveJob.breakdown || providerActiveJob.additionalWork?.breakdown;
                if (!bd) return null;
                return (
                  <View style={{ gap: 6 }}>
                    {(bd.inspection || 0) > 0 && <View style={styles.miniRow}><Text style={styles.miniLabel}>Inspection</Text><Text style={styles.miniVal}>Rs {bd.inspection}</Text></View>}
                    {(bd.visit || 0) > 0 && <View style={styles.miniRow}><Text style={styles.miniLabel}>Visit/Travel</Text><Text style={styles.miniVal}>Rs {bd.visit}</Text></View>}
                    {(bd.setup || 0) > 0 && <View style={styles.miniRow}><Text style={styles.miniLabel}>Setup Fee</Text><Text style={styles.miniVal}>Rs {bd.setup}</Text></View>}
                    {(bd.parts || 0) > 0 && <View style={styles.miniRow}><Text style={styles.miniLabel}>Parts/Addl.</Text><Text style={styles.miniVal}>Rs {bd.parts}</Text></View>}
                    <View style={[styles.miniRow, { marginTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 6 }]}>
                      <Text style={[styles.miniLabel, { color: '#fff' }]}>NET BUDGET</Text>
                      <Text style={[styles.miniVal, { color: '#14FFEC', fontSize: 13 }]}>Rs {bd.total}</Text>
                    </View>
                  </View>
                );
              })()}
            </View>
          )}

          <View style={styles.divider} />

          <View style={styles.stageRow}>
             {(['accepted', 'arrived', 'started', 'completed'] as Stage[]).map((s) => {
                const active = stage === s || (stage === 'inspecting' && s === 'arrived');
                const color = active ? '#0D7377' : textSub;
                return (
                  <View key={s} style={[styles.stagePill, { borderColor: active ? '#0D7377' : 'rgba(150,150,150,0.2)' }]}>
                    <Text style={{ color, fontWeight: '900', fontSize: 10 }}>{s.toUpperCase()}</Text>
                  </View>
                );
             })}
          </View>

          <View style={styles.actions}>
            {stage === 'accepted' && (
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#3498DB' }]} onPress={() => setStage('arrived')}>
                <Text style={styles.btnTxt}>I Have Arrived</Text>
              </TouchableOpacity>
            )}

            {(stage === 'arrived' || stage === 'inspecting') && (
              <View style={{ width: '100%', gap: 10 }}>
                <TouchableOpacity style={[styles.btn, { backgroundColor: '#0D7377' }]} onPress={() => setStage('started')}>
                  <Text style={styles.btnTxt}>Start Work</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, { backgroundColor: '#F39C12' }]} onPress={() => setShowForms(!showForms)}>
                  <Text style={styles.btnTxt}>{showForms ? 'Hide Pricing Tools' : 'Pricing & Quotes'}</Text>
                </TouchableOpacity>
              </View>
            )}

            {stage === 'started' && (
              <View style={{ width: '100%', gap: 10 }}>
                <TouchableOpacity style={[styles.btn, { backgroundColor: '#2ECC71' }]} onPress={() => finish('completed')}>
                  <Text style={styles.btnTxt}>Mark as Completed</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.btn, { backgroundColor: '#F39C12' }]} onPress={() => setShowForms(!showForms)}>
                  <Text style={styles.btnTxt}>{showForms ? 'Hide Pricing Tools' : 'Pricing & Quotes'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {showForms && (
            <View style={{ marginTop: 20 }}>
              <View style={styles.formCard}>
                <Text style={{ color: '#F39C12', fontWeight: '900', fontSize: 13, marginBottom: 15 }}>💰 ITEMIZED PRICE QUOTE</Text>
                
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Inspection</Text>
                  <TextInput style={styles.input} placeholder="0" placeholderTextColor={textSub} keyboardType="numeric" value={priceInsp} onChangeText={setPriceInsp} />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Visit/Travel</Text>
                  <TextInput style={styles.input} placeholder="0" placeholderTextColor={textSub} keyboardType="numeric" value={priceVisit} onChangeText={setPriceVisit} />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Setup Fee</Text>
                  <TextInput style={styles.input} placeholder="0" placeholderTextColor={textSub} keyboardType="numeric" value={priceSetup} onChangeText={setPriceSetup} />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Parts/Labor</Text>
                  <TextInput style={styles.input} placeholder="0" placeholderTextColor={textSub} keyboardType="numeric" value={priceParts} onChangeText={setPriceParts} />
                </View>

                <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(150,150,150,0.1)', marginTop: 10, paddingTop: 10, marginBottom: 15 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: textMain, fontWeight: '900' }}>TOTAL QUOTE</Text>
                    <Text style={{ color: '#14FFEC', fontWeight: '900', fontSize: 18 }}>Rs {(parseFloat(priceInsp)||0) + (parseFloat(priceVisit)||0) + (parseFloat(priceSetup)||0) + (parseFloat(priceParts)||0)}</Text>
                  </View>
                </View>

                <TextInput
                  style={[styles.input, { height: 60 }]}
                  placeholder="Additional details/notes..."
                  placeholderTextColor={textSub}
                  multiline
                  value={quoteDetails}
                  onChangeText={setQuoteDetails}
                />
                <TouchableOpacity style={styles.sendBtn} onPress={handleSendQuote}>
                   <Ionicons name="send" size={16} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={{ color: '#fff', fontWeight: '900' }}>Send Quote to Customer</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TouchableOpacity style={[styles.btn, { marginTop: 30, backgroundColor: '#E74C3C20', borderWidth: 1, borderColor: '#E74C3C' }]} onPress={() => finish('cancelled')}>
            <Text style={{ color: '#E74C3C', fontWeight: '900' }}>Cancel Job</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ── Rating Modal ─────────────────────────────────────────────────── */}
      <Modal visible={ratingVisible} transparent animationType="slide">
        <View style={styles.overlay}>
           <View style={[styles.modalBox, { backgroundColor: isDark ? '#1a1a24' : '#fff' }]}>
              <Text style={[styles.modalTitle, { color: textMain }]}>Rate {providerActiveJob.customerName}</Text>
              <Text style={{ color: textSub, marginBottom: 12 }}>How was the customer's professionalism and payment?</Text>
              
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 20 }}>
                {[1, 2, 3, 4, 5].map(s => (
                  <TouchableOpacity key={s} onPress={() => setStars(s)}>
                    <Ionicons name={s <= stars ? 'star' : 'star-outline'} size={32} color="#F39C12" />
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
                placeholder="Share your feedback..."
                placeholderTextColor={textSub}
                multiline
                value={feedback}
                onChangeText={setFeedback}
              />

              <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
                <TouchableOpacity style={[styles.modalBtn, { backgroundColor: 'transparent' }]} onPress={() => setRatingVisible(false)}>
                  <Text style={{ color: textSub, fontWeight: '900' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.modalBtn, { backgroundColor: '#2ECC71' }]} 
                  onPress={() => {
                    setRatingVisible(false);
                    // Finalize the job
                    useStore.getState().recordProviderReviewOfCustomer?.(providerActiveJob.id, stars, feedback);
                    finish('completed');
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '900' }}>Submit & Finish</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 50, paddingBottom: 12, paddingHorizontal: 14, borderBottomWidth: 1 },
  iconBtn: { padding: 6, width: 36, alignItems: 'center' },
  map: { height: 250, justifyContent: 'center', alignItems: 'center' },
  providerMarker: { position: 'absolute', top: '28%', left: '30%', backgroundColor: '#3498DB', padding: 8, borderRadius: 20 },
  customerMarker: { position: 'absolute', bottom: '22%', right: '28%', backgroundColor: '#E74C3C', padding: 8, borderRadius: 20 },
  routeLine: { position: 'absolute', width: '70%', height: 6, backgroundColor: '#0D737780', borderRadius: 3, transform: [{ rotate: '-18deg' }] },
  gridLine: { position: 'absolute', width: '100%', height: 4, backgroundColor: 'rgba(150,150,150,0.10)' },
  gridLineVertical: { position: 'absolute', height: '100%', width: 4, backgroundColor: 'rgba(150,150,150,0.10)' },
  sheet: { flex: 1, padding: 18, paddingBottom: 60, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, borderTopColor: 'rgba(150,150,150,0.10)', minHeight: 600 },
  phoneBtn: { backgroundColor: '#2ECC71', width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  divider: { height: 1, backgroundColor: 'rgba(150,150,150,0.1)', marginVertical: 15 },
  stageRow: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  stagePill: { borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  actions: { marginTop: 20, gap: 12 },
  btn: { width: '100%', paddingVertical: 16, borderRadius: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  btnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  formCard: { padding: 16, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.03)', borderWidth: 1, borderColor: 'rgba(150,150,150,0.1)' },
  input: { backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 10, padding: 12, marginBottom: 10, color: '#fff' },
  inputGroup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  inputLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: '700' },
  sendBtn: { backgroundColor: '#0D7377', paddingVertical: 12, borderRadius: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  miniRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  miniLabel: { color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: '700' },
  miniVal: { color: '#fff', fontSize: 11, fontWeight: '700' },
  cta: { backgroundColor: '#0D7377', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 14, marginTop: 18 },
  empty: { borderRadius: 16, padding: 22, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(150,150,150,0.10)' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  modalBox: { borderRadius: 24, padding: 24, alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '900', marginBottom: 8 },
  modalBtn: { flex: 1, height: 50, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
});
