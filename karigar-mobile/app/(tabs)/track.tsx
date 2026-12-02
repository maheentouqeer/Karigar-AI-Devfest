import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Linking, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';
import { scheduleLocalNotification } from '../../services/pushNotifications';
import { sendWhatsApp } from '../../services/messaging';

const GRID_ROWS = 5;
const GRID_COLS = 5;

const PIPELINE_STAGES = [
  { id: 'accepted', label: 'Accepted', icon: 'checkmark-circle' as const },
  { id: 'confirmed', label: 'Confirmed', icon: 'checkmark-circle' as const },
  { id: 'enroute', label: 'En route', icon: 'car' as const },
  { id: 'arrived', label: 'Arrived', icon: 'location' as const },
  { id: 'working', label: 'In progress', icon: 'construct' as const },
  { id: 'done', label: 'Completed', icon: 'ribbon' as const },
];

function DashedRoute({ height }: { height: number }) {
  const segments = Math.max(3, Math.floor(height / 14));
  return (
    <View style={[styles.routeContainer, { height }]}>
      {Array.from({ length: segments }).map((_, i) => (
        <View key={i} style={styles.routeDash} />
      ))}
    </View>
  );
}

export default function TrackScreen() {
  const router = useRouter();
  const {
    currentBooking, theme, providerPhone, customerPhone,
    notificationsEnabled, role, providerActiveJob,
    selectedProvider, userName, bookingHistory, addBooking,
  } = useStore();

  const isProvider = role === 'provider';
  const [eta, setEta] = useState(12);
  const [status, setStatus] = useState('On the way');
  const [pipelineIdx, setPipelineIdx] = useState(1);
  const [callSheetOpen, setCallSheetOpen] = useState(false);
  const enRouteNotified = React.useRef(false);

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF';

  // Role-based labels
  const activeBooking = bookingHistory.find((b) => b.status === 'confirmed' || b.status === 'active' || b.status === 'arrived' || b.status === 'in_progress') || currentBooking;
  
  const currentStatus = activeBooking?.status || 'confirmed';

  useEffect(() => {
    let idx = 0;
    let label = 'Confirmed';
    if (currentStatus === 'accepted') { idx = 0; label = 'Job Accepted'; }
    else if (currentStatus === 'confirmed') { idx = 1; label = 'Confirmed'; }
    else if (currentStatus === 'enroute' || currentStatus === 'active') { idx = 2; label = 'On the way'; }
    else if (currentStatus === 'arrived') { idx = 3; label = 'Arrived'; }
    else if (currentStatus === 'in_progress') { idx = 4; label = 'In progress'; }
    else if (currentStatus === 'completed' || currentStatus === 'done') { idx = 5; label = 'Completed'; }
    
    setPipelineIdx(idx);
    setStatus(label);
  }, [currentStatus]);

  const otherPersonName = isProvider
    ? (providerActiveJob?.customerName || 'Customer')
    : (activeBooking?.provider_name || selectedProvider?.name || 'Provider');

  const otherPersonRole = isProvider ? 'Customer' : 'Provider';
  const phoneNumber = isProvider ? (customerPhone || '+923001234567') : (providerPhone || '+923001234567');
  const serviceType = isProvider
    ? (providerActiveJob?.serviceType || 'Service')
    : (activeBooking?.service_type || 'Service');
  const locationLabel = isProvider
    ? (providerActiveJob?.locationLabel || 'Customer Location')
    : (activeBooking?.slot_time || 'ASAP');
  const agreedPrice = isProvider
    ? (providerActiveJob?.budget || 0)
    : (activeBooking?.agreed_price || 0);

  const isFreelancer = serviceType.toLowerCase() === 'freelancer';
  const hasActiveTracking = isProvider ? !!providerActiveJob : !!activeBooking;

  const distanceKm = Math.max(0.3, eta * 0.35).toFixed(1);
  const routeHeight = Math.min(220, Math.max(80, eta * 12 + 60));

  useEffect(() => {
    if (!hasActiveTracking) return;
    if (!enRouteNotified.current && notificationsEnabled) {
      enRouteNotified.current = true;
      scheduleLocalNotification(
        isProvider ? 'Navigating to customer' : 'Provider en route',
        isProvider
          ? `Navigate to ${otherPersonName}. ETA ~${eta} min.`
          : `${otherPersonName} is on the way. ETA ~${eta} min.`,
        { enabled: notificationsEnabled }
      );
    }
    // Only count down if NOT arrived/started
    if (currentStatus === 'arrived' || currentStatus === 'in_progress' || currentStatus === 'completed') {
      setEta(0);
      return;
    }
    const timer = setTimeout(() => setEta((e) => Math.max(0, e - 1)), 5000);
    return () => clearTimeout(timer);
  }, [eta, hasActiveTracking, notificationsEnabled, currentStatus]);

  const renderMap = () => (
    <View style={[styles.mapMock, { backgroundColor: isDark ? '#1C1C24' : '#E8ECEF' }]}>
      {Array.from({ length: GRID_ROWS }).map((_, row) => (
        <View key={`r-${row}`} style={[styles.gridRowLine, { top: `${((row + 1) / (GRID_ROWS + 1)) * 100}%` }]} />
      ))}
      <View style={[styles.homeMarker, { bottom: '18%', left: '22%' }]}>
        <Ionicons name={isProvider ? 'car' : 'home'} color="#fff" size={22} />
      </View>
      <View style={[styles.providerMarkerWrap, { top: `${12 + (12 - eta) * 2}%`, right: '24%' }]}>
        <View style={[styles.providerMarker, { backgroundColor: isProvider ? '#E74C3C' : '#3498DB' }]}>
          <Ionicons name={isProvider ? 'person' : 'car'} color="#fff" size={22} />
        </View>
      </View>
      <View style={styles.routeWrap}>
        <DashedRoute height={routeHeight} />
      </View>
      <View style={styles.distancePill}>
        <Ionicons name="navigate" size={14} color="#0D7377" />
        <Text style={{ color: '#111', fontWeight: '800', marginLeft: 6 }}>{currentStatus === 'confirmed' || currentStatus === 'enroute' ? `${distanceKm} km away` : 'At location'}</Text>
      </View>
    </View>
  );

  const renderMilestones = () => (
    <View style={[styles.milestoneBox, { backgroundColor: isDark ? '#1C1C24' : '#E8ECEF', padding: 24, flex: 1 }]}>
      <Text style={{ color: textMain, fontSize: 22, fontWeight: '900', marginBottom: 6 }}>Project Milestones</Text>
      <Text style={{ color: textSub, fontSize: 13, marginBottom: 24 }}>Progress tracking for {otherPersonName}</Text>
      {(activeBooking?.milestones || [
        { title: 'Project Kickoff', amountPkr: 1000, status: 'completed' },
        { title: 'Mid-way Progress', amountPkr: 1000, status: 'pending' },
        { title: 'Final Handover', amountPkr: 1000, status: 'pending' },
      ]).map((m: any, i: number) => (
        <View key={i} style={styles.milestoneRow}>
          <View style={[styles.milestoneDot, { backgroundColor: m.status === 'completed' ? '#2ECC71' : 'rgba(150,150,150,0.3)' }]}>
            {m.status === 'completed' && <Ionicons name="checkmark" size={16} color="#fff" />}
          </View>
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Text style={{ color: textMain, fontWeight: '700' }}>{m.title}</Text>
            <Text style={{ color: textSub, fontSize: 11 }}>Rs {m.amountPkr} • {m.status.toUpperCase()}</Text>
          </View>
        </View>
      ))}
    </View>
  );

  if (!hasActiveTracking) {
    return (
      <ScrollView style={[styles.container, { backgroundColor: bg }]} contentContainerStyle={{ padding: 20 }}>
        <Text style={{ color: textMain, fontSize: 20, fontWeight: '900', marginBottom: 24 }}>No active tracking</Text>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/(tabs)')}>
          <Text style={{ color: '#0D7377', fontWeight: 'bold' }}>Find a Service</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      {isFreelancer ? renderMilestones() : renderMap()}

      <View style={[styles.sheet, { backgroundColor: cardBg }]}>
        <View style={styles.pipelineRow}>
          {PIPELINE_STAGES.map((stage, i) => {
            const active = i <= pipelineIdx;
            const current = i === pipelineIdx;
            return (
              <View key={stage.id} style={styles.pipelineStep}>
                <View style={[styles.pipelineDot, active && { backgroundColor: '#0D7377' }]}>
                  <Ionicons name={stage.icon} size={14} color={active ? '#fff' : textSub} />
                </View>
                <Text style={{ color: current ? '#0D7377' : textSub, fontSize: 9, marginTop: 4 }}>{stage.label}</Text>
              </View>
            );
          })}
        </View>

        <Text style={[styles.etaText, { color: textMain, marginTop: 20 }]}>
          {eta > 0 ? `${eta} mins away` : 'Arrived'}
        </Text>
        <Text style={[styles.statusText, { color: '#3498DB' }]}>{status}</Text>

        <View style={styles.actionGrid}>
          {isProvider ? (
            <>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#0D7377' }]} onPress={() => router.push('/provider-job-active')}>
                <Ionicons name="briefcase" size={20} color="#fff" />
                <Text style={styles.actionBtnTxt}>Manage Job</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#3498DB' }]} onPress={() => router.push('/provider-customer-chat')}>
                <Ionicons name="chatbubble" size={20} color="#fff" />
                <Text style={styles.actionBtnTxt}>Chat</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#2ECC71' }]} onPress={() => setCallSheetOpen(true)}>
                <Ionicons name="call" size={20} color="#fff" />
                <Text style={styles.actionBtnTxt}>Call</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#3498DB' }]} onPress={() => router.push('/provider-customer-chat')}>
                <Ionicons name="chatbubble" size={20} color="#fff" />
                <Text style={styles.actionBtnTxt}>Message</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <Modal visible={callSheetOpen} transparent animationType="slide">
        <View style={styles.sheetBg}>
          <View style={[styles.callSheet, { backgroundColor: cardBg }]}>
             <TouchableOpacity 
               style={styles.callOpt} 
               onPress={() => {
                 setCallSheetOpen(false);
                 Linking.openURL(`tel:${phoneNumber}`);
               }}
             >
               <Text style={{ color: textMain, fontWeight: 'bold' }}>Call via Phone {phoneNumber}</Text>
             </TouchableOpacity>
             <TouchableOpacity style={[styles.callOpt, { marginTop: 10 }]} onPress={() => setCallSheetOpen(false)}>
               <Text style={{ color: textSub }}>Cancel</Text>
             </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapMock: { flex: 1, position: 'relative', overflow: 'hidden' },
  gridRowLine: { position: 'absolute', width: '100%', height: 1, backgroundColor: 'rgba(150,150,150,0.1)' },
  homeMarker: { position: 'absolute', alignItems: 'center', backgroundColor: '#0D7377', padding: 8, borderRadius: 20 },
  providerMarkerWrap: { position: 'absolute', alignItems: 'center' },
  providerMarker: { padding: 8, borderRadius: 20 },
  routeWrap: { position: 'absolute', left: '38%', bottom: '22%', alignItems: 'center' },
  routeContainer: { width: 6, alignItems: 'center', justifyContent: 'space-between' },
  routeDash: { width: 4, height: 6, backgroundColor: '#3498DB', borderRadius: 2, opacity: 0.5 },
  distancePill: { position: 'absolute', top: 50, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  sheet: { padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24, elevation: 10 },
  pipelineRow: { flexDirection: 'row', justifyContent: 'space-between' },
  pipelineStep: { alignItems: 'center' },
  pipelineDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(150,150,150,0.2)', justifyContent: 'center', alignItems: 'center' },
  etaText: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  statusText: { fontSize: 14, fontWeight: 'bold', textAlign: 'center', marginTop: 4, marginBottom: 20 },
  actionGrid: { flexDirection: 'row', gap: 12 },
  actionBtn: { flex: 1, padding: 14, borderRadius: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 },
  actionBtnTxt: { color: '#fff', fontWeight: 'bold' },
  secondaryBtn: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#0D7377', alignItems: 'center' },
  sheetBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  callSheet: { padding: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  callOpt: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(150,150,150,0.2)', alignItems: 'center' },
  milestoneBox: { flex: 1 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 30, position: 'relative' },
  milestoneDot: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', zIndex: 2 },
  milestoneConnector: { position: 'absolute', top: 32, left: 15, width: 2, height: 30, backgroundColor: 'rgba(150,150,150,0.2)', zIndex: 1 },
});
