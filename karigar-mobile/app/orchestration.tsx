import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';

/**
 * Orchestration Insights — A visual breakdown of agent coordination logic.
 * Shows the "Multi-Agent Bus" architecture used by Karigar AI.
 */
export default function OrchestrationScreen() {
  const router = useRouter();
  const { theme } = useStore();
  const [mode, setMode] = React.useState<'customer' | 'provider'>('customer');
  
  const isDark = theme === 'dark';
  const bg = isDark ? '#060912' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const accent = '#14FFEC';

  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.2, duration: 1500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 1500, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const customerAgents = [
    { id: 'nlu', name: 'Concierge', role: 'Intent & NLU', icon: 'chatbubble-ellipses-outline', color: '#9B59B6', insight: 'Analyzes user voice/text to extract service requirements, location, and urgency using multi-modal intent parsing.' },
    { id: 'scout', name: 'Scout', role: 'Discovery', icon: 'search-outline', color: '#3498DB', insight: 'Actively searches the Karigar database for available providers within the user’s specified radius and availability.' },
    { id: 'rank', name: 'Ranker', role: 'Trust Analysis', icon: 'star-outline', color: '#F1C40F', insight: 'Computes real-time trust scores based on past completion rates, customer reviews, and verified credentials.' },
    { id: 'tact', name: 'Tactician', role: 'Negotiation', icon: 'swap-horizontal-outline', color: '#0D7377', insight: 'Bargains with provider agents to secure the best market rate while balancing provider earnings and user budget.' },
    { id: 'close', name: 'Closer', role: 'Booking Sync', icon: 'checkmark-circle-outline', color: '#2ECC71', insight: 'Finalizes the legal service contract, locks the price, and schedules the appointment on the internal calendar.' },
    { id: 'disp', name: 'Dispute', role: 'Safety Guard', icon: 'warning-outline', color: '#E67E22', insight: 'Monitors the entire booking lifecycle for anomalies and triggers the Bilateral Review platform if issues arise.' },
    { id: 'recov', name: 'Recovery', role: 'Resolution', icon: 'refresh-circle-outline', color: '#E74C3C', insight: 'Handles graceful failure recovery, such as automatically re-booking a standby provider if a cancellation occurs.' },
    { id: 'log', name: 'Logger', role: 'Traceability', icon: 'list-outline', color: '#95A5A6', insight: 'Stores every agent decision in a tamper-proof audit log accessible via the AI Trace History screen.' },
  ];

  const providerAgents = [
    { id: 'p_mgr', name: 'Business Mgr', role: 'Operations', icon: 'briefcase-outline', color: '#16A085', insight: 'Manages incoming request traffic, filtering jobs that don’t align with the provider’s travel radius or skills.' },
    { id: 'p_tact', name: 'Price Negotiator', role: 'Revenue', icon: 'cash-outline', color: '#27AE60', insight: 'Optimizes earnings by accepting competitive bids while maintaining high acceptance rates for the provider.' },
    { id: 'p_sched', name: 'Scheduler', role: 'Optimization', icon: 'calendar-outline', color: '#2980B9', insight: 'Blocks time for accepted jobs and provides turn-by-turn navigation data for on-time arrivals.' },
    { id: 'p_trust', name: 'Trust Analyst', role: 'Review Logic', icon: 'ribbon-outline', color: '#8E44AD', insight: 'Analyzes customer profiles to ensure providers are matched with high-trust clients and safe locations.' },
    { id: 'p_settle', name: 'Dispute Handler', role: 'Settlement', icon: 'hammer-outline', color: '#D35400', insight: 'Submits bilateral evidence on behalf of the provider during disputes to protect their ratings and earnings.' },
    { id: 'p_wallet', name: 'Earnings Agent', role: 'Finance', icon: 'wallet-outline', color: '#F39C12', insight: 'Tracks daily earnings, calculates platform fees, and manages instant payout requests for the Karigar.' },
  ];

  const activeAgents = mode === 'customer' ? customerAgents : providerAgents;
  const [selectedAgent, setSelectedAgent] = React.useState<any>(null);

  const AgentNode = ({ agent }: any) => (
    <TouchableOpacity 
      style={[styles.nodeContainer, selectedAgent?.id === agent.id && { borderColor: agent.color, borderWidth: 1.5, backgroundColor: agent.color + '08' }]}
      onPress={() => setSelectedAgent(selectedAgent?.id === agent.id ? null : agent)}
    >
      <View style={[styles.nodeIcon, { backgroundColor: agent.color + '20', borderColor: agent.color }]}>
        <Ionicons name={agent.icon} size={22} color={agent.color} />
      </View>
      <View style={styles.nodeText}>
        <Text style={[styles.nodeName, { color: textMain }]}>{agent.name}</Text>
        <Text style={styles.nodeRole}>{agent.role}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={textMain} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textMain }]}>Agent Swarm Bus</Text>
      </View>

      {/* Mode Toggle */}
      <View style={styles.toggleRow}>
        <TouchableOpacity 
          style={[styles.toggleBtn, mode === 'customer' && styles.toggleActive]} 
          onPress={() => setMode('customer')}
        >
          <Text style={[styles.toggleText, mode === 'customer' && styles.toggleTextActive]}>Customer Side</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.toggleBtn, mode === 'provider' && styles.toggleActive]} 
          onPress={() => setMode('provider')}
        >
          <Text style={[styles.toggleText, mode === 'provider' && styles.toggleTextActive]}>Provider Side</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={styles.heroSection}>
           <Animated.View style={[styles.busCircle, { transform: [{ scale: pulse }] }]}>
              <Ionicons name={mode === 'customer' ? "people-outline" : "construct-outline"} size={40} color={accent} />
           </Animated.View>
           <Text style={styles.heroTitle}>{mode === 'customer' ? 'Customer Swarm' : 'Provider Hub'}</Text>
           <Text style={styles.heroSub}>Live Agent-to-Agent Coordination</Text>
        </View>

        <View style={styles.grid}>
           {activeAgents.map(a => (
              <AgentNode key={a.id} agent={a} />
           ))}
        </View>

        {selectedAgent && (
          <Animated.View style={[styles.insightBox, { borderColor: selectedAgent.color, backgroundColor: selectedAgent.color + '08' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Ionicons name={selectedAgent.icon} size={20} color={selectedAgent.color} />
              <Text style={[styles.insightTitle, { color: selectedAgent.color }]}>{selectedAgent.name.toUpperCase()} INSIGHT</Text>
            </View>
            <Text style={styles.insightText}>{selectedAgent.insight}</Text>
          </Animated.View>
        )}

        {!selectedAgent && (
          <View style={styles.insightBox}>
            <Text style={styles.insightTitle}>{mode === 'customer' ? 'Customer Consensus' : 'Provider Operations'}</Text>
            <Text style={styles.insightText}>
              {mode === 'customer' 
                ? 'These agents work on your behalf to find the best Karigars, negotiate down the price, and ensure total safety before you commit.'
                : 'Side-channel agents that manage a professional Karigar’s workflow, verify their payouts, and automatically resolve disputes.'}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingTop: 60, paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
  backBtn: { padding: 8, marginLeft: -10 },
  headerTitle: { fontSize: 18, fontWeight: '800', marginLeft: 10 },
  toggleRow: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', padding: 4, borderRadius: 15, marginHorizontal: 20, marginTop: 10 },
  toggleBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12 },
  toggleActive: { backgroundColor: '#14FFEC' },
  toggleText: { color: 'rgba(255,255,255,0.5)', fontWeight: '900', fontSize: 12 },
  toggleTextActive: { color: '#000' },
  heroSection: { alignItems: 'center', marginVertical: 30 },
  busCircle: { width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(20, 255, 236, 0.1)', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#14FFEC' },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', marginTop: 20 },
  heroSub: { color: 'rgba(255,255,255,0.4)', fontSize: 13, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  nodeContainer: { width: '48%', backgroundColor: 'rgba(255,255,255,0.03)', padding: 15, borderRadius: 20, marginBottom: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  nodeIcon: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  nodeText: {},
  nodeName: { fontSize: 13, fontWeight: '900' },
  nodeRole: { color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 2 },
  insightBox: { backgroundColor: 'rgba(20, 255, 236, 0.05)', padding: 25, borderRadius: 24, marginTop: 10, borderWidth: 1, borderColor: 'rgba(20, 255, 236, 0.1)' },
  insightTitle: { color: '#14FFEC', fontWeight: '900', fontSize: 15, marginBottom: 10 },
  insightText: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 20 },
});
