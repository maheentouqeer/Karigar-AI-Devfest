import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { getProviderSlots } from '../services/api';
import { scheduleLocalNotification } from '../services/pushNotifications';

export default function NegotiationScreen() {
  const router = useRouter();
  const { selectedProvider, currentResponse, setCurrentBooking, setPreferredSlot, theme, preferredSlot, notificationsEnabled } = useStore();
  const negotiation = currentResponse?.negotiation_result;
  const serviceTypeId = currentResponse?.service_type || selectedProvider?.service_types?.[0] || '';

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF';

  const customerBudget = currentResponse?.budget ?? 500;
  const providerRate = selectedProvider?.base_rate_pkr ?? 800;
  const providerName = selectedProvider?.name ?? 'Provider';

  const gap = providerRate - customerBudget;
  const aiOptions = negotiation?.options || [];

  // Helper to find specific AI option or fallback to calculated
  const getOption = (type: 'scope' | 'time' | 'quality') => {
    const aiOpt = aiOptions.find(o => o.type === type);
    if (aiOpt) return { price: aiOpt.price, desc_en: aiOpt.offer_en, desc_ur: aiOpt.offer_urdu };
    
    // Fallback multipliers
    const multipliers = { scope: 0.7, time: 0.85, quality: 1.0 };
    const price = Math.round(providerRate * multipliers[type]);
    const desc = type === 'scope' ? 'Reduce scope to essential tasks.' : type === 'time' ? 'Schedule for a tomorrow morning.' : 'Accept professional standard rate.';
    return { price, desc_en: desc, desc_ur: '' };
  };

  const scopeOpt = getOption('scope');
  const timeOpt = getOption('time');
  const qualityOpt = getOption('quality');

  const [selectedOption, setOption] = useState<'scope' | 'time' | 'quality' | null>(null);
  const [selectedPrice, setSelectedPrice] = useState(providerRate);

  const [selectedDay, setSelectedDay] = useState<'Urgent' | 'Today' | 'Tomorrow' | 'Later'>('Today');
  const [selectedSlot, setSelectedSlot] = useState(preferredSlot || '10:00 AM');
  const [slotOptions, setSlotOptions] = useState(['09:00 AM', '11:00 AM', '02:00 PM', '04:00 PM', '06:00 PM']);

  const handleAccept = async () => {
    let finalSlot = "";
    if (selectedOption === 'time') {
      finalSlot = "Tomorrow Morning";
    } else {
      const timePart = selectedSlot.replace(/^(Urgent|Today|Tomorrow|Later|ASAP):\s*/i, '');
      finalSlot = `${selectedDay}: ${timePart}`;
    }

    setPreferredSlot(finalSlot);
    const resolvedUrgency = serviceTypeId === 'tutoring' ? 5 : (selectedOption === 'scope' ? 3 : (selectedDay === 'Urgent' ? 5 : 3));

    setCurrentBooking({
      id: `KAI-${Date.now()}`,
      provider_name: providerName,
      service_type: currentResponse?.service_type || 'Service',
      agreed_price: selectedPrice,
      status: 'confirmed',
      slot_time: finalSlot,
      urgency: resolvedUrgency
    });
    router.push('/confirm');
  };

  useEffect(() => {
    const pid = selectedProvider?.id;
    if (!pid) return;
    getProviderSlots(pid, new Date().toISOString().slice(0, 10)).then((data) => {
      const slots = (data.slots || [])
        .filter((s: { available?: boolean }) => s.available !== false)
        .map((s: { time: string }) => s.time);
      if (slots.length) setSlotOptions(slots);
    });
  }, [selectedProvider?.id]);

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={[styles.header, { borderBottomColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)' }]}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={textMain} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textMain }]}>AI Negotiation</Text>
      </View>

      <ScrollView style={styles.content}>
        <Text style={[styles.subtitle, { color: textSub }]}>Discussing details with {providerName}</Text>

        <View style={styles.optionContainer}>
          {/* Option A: Contextual Scope Reduction */}
          <TouchableOpacity 
            style={[styles.optionCard, { backgroundColor: cardBg, borderColor: '#3498DB', borderWidth: selectedOption === 'scope' ? 3 : 1.5 }]}
            onPress={() => {
               setSelectedPrice(scopeOpt.price);
               setOption('scope');
            }}
          >
            <View style={styles.optionHeader}>
              <Ionicons name="cut-outline" size={20} color="#3498DB" />
              <Text style={[styles.optionTitle, { color: '#3498DB' }]}>
                Option A: {scopeOpt.desc_ur ? scopeOpt.desc_ur : (serviceTypeId === 'tutoring' ? 'Reduce Sessions' : 'Scope Reduction')}
              </Text>
            </View>
            <Text style={[styles.optionDesc, { color: textSub }]}>
              {scopeOpt.desc_ur ? scopeOpt.desc_en : (serviceTypeId === 'tutoring' 
                ? '"Fewer classes." We can reduce frequency to 1-2 sessions/week to fit your budget.'
                : '"Do essentials today." We\'ll focus only on the core issue. Best if budget is tight.')}
            </Text>
            <View style={styles.optionPriceRow}>
               <Text style={[styles.priceTag, { color: textMain }]}>Rs {scopeOpt.price}</Text>
               <Ionicons name="chevron-forward" size={16} color={textSub} />
            </View>
          </TouchableOpacity>

          {/* Option B: Timing/Duration Discount */}
          <TouchableOpacity 
            style={[styles.optionCard, { backgroundColor: cardBg, borderColor: '#F39C12', borderWidth: selectedOption === 'time' ? 3 : 1.5 }]}
            onPress={() => {
               setSelectedPrice(timeOpt.price);
               setOption('time');
            }}
          >
            <View style={styles.optionHeader}>
              <Ionicons name="time-outline" size={20} color="#F39C12" />
              <Text style={[styles.optionTitle, { color: '#F39C12' }]}>
                Option B: {timeOpt.desc_ur ? timeOpt.desc_ur : (serviceTypeId === 'tutoring' ? 'Shorter Classes' : 'Off-Peak Discount')}
              </Text>
            </View>
            <Text style={[styles.optionDesc, { color: textSub }]}>
              {timeOpt.desc_ur ? timeOpt.desc_en : (serviceTypeId === 'tutoring'
                ? '"Quick review." 45-min sessions instead of full hour for a reduced rate.'
                : '"Save by waiting." Book for tomorrow morning (off-peak) for a better rate.')}
            </Text>
            <View style={styles.optionPriceRow}>
               <Text style={[styles.priceTag, { color: textMain }]}>Rs {timeOpt.price}</Text>
               <Ionicons name="chevron-forward" size={16} color={textSub} />
            </View>
          </TouchableOpacity>

          {/* Option C: Accept Full Rate */}
          <TouchableOpacity 
            style={[styles.optionCard, { backgroundColor: cardBg, borderColor: '#2ECC71', borderWidth: selectedOption === 'quality' ? 3 : 1.5 }]}
            onPress={() => {
               setSelectedPrice(qualityOpt.price);
               setOption('quality');
            }}
          >
            <View style={styles.optionHeader}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#2ECC71" />
              <Text style={[styles.optionTitle, { color: '#2ECC71' }]}>Option C: Accept Full Rate</Text>
            </View>
            <Text style={[styles.optionDesc, { color: textSub }]}>
              "No compromises." Highly recommended. {providerName} has verified credentials and 0 cancellations.
            </Text>
            <View style={styles.optionPriceRow}>
               <Text style={[styles.priceTag, { color: textMain }]}>Rs {providerRate}</Text>
               <Ionicons name="chevron-forward" size={16} color={textSub} />
            </View>
          </TouchableOpacity>
        </View>

        {selectedOption && (
          <View style={[styles.proposedCard, { backgroundColor: '#0D737720', borderColor: '#0D7377', borderWidth: 1, marginTop: 20 }]}>
            <Text style={{ color: '#0D7377', fontWeight: 'bold', marginBottom: 4 }}>
              Selected: {selectedOption === 'scope' ? 'Partial Scope' : selectedOption === 'time' ? 'Tomorrow Morning' : 'Full Professional Job'}
            </Text>
            <Text style={{ color: textMain, fontSize: 32, fontWeight: '900' }}>Rs {selectedPrice}</Text>
          </View>
        )}

        <TouchableOpacity 
          style={[styles.acceptBtn, { marginTop: 24, marginBottom: 40, opacity: selectedOption ? 1 : 0.5 }]} 
          onPress={handleAccept}
          disabled={!selectedOption}
        >
          <Text style={styles.acceptBtnTxt}>Confirm Selection (Rs {selectedPrice})</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: 50, paddingBottom: 15, paddingHorizontal: 16, borderBottomWidth: 1 },
  backBtn: { padding: 4, marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16, flex: 1 },
  subtitle: { fontSize: 14, marginBottom: 20 },
  card: { padding: 16, borderRadius: 16, marginBottom: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  divider: { height: 1, backgroundColor: 'rgba(150,150,150,0.2)', marginVertical: 4 },
  proposedCard: { padding: 20, borderRadius: 16, alignItems: 'center', marginVertical: 10 },
  slotRow: { flexDirection: 'row', gap: 10 },
  slotChip: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(150,150,150,0.3)', height: 40, justifyContent: 'center' },
  acceptBtn: { backgroundColor: '#0D7377', padding: 16, borderRadius: 12, alignItems: 'center' },
  acceptBtnTxt: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  optionContainer: { gap: 12, marginTop: 10 },
  optionCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    marginBottom: 4,
  },
  optionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  optionTitle: { fontSize: 15, fontWeight: '800' },
  optionDesc: { fontSize: 12, lineHeight: 18, marginBottom: 12 },
  optionPriceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceTag: { fontSize: 18, fontWeight: '900' },
});
