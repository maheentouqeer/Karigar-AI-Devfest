import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Alert, Modal, Pressable, ActivityIndicator, Animated, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';
import { sendRequest } from '../../services/api';
import { getSmartReminder } from '../../services/historyHints';

const CATEGORIES = [
  { id: 'freelancer', name: 'Freelancing', icon: 'laptop-outline', color: '#8E44AD' },
  { id: 'driver', name: 'Drivers', icon: 'car-outline', color: '#F39C12' },
  { id: 'tutoring', name: 'Tutors', icon: 'book-outline', color: '#2ECC71' },
  { id: 'home_cleaning', name: 'Cleaning', icon: 'home-outline', color: '#16A085' },
  { id: 'AC_repair', name: 'AC Repair', icon: 'snow-outline', color: '#3498DB' },
  { id: 'plumbing', name: 'Plumbing', icon: 'water-outline', color: '#34495E' },
  { id: 'electrical', name: 'Electrical', icon: 'flash-outline', color: '#E74C3C' },
  { id: 'mechanic', name: 'Mechanic', icon: 'build-outline', color: '#7F8C8D' },
  { id: 'beautician', name: 'Beauty', icon: 'sparkles-outline', color: '#E91E63' },
  { id: 'carpenter', name: 'Carpenter', icon: 'hammer-outline', color: '#D35400' },
  { id: 'painter', name: 'Painter', icon: 'color-fill-outline', color: '#9B59B6' },
  { id: 'cook', name: 'Cook/Chef', icon: 'restaurant-outline', color: '#C0392B' },
  { id: 'security', name: 'Security', icon: 'shield-checkmark-outline', color: '#2C3E50' },
  { id: 'gardener', name: 'Gardener', icon: 'leaf-outline', color: '#27AE60' },
  { id: 'tailor', name: 'Tailor', icon: 'cut-outline', color: '#E67E22' },
  { id: 'general', name: 'Others', icon: 'ellipsis-horizontal-outline', color: '#95A5A6' },
];

const CATEGORY_MESSAGES: Record<string, string> = {
  freelancer: 'Mujhe freelancer chahiye website ya logo ke liye, budget 3000',
  driver: 'Mujhe driver chahiye aaj shaam 6 baje tak',
  tutoring: 'Mujhe O Level Math ka home tutor chahiye G-13 mein, budget 6000',
  home_cleaning: 'Ghar ki safai chahiye kal dopahar',
  AC_repair: 'AC thand nahi kar raha urgent G-13 budget 500',
  plumbing: 'Pipe leak ho gaya urgent plumber chahiye',
  electrical: 'Bijli ki wiring problem hai G-9',
  mechanic: 'Gari start nahi ho rahi mechanic chahiye',
  beautician: 'Ghar par bridal makeup chahiye',
  carpenter: 'Furniture repair carpenter chahiye',
  painter: 'Kamre ka paint karwana hai',
  cook: 'Ghar par daawat ke liye cook chahiye',
  security: 'Raat ki security guard chahiye',
  gardener: 'Garden ki safai aur grass cut chahiye',
  tailor: 'Suit silwana hai jaldi',
  general: 'Mujhe local professional chahiye ghar par kaam ke liye',
};

function PressableCard({ cat, onPress, cardBg, textMain }: any) {
  const glowAnim = React.useRef(new Animated.Value(0)).current;

  const handlePressIn = () => {
    Animated.timing(glowAnim, {
      toValue: 1,
      duration: 150,
      useNativeDriver: false,
    }).start();
  };

  const handlePressOut = () => {
    Animated.timing(glowAnim, {
      toValue: 0,
      duration: 100,
      useNativeDriver: false,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={{ width: '30%', marginBottom: 16 }}
    >
      <Animated.View style={[
        styles.catCard,
        {
          width: '100%',
          backgroundColor: glowAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [cardBg, `${cat.color}25`]
          })
        }
      ]}>
        <View style={[styles.iconCircle, { backgroundColor: cat.color + '20' }]}>
          <Ionicons name={cat.icon as any} size={24} color={cat.color} />
        </View>
        <Text style={[styles.catText, { color: textMain }]}>{cat.name}</Text>
      </Animated.View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const {
    addMessage, setResponse, setLoading, isLoading, sessionId, userId, setProviders,
    theme, setPendingServiceType, serviceHistory, recordServiceHistory, startNewSession,
  } = useStore();
  const [text, setText] = useState('');
  const [demoVisible, setDemoVisible] = useState(false);
  
  // Staggered title animation
  const titleText = "HOW CAN WE HELP\nYOU TODAY?";
  const titleAnims = React.useRef(titleText.split('').map(() => new Animated.Value(0))).current;

  React.useEffect(() => {
    Animated.stagger(30, titleAnims.map(anim => 
      Animated.timing(anim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
        easing: Easing.out(Easing.quad)
      })
    )).start();
  }, []);
  const { role, userName } = useStore();

  React.useEffect(() => {
    if (role === 'provider') {
      router.replace('/provider-home');
    }
  }, [role]);

  const hour = new Date().getHours();
  const month = new Date().getMonth();
  const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';
  const displayGreeting = `${greeting}, ${userName || 'Guest'}`;
  const seasonal = month >= 4 && month <= 8
    ? {
      title: 'Summer prep reminder',
      desc: 'AC maintenance demand is high this season. Pre-book now to avoid rush pricing.',
      prefill: 'AC service chahiye pre-summer maintenance ke liye, budget 1200, G-13',
    }
    : month >= 10 || month <= 1
      ? {
        title: 'Winter prep reminder',
        desc: 'Heater/electrical checks before peak winter can prevent emergency breakdowns.',
        prefill: 'Electric heater wiring check chahiye, tomorrow evening, budget 1500, F-10',
      }
      : {
        title: 'Seasonal home care',
        desc: 'This is a good time for deep cleaning and preventive home maintenance.',
        prefill: 'Home cleaning + basic maintenance chahiye this weekend, budget 2000, near me',
      };

  const isDark = theme === 'dark' || true;
  const bg = '#060912';
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.6)';
  const cardBg = '#1E293B';

  async function handleSend(message: string) {
    if (!message.trim()) return;
    startNewSession();
    addMessage('user', message);
    setText('');
    setLoading(true);
    setDemoVisible(false);
    router.push('/chat');

    const serviceHint = Object.keys(CATEGORY_MESSAGES).find((k) => message === CATEGORY_MESSAGES[k]) || undefined;
    if (serviceHint) setPendingServiceType(serviceHint);

    try {
      const result = await sendRequest(message, sessionId, userId, undefined, { serviceTypeHint: serviceHint });
      setResponse(result);
      if (result.service_type) {
        setPendingServiceType(result.service_type);
        recordServiceHistory(result.service_type);
      }
      if (result.providers) setProviders(result.providers);
      if (result.needs_clarification) {
        addMessage('ai', result.clarification_question_urdu || result.clarification_question_en || result.response_en || 'More details?');
      } else {
        addMessage('ai', result.response_en || result.response_urdu || 'Found results!');
      }
    } catch (e) {
      addMessage('ai', 'Connection error. Check Wi‑Fi and backend at your LAN IP.');
    } finally {
      setLoading(false);
    }
  }

  const handleCategory = (catId: string) => {
    const msg = CATEGORY_MESSAGES[catId] || `I need ${catId} service near me`;
    // Phase 2: category tap should start a NEW session and prefill chat input (no auto-send)
    startNewSession();
    setPendingServiceType(catId === 'general' ? null : catId);
    router.push({
      pathname: '/chat',
      params: { prefill: msg, serviceType: catId === 'general' ? '' : catId },
    });
  };


  const predictiveProps = getSmartReminder(serviceHistory);

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.v3Hero}>
          <Pressable delayLongPress={1200} onLongPress={() => setDemoVisible(true)}>
            <View style={styles.v3HeroTop}>
              <Text style={styles.v3Greeting}>{displayGreeting.toUpperCase()}</Text>
              <View style={styles.v3ActiveSession}>
                <View style={styles.v3PulseDot} />
                <Text style={styles.v3ActiveText}>AI AGENTS ONLINE</Text>
              </View>
            </View>
            <Text style={styles.v3Title}>
              {titleText.split('').map((char, i) => (
                <Animated.Text 
                  key={i} 
                  style={{ opacity: titleAnims[i] }}
                >
                  {char}
                </Animated.Text>
              ))}
            </Text>
          </Pressable>
        </View>

        {serviceHistory.length > 0 ? (
          <>
            <Text style={[styles.sectionTitle, { color: textMain, marginTop: 0 }]}>Book Again</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {serviceHistory.slice(0, 5).map((sid) => {
                const cat = CATEGORIES.find((c) => c.id === sid) || { name: sid.replace('_', ' '), icon: 'refresh', color: '#0D7377' };
                return (
                  <TouchableOpacity
                    key={sid}
                    style={[styles.historyChip, { backgroundColor: cardBg }]}
                    onPress={() => handleCategory(sid)}
                  >
                    <Ionicons name={cat.icon as any} size={16} color={cat.color || '#0D7377'} />
                    <Text style={{ color: textMain, fontSize: 12, marginLeft: 6, fontWeight: '600' }}>{cat.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        ) : (
          <View style={{ marginBottom: 24, padding: 16, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, borderStyle: 'dotted', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
             <Text style={{ color: textSub, fontSize: 13, textAlign: 'center' }}>No history yet — tap a category to start your first session</Text>
          </View>
        )}

        {/* Predictive AI Card */}
        <TouchableOpacity
          style={[styles.predictiveCard, { backgroundColor: cardBg, borderColor: '#3498DB' }]}
          onPress={() => {
            startNewSession();
            router.push({
              pathname: '/chat',
              params: { prefill: seasonal.prefill },
            });
          }}
        >
          <View style={styles.predictiveHeader}>
            <Ionicons name="calendar-outline" size={20} color="#3498DB" />
            <Text style={[styles.predictiveTitle, { color: '#3498DB' }]}>{seasonal.title}</Text>
          </View>
          <Text style={[styles.predictiveText, { color: textSub }]}>{seasonal.desc}</Text>
          <View style={[styles.predictiveBtn, { backgroundColor: '#3498DB' }]}>
            <Text style={styles.predictiveBtnText}>Prefill Chat</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.predictiveCard, { backgroundColor: cardBg, borderColor: predictiveProps.color }]} onPress={() => {
          startNewSession();
          handleSend(predictiveProps.query);
        }}>
          <View style={styles.predictiveHeader}>
            <Ionicons name={predictiveProps.icon as any} size={20} color={predictiveProps.color} />
            <Text style={[styles.predictiveTitle, { color: predictiveProps.color }]}>{predictiveProps.title}</Text>
          </View>
          <Text style={[styles.predictiveText, { color: textSub }]}>
            {predictiveProps.desc}
            {predictiveProps.source === 'history' ? ' (based on your history)' : ''}
          </Text>
          <View style={[styles.predictiveBtn, { backgroundColor: predictiveProps.color }]}>
            <Text style={styles.predictiveBtnText}>{predictiveProps.btn}</Text>
          </View>
        </TouchableOpacity>

        {/* Categories */}
        <Text style={[styles.sectionTitle, { color: textMain }]}>Services</Text>
        <View style={styles.grid}>
        {CATEGORIES.map(cat => (
          <PressableCard key={cat.id} cat={cat} onPress={() => handleCategory(cat.id)} cardBg={cardBg} textMain={textMain} />
        ))}
        </View>

        {isLoading && (
          <ActivityIndicator size="large" color="#0D7377" style={{ marginTop: 20 }} />
        )}
      </ScrollView>


      {/* Bottom Search Bar */}
      <View style={[styles.bottomBar, { borderTopColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)', backgroundColor: isDark ? '#12121A' : '#ffffff' }]}>
        <TextInput
          style={[styles.input, { color: textMain, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}
          placeholder="Describe what you need..."
          placeholderTextColor={textSub}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => handleSend(text)}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={() => handleSend(text)}>
          <Ionicons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Demo Mode Modal */}
      <Modal visible={demoVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: isDark ? '#1E1E24' : '#fff' }]}>
            <Text style={[styles.modalTitle, { color: textMain }]}>🛠 Demo Scenarios</Text>

            <TouchableOpacity style={styles.demoBtn} onPress={() => handleSend('AC bilkul thand nahi, urgent hai, budget 500, G-13')}>
              <Text style={styles.demoBtnText}>1. Happy Path (AC + Negotiation)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.demoBtn} onPress={() => { setDemoVisible(false); router.push('/recovery'); }}>
              <Text style={styles.demoBtnText}>2. Provider Cancels → Recovery</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.demoBtn} onPress={() => handleSend('bijli ki problem hai')}>
              <Text style={styles.demoBtnText}>3. Ambiguous (needs location)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.demoBtn} onPress={() => handleSend('plumber chahiye abhi 2 AM rural area')}>
              <Text style={styles.demoBtnText}>4. No Provider → Waitlist</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.demoBtn} onPress={() => { setDemoVisible(false); router.push('/(tabs)/bookings'); }}>
              <Text style={styles.demoBtnText}>5. Dispute (from Bookings tab)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.demoBtn, { backgroundColor: '#E74C3C', marginTop: 20 }]} onPress={() => setDemoVisible(false)}>
              <Text style={styles.demoBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 100 },
  v3Hero: { marginTop: 40, marginBottom: 20 },
  v3HeroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  v3Greeting: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '900', letterSpacing: 1.2 },
  v3ActiveSession: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(20, 255, 236, 0.15)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8
  },
  v3PulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#14FFEC' },
  v3ActiveText: { color: '#14FFEC', fontSize: 10, fontWeight: '900' },
  v3Title: { color: '#fff', fontSize: 32, fontWeight: '900', letterSpacing: -0.8, lineHeight: 36 },

  predictiveCard: {
    borderRadius: 24, padding: 20, marginBottom: 20,
    backgroundColor: '#1E293B', borderWidth: 1.5, borderColor: 'rgba(52, 152, 219, 0.4)'
  },
  predictiveHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 },
  predictiveTitle: { color: '#3498DB', fontSize: 17, fontWeight: '900', letterSpacing: 0.5 },
  predictiveText: { color: '#E2E8F0', fontSize: 15, lineHeight: 22, marginBottom: 16, fontWeight: '500' },
  predictiveBtn: { backgroundColor: '#3498DB', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14, alignSelf: 'flex-start' },
  predictiveBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },

  sectionTitle: { color: '#fff', fontSize: 20, fontWeight: '900', marginBottom: 16, letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  catCard: {
    width: '30%', aspectRatio: 1, borderRadius: 24,
    backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center',
    marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'
  },
  iconCircle: { width: 54, height: 54, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  catText: { color: '#fff', fontSize: 11, fontWeight: '800', textAlign: 'center', letterSpacing: 0.2 },

  bottomBar: {
    flexDirection: 'row', padding: 16, paddingBottom: 30, position: 'absolute', bottom: 0, width: '100%',
    backgroundColor: '#0F172A', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)'
  },
  input: { flex: 1, height: 52, borderRadius: 26, paddingHorizontal: 20, backgroundColor: '#1E293B', color: '#fff', fontSize: 15 },
  sendBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#14FFEC', justifyContent: 'center', alignItems: 'center', marginLeft: 12 },

  modalBg: { flex: 1, backgroundColor: 'rgba(6, 9, 18, 0.95)', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: '#1E293B', borderRadius: 28, padding: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modalTitle: { color: '#fff', fontSize: 22, fontWeight: '900', marginBottom: 20 },
  demoBtn: { backgroundColor: '#14FFEC', padding: 18, borderRadius: 16, marginBottom: 12, alignItems: 'center' },
  demoBtnText: { color: '#000', fontWeight: '900', fontSize: 15 },
  historyChip: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: 16, marginRight: 12, backgroundColor: '#1E293B', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)'
  },
});
