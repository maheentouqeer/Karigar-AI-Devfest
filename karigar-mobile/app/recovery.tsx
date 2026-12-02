import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView,
  TouchableOpacity, ScrollView, Animated, ActivityIndicator
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';

/**
 * Enhanced Recovery Workflow for National Finals
 * 4 STAGES: Apology -> Compensation -> Agent Trace -> New Provider Discovery
 */

const RECOVERY_STEPS = [
  { label: 'Penalizing Ali AC Services (−15 trust points)', delay: 1000 },
  { label: 'Re-ranking remaining providers...', delay: 2000 },
  { label: 'Checking availability for same slot...', delay: 3000 },
  { label: 'Session context preserved: G-13 AC Repair', delay: 4000 },
  { label: 'Found: Tariq AC Expert ✓', delay: 5000 },
];

export default function RecoveryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { theme } = useStore();
  
  const [phase, setPhase] = useState<'apology' | 'compensation' | 'trace' | 'match'>('apology');
  const [visibleTraceSteps, setVisibleTraceSteps] = useState(0);
  
  const isDark = theme === 'dark' || true;
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const cardBg = isDark ? '#161625' : '#FFFFFF';
  const textMain = isDark ? '#fff' : '#111';

  useEffect(() => {
    // Phase 1 -> Phase 2 (Apology -> Compensation)
    const t1 = setTimeout(() => setPhase('compensation'), 2500);
    // Phase 2 -> Phase 3 (Compensation -> Trace)
    const t2 = setTimeout(() => setPhase('trace'), 4500);
    
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (phase === 'trace') {
        RECOVERY_STEPS.forEach((s, i) => {
            setTimeout(() => {
                setVisibleTraceSteps(i + 1);
                if (i === RECOVERY_STEPS.length - 1) {
                    setTimeout(() => setPhase('match'), 1500);
                }
            }, s.delay);
        });
    }
  }, [phase]);

  const renderApology = () => (
    <View style={styles.centerContent}>
       <Ionicons name="sad-outline" size={80} color="#E74C3C" />
       <Text style={[styles.phaseTitle, { color: '#E74C3C' }]}>We're Sorry</Text>
       <Text style={styles.phaseSub}>
         {params.cancelledProviderName || 'Ali AC Services'} cancelled your booking.
       </Text>
       <View style={styles.reasonBadge}>
          <Text style={styles.reasonText}>Reason: Provider Emergency</Text>
       </View>
       <View style={styles.contextNote}>
           <Ionicons name="checkmark-circle" size={14} color="#2ECC71" />
           <Text style={styles.contextText}>Your session preferences are preserved.</Text>
       </View>
    </View>
  );

  const renderCompensation = () => (
    <View style={styles.centerContent}>
       <Animated.View style={styles.giftIcon}>
          <Ionicons name="gift" size={80} color="#F1C40F" />
       </Animated.View>
       <Text style={[styles.phaseTitle, { color: '#F1C40F' }]}>Compensation Applied</Text>
       <Text style={styles.phaseSub}>
         A Rs 50 platform credit has been added to your account for the inconvenience.
       </Text>
       <View style={styles.creditBox}>
          <Text style={styles.creditText}>+ Rs 50 KARIGAR CREDIT</Text>
       </View>
    </View>
  );

  const renderTrace = () => (
    <View style={styles.traceContainer}>
       <View style={styles.traceHeader}>
          <ActivityIndicator color="#0D7377" />
          <Text style={styles.traceTitle}>⚡ RECOVERY AGENT ACTIVE</Text>
       </View>
       <View style={styles.stepsList}>
          {RECOVERY_STEPS.slice(0, visibleTraceSteps).map((step, idx) => (
            <View key={idx} style={styles.stepItem}>
               <Ionicons name="checkmark-circle" size={18} color="#2ECC71" />
               <Text style={styles.stepLabel}>{step.label}</Text>
            </View>
          ))}
       </View>
    </View>
  );

  const renderMatch = () => (
    <View style={styles.matchContainer}>
        <Text style={styles.matchHeader}>New Provider Found (Same Slot)</Text>
        
        <View style={styles.comparisonCard}>
            <View style={styles.compRow}>
                <View style={styles.compCol}>
                    <Text style={styles.compLabel}>New Choice</Text>
                    <Text style={styles.compName}>Tariq AC Expert</Text>
                    <Text style={styles.compStat}>⭐ 4.9 (High Trust)</Text>
                    <Text style={[styles.compStat, { color: '#2ECC71' }]}>Distance: 2.1km</Text>
                </View>
                <View style={styles.vsCircle}><Text style={styles.vsText}>VS</Text></View>
                <View style={[styles.compCol, { opacity: 0.5 }]}>
                    <Text style={styles.compLabel}>Cancelled</Text>
                    <Text style={styles.compName}>{params.cancelledProviderName || 'Ali'}</Text>
                    <Text style={styles.compStat}>⭐ 4.5</Text>
                    <Text style={[styles.compStat, { color: '#E74C3C' }]}>Penalty: −15</Text>
                </View>
            </View>
        </View>

        <TouchableOpacity 
           style={styles.acceptBtn} 
           onPress={() => router.push('/confirm')}
        >
          <Text style={styles.acceptText}>ACCEPT NEW PROVIDER</Text>
        </TouchableOpacity>

        <TouchableOpacity 
           style={styles.findOtherBtn} 
           onPress={() => router.replace('/providers')}
        >
          <Text style={styles.findOtherText}>FIND DIFFERENT PROVIDER</Text>
        </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.header}>
         <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="close" size={28} color={textMain} />
         </TouchableOpacity>
         <Text style={[styles.headerTitle, { color: textMain }]}>Service Recovery</Text>
         <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {phase === 'apology' && renderApology()}
        {phase === 'compensation' && renderCompensation()}
        {phase === 'trace' && renderTrace()}
        {phase === 'match' && renderMatch()}
      </ScrollView>

      {/* Persistence Badge */}
      <View style={styles.persistenceFooter}>
         <Ionicons name="sync-circle" size={16} color="rgba(255,255,255,0.4)" />
         <Text style={styles.persistenceText}>Session Preserved · Context ID: {params.originalSessionId || 'PRE-MATCH'}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    padding: 20,
    paddingTop: 40 
  },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  scroll: { flexGrow: 1, padding: 20, justifyContent: 'center' },
  centerContent: { alignItems: 'center' },
  phaseTitle: { fontSize: 26, fontWeight: '900', marginTop: 24 },
  phaseSub: { color: 'rgba(255,255,255,0.6)', fontSize: 16, textAlign: 'center', marginTop: 12, lineHeight: 24, paddingHorizontal: 20 },
  reasonBadge: { 
    backgroundColor: 'rgba(255,255,255,0.05)', 
    paddingHorizontal: 16, 
    paddingVertical: 8, 
    borderRadius: 20, 
    marginTop: 20 
  },
  reasonText: { color: 'rgba(255,255,255,0.4)', fontSize: 13, fontWeight: '600' },
  contextNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 40 },
  contextText: { color: '#2ECC71', fontSize: 12, fontWeight: '600' },
  giftIcon: { /* animate this later */ },
  creditBox: { 
    backgroundColor: '#F1C40F22', 
    borderColor: '#F1C40F', 
    borderWidth: 1, 
    paddingHorizontal: 20, 
    paddingVertical: 12, 
    borderRadius: 12, 
    marginTop: 30 
  },
  creditText: { color: '#F1C40F', fontWeight: '800', fontSize: 16 },
  traceContainer: { backgroundColor: '#161625', padding: 20, borderRadius: 20, borderWidth: 1, borderColor: '#0D737744' },
  traceHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  traceTitle: { color: '#0D7377', fontWeight: '800', fontSize: 14, letterSpacing: 1 },
  stepsList: { gap: 16 },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepLabel: { color: '#fff', fontSize: 14 },
  matchContainer: { alignItems: 'center' },
  matchHeader: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 20 },
  comparisonCard: { 
    backgroundColor: '#161625', 
    width: '100%', 
    padding: 20, 
    borderRadius: 20, 
    borderWidth: 1, 
    borderColor: 'rgba(255,255,255,0.05)' 
  },
  compRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compCol: { flex: 1, gap: 4 },
  compLabel: { color: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 'bold', marginBottom: 4 },
  compName: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  compStat: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  vsCircle: { 
    width: 32, 
    height: 32, 
    borderRadius: 16, 
    backgroundColor: '#0D7377', 
    alignItems: 'center', 
    justifyContent: 'center', 
    marginHorizontal: 10 
  },
  vsText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  acceptBtn: { 
    backgroundColor: '#14FFEC', 
    width: '100%', 
    padding: 18, 
    borderRadius: 14, 
    alignItems: 'center', 
    marginTop: 30 
  },
  acceptText: { color: '#000', fontWeight: '900', fontSize: 15 },
  findOtherBtn: { 
     marginTop: 15, 
     padding: 12, 
     width: '100%', 
     alignItems: 'center', 
     borderWidth: 1, 
     borderColor: 'rgba(255,255,255,0.1)', 
     borderRadius: 14 
  },
  findOtherText: { color: 'rgba(255,255,255,0.5)', fontWeight: '600' },
  persistenceFooter: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'center', 
    gap: 6, 
    paddingBottom: 30 
  },
  persistenceText: { color: 'rgba(255,255,255,0.3)', fontSize: 11 }
});
