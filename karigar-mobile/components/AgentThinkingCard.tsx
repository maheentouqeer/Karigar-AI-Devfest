import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * V3 UI Refresh: "City Sonar" Loading Effect
 * Replaces static spinner with ripple waves to visualize "scanning the city"
 */

const AGENTS = [
  { name: 'NLU', label: 'NLU', color: '#9B59B6' },
  { name: 'Discovery', label: 'Discover', color: '#3498DB' },
  { name: 'Ranking', label: 'Rank', color: '#F39C12' },
  { name: 'Negotiation', label: 'Negotiate', color: '#0D7377' },
  { name: 'Booking', label: 'Book', color: '#2ECC71' },
];

export default function AgentThinkingCard() {
  const sonar1 = useRef(new Animated.Value(0)).current;
  const sonar2 = useRef(new Animated.Value(0)).current;
  const sonar3 = useRef(new Animated.Value(0)).current;
  const dotAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sonarLoop = (anim: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 2500,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );
    };

    Animated.parallel([
      sonarLoop(sonar1, 0),
      sonarLoop(sonar2, 800),
      sonarLoop(sonar3, 1600),
      Animated.loop(
        Animated.timing(dotAnim, { toValue: 4, duration: 4000, easing: Easing.linear, useNativeDriver: false })
      )
    ]).start();
  }, []);

  const getSonarStyle = (animValue: Animated.Value) => ({
    transform: [{
      scale: animValue.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 2.5],
      })
    }],
    opacity: animValue.interpolate({
      inputRange: [0, 0.7, 1],
      outputRange: [0.6, 0.3, 0],
    }),
  });

  return (
    <View style={styles.card}>
      <View style={styles.sonarContainer}>
        <Animated.View style={[styles.sonarRing, getSonarStyle(sonar1)]} />
        <Animated.View style={[styles.sonarRing, getSonarStyle(sonar2)]} />
        <Animated.View style={[styles.sonarRing, getSonarStyle(sonar3)]} />
        <View style={styles.sonarCenter}>
           <Ionicons name="location" size={24} color="#14FFEC" />
        </View>
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>Scanning Islamabad for Karigars...</Text>
      </View>

      <View style={styles.agentsRow}>
        {AGENTS.map((agent, i) => (
          <Animated.View
            key={agent.name}
            style={[
              styles.agentDot,
              {
                backgroundColor: agent.color + '22',
                borderColor: agent.color,
                borderWidth: 1,
                opacity: dotAnim.interpolate({
                  inputRange: [i, i + 0.5, i + 1, 10],
                  outputRange: [0.4, 1, 0.4, 0.4],
                  extrapolate: 'clamp',
                }),
              },
            ]}
          >
            <Text style={[styles.agentLabel, { color: agent.color }]}>{agent.label}</Text>
          </Animated.View>
        ))}
      </View>

      <View style={styles.traceLog}>
        {[
          { id: 1, agent: 'NLU', action: 'Understanding Roman Urdu intent...', color: '#9B59B6' },
          { id: 2, agent: 'Discover', action: 'Searching G-13 radius...', color: '#3498DB' },
          { id: 3, agent: 'Rank', action: 'Comparing trust-score logs...', color: '#F39C12' },
          { id: 4, agent: 'A2A', action: 'Negotiating with 3 agents...', color: '#0D7377' },
        ].map((step, idx) => (
          <View key={step.id} style={styles.traceItem}>
            <View style={[styles.tracePoint, { backgroundColor: step.color }]} />
            <Text style={styles.traceTxt}>
              <Text style={{ fontWeight: '800', color: step.color }}>{step.agent}:</Text> {step.action}
            </Text>
          </View>
        ))}
      </View>

      <Text style={styles.subText}>KARIGAR AI ENGINE V3.0</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161B22',
    borderRadius: 24,
    padding: 20,
    marginVertical: 12,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: 'rgba(20, 255, 236, 0.15)',
    shadowColor: '#14FFEC',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
  },
  sonarContainer: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  sonarRing: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#14FFEC',
  },
  sonarCenter: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#14FFEC22',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  agentsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  agentDot: {
    width: 58,
    height: 58,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  agentLabel: {
    fontSize: 8,
    fontWeight: '900',
    textAlign: 'center',
  },
  traceLog: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  traceItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tracePoint: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginRight: 10,
  },
  traceTxt: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    fontFamily: 'monospace',
  },
  subText: {
    color: 'rgba(25, 255, 236, 0.4)',
    fontSize: 10,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 2,
  },
});
