import React, { useState } from 'react';
import { View, Text, StyleSheet, Switch, TouchableOpacity, Alert, ScrollView, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';

export default function ProfileScreen() {
  const router = useRouter();
  const {
    theme, setTheme, userName, userEmail, userAddress,
    setUserName, setUserEmail, setUserAddress,
    role, notificationsEnabled, setNotificationsEnabled, logout,
    customerTrustScore, customerReviewCountLocal, calculateCustomerScore,
    bookingHistory, customerTrustBreakdown,
  } = useStore();

  React.useEffect(() => {
    calculateCustomerScore();
  }, [bookingHistory]);
  const [lang, setLang] = useState('English');
  const [isEditing, setIsEditing] = useState(false);

  const isDark = theme === 'dark';
  const bg = isDark ? '#0A0A0F' : '#F8F9FA';
  const textMain = isDark ? '#fff' : '#111';
  const textSub = isDark ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)';
  const cardBg = isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF';

  const ActionRow = ({ title, value, onPress, isSwitch, switchVal, onSwitch }: any) => (
    <TouchableOpacity 
      style={[styles.row, { borderBottomColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }]} 
      onPress={isSwitch ? () => onSwitch(!switchVal) : onPress}
    >
      <Text style={[styles.rowTitle, { color: textMain }]}>{title}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {value && <Text style={{ color: textSub, marginRight: 10 }}>{value}</Text>}
        {isSwitch ? (
          <Switch value={switchVal} onValueChange={onSwitch} />
        ) : (
          <Ionicons name="chevron-forward" size={20} color={textSub} />
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: textMain }]}>Profile Settings</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 100 }}>
        <View style={[styles.glassCard, { marginBottom: 24 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={styles.avatar}>
                <Text style={styles.avatarTxt}>{userName.substring(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ marginLeft: 16 }}>
                {!isEditing ? (
                  <>
                    <Text style={[styles.name, { color: textMain }]}>{userName || 'Guest User'}</Text>
                    <Text style={{ color: textSub, fontSize: 13 }}>{userEmail || 'karigar@live.ai'}</Text>
                  </>
                ) : (
                  <View style={{ flex: 1 }}>
                    <TextInput
                      style={[styles.input, { color: textMain }]}
                      value={userName}
                      onChangeText={setUserName}
                      placeholder="Name"
                      placeholderTextColor={textSub}
                    />
                  </View>
                )}
              </View>
            </View>
            <TouchableOpacity onPress={() => setIsEditing(!isEditing)} style={styles.editBtn}>
              <Ionicons name={isEditing ? "checkmark" : "pencil"} size={18} color="#14FFEC" />
            </TouchableOpacity>
          </View>
          
          {isEditing && (
            <View style={{ marginTop: 20 }}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <TextInput
                style={[styles.input, { color: textMain, marginBottom: 12 }]}
                value={userEmail}
                onChangeText={setUserEmail}
                placeholder="Email"
                keyboardType="email-address"
                placeholderTextColor={textSub}
              />
              <Text style={styles.inputLabel}>Home Address</Text>
              <TextInput
                style={[styles.input, { color: textMain }]}
                value={userAddress}
                onChangeText={setUserAddress}
                placeholder="Sector/Area, Islamabad"
                placeholderTextColor={textSub}
              />
            </View>
          )}

          {!isEditing && userAddress && (
            <View style={styles.addressRow}>
              <Ionicons name="location" size={14} color="#14FFEC" style={{ marginRight: 6 }} />
              <Text style={{ color: textSub, fontSize: 13 }}>{userAddress}</Text>
            </View>
          )}
        </View>

        {role !== 'provider' && (
          <>
            <Text style={styles.sectionTitle}>RELIABILITY METRICS</Text>
            <View style={styles.glassCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={{ color: textSub, fontSize: 12, fontWeight: '700' }}>Customer Trust Score</Text>
                  <Text style={{ color: textMain, fontSize: 32, fontWeight: '900', marginTop: 4 }}>{customerTrustScore}</Text>
                </View>
                <View style={[styles.statusIcon, { borderColor: customerTrustScore >= 75 ? '#2ECC71' : '#F39C12' }]}>
                   <Ionicons name="shield-checkmark" size={28} color={customerTrustScore >= 75 ? '#2ECC71' : '#F39C12'} />
                </View>
              </View>
              
              <View style={styles.trustTrack}>
                <View style={[styles.trustFill, { width: `${customerTrustScore}%` }]} />
              </View>

              <View style={styles.trustStats}>
                <View style={styles.statItem}>
                   <Text style={styles.statVal}>{customerTrustBreakdown.completedBookings}</Text>
                   <Text style={styles.statLabel}>JOBS</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                   <Text style={styles.statVal}>{customerTrustBreakdown.cancellations}</Text>
                   <Text style={styles.statLabel}>CANCELS</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                   <Text style={styles.statVal}>{customerTrustBreakdown.disputesLost}</Text>
                   <Text style={styles.statLabel}>DISPUTES</Text>
                </View>
              </View>
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>PREFERENCES</Text>
        <View style={styles.glassCard}>
          <ActionRow title="Appearance" value={isDark ? "Midnight" : "Light"} isSwitch switchVal={isDark} onSwitch={() => setTheme(isDark ? 'light' : 'dark')} />
          <ActionRow title="System Language" value={lang} onPress={() => setLang(lang === 'English' ? 'Urdu' : 'English')} />
          <ActionRow title="Push Notifications" isSwitch switchVal={notificationsEnabled} onSwitch={setNotificationsEnabled} />
        </View>

        <Text style={styles.sectionTitle}>SECURITY & LOGS</Text>
        <View style={styles.glassCard}>
           <ActionRow title="AI Trace History" onPress={() => router.push('/trace')} />
           <ActionRow title="Account Type" value={role?.toUpperCase()} />
           <ActionRow title="Orchestration Insights" onPress={() => router.push('/orchestration')} />
        </View>

        <TouchableOpacity 
          style={styles.logoutBtn}
          onPress={() => { logout(); router.replace('/login'); }}
        >
          <Ionicons name="log-out-outline" size={20} color="#E74C3C" />
          <Text style={styles.logoutTxt}>Sign Out Account</Text>
        </TouchableOpacity>

        <Text style={styles.versionTxt}>KARIGAR AI ENGINE V3.0.1 • STABLE</Text>
      </ScrollView>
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
  glassCard: {
    backgroundColor: 'rgba(30, 41, 59, 0.5)',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.06)',
    marginBottom: 20,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: '#0D7377',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#14FFEC',
  },
  avatarTxt: { color: '#fff', fontSize: 24, fontWeight: '900' },
  name: { fontSize: 18, fontWeight: '900', marginBottom: 2 },
  editBtn: {
    padding: 10,
    backgroundColor: 'rgba(20, 255, 236, 0.08)',
    borderRadius: 12,
  },
  inputLabel: { color: 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: '800', marginBottom: 6, textTransform: 'uppercase' },
  input: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  addressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, padding: 12, backgroundColor: 'rgba(0,0,0,0.15)', borderRadius: 12 },
  sectionTitle: { fontSize: 11, fontWeight: '900', color: 'rgba(255,255,255,0.4)', marginBottom: 12, letterSpacing: 1.5, marginLeft: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  trustTrack: { height: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 4, marginTop: 16, overflow: 'hidden' },
  trustFill: { height: '100%', backgroundColor: '#14FFEC', borderRadius: 4 },
  statusIcon: { width: 48, height: 48, borderRadius: 16, borderWidth: 2, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)' },
  trustStats: { flexDirection: 'row', marginTop: 20, justifyContent: 'space-between', alignItems: 'center' },
  statItem: { flex: 1, alignItems: 'center' },
  statVal: { color: '#fff', fontSize: 16, fontWeight: '900' },
  statLabel: { color: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: '800', marginTop: 2 },
  statDivider: { width: 1, height: 20, backgroundColor: 'rgba(255,255,255,0.06)' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(231, 76, 60, 0.08)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(231, 76, 60, 0.2)',
    marginTop: 10,
  },
  logoutTxt: { color: '#E74C3C', fontWeight: '800', marginLeft: 8, fontSize: 15 },
  versionTxt: { color: 'rgba(255,255,255,0.15)', fontSize: 10, fontWeight: '800', textAlign: 'center', marginTop: 32, letterSpacing: 1 },
});
