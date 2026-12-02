import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useStore } from '../store';
import { showAlert } from '../services/alert';
import {
  isFirebaseAuthConfigured,
  signInWithEmail,
  syncUserProfile,
  loadStoredAuth,
} from '../services/firebaseAuth';

export default function LoginScreen() {
  const router = useRouter();
  const { login, isAuthenticated } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'customer' | 'provider'>('customer');
  const [loading, setLoading] = useState(false);
  const firebaseReady = isFirebaseAuthConfigured();

  React.useEffect(() => {
    loadStoredAuth().then((stored) => {
      if (stored?.email) {
        setEmail(stored.email);
      }
    });
  }, []);

  // If already authenticated (e.g. store rehydrated), go to tabs
  React.useEffect(() => {
    if (isAuthenticated && !loading) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated]);

  const handleLogin = async () => {
    if (!email.trim()) {
      showAlert('Email required', 'Enter your email address.');
      return;
    }
    setLoading(true);
    try {
      let name = email.split('@')[0];
      let uid: string | undefined;

      if (firebaseReady) {
        if (password.length < 6) {
          showAlert('Password', 'Enter your password (min 6 characters).');
          setLoading(false);
          return;
        }
        const auth = await signInWithEmail(email.trim(), password);
        uid = auth.localId;
        name = auth.displayName || name;
      } else {
        if (password.length < 6) {
          showAlert('Demo mode', 'Use any email and password (6+ chars).');
          setLoading(false);
          return;
        }
        uid = `demo-${email.trim().replace(/[^a-z0-9]/gi, '-')}`;
      }

      // Set auth state immediately
      login(role, name, email.trim(), uid);

      // Sync profile in background — don't block navigation
      if (uid) {
        syncUserProfile(uid, { name, email: email.trim(), role }).catch(() => {});
      }

      // Navigate right away
      setLoading(false);
      router.replace('/(tabs)');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Login failed';
      showAlert('Sign in failed', msg);
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
    >
      <View style={styles.content}>
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoK}>K</Text>
          </View>
          <Text style={styles.title}>KARIGAR <Text style={{ color: '#14FFEC' }}>AI</Text></Text>
          <Text style={styles.subtitle}>
            {firebaseReady ? 'Sign in to continue' : 'Demo mode — any email + 6 char password'}
          </Text>
        </View>

        <View style={styles.roleToggle}>
          <TouchableOpacity
            style={[styles.roleBtn, role === 'customer' && styles.roleBtnActive]}
            onPress={() => setRole('customer')}
          >
            <Text style={[styles.roleTxt, role === 'customer' && styles.roleTxtActive]}>
              Customer
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleBtn, role === 'provider' && styles.roleBtnActive]}
            onPress={() => setRole('provider')}
          >
            <Text style={[styles.roleTxt, role === 'provider' && styles.roleTxtActive]}>
              Provider
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Email Address"
          placeholderTextColor="rgba(255,255,255,0.4)"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor="rgba(255,255,255,0.4)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={[styles.loginBtn, loading && { opacity: 0.7 }]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.loginBtnTxt}>Sign In</Text>
          )}
        </TouchableOpacity>

        <View style={styles.signupRow}>
          <Text style={{ color: 'rgba(255,255,255,0.5)' }}>Don&apos;t have an account? </Text>
          <TouchableOpacity onPress={() => router.push('/signup')}>
            <Text style={{ color: '#14FFEC', fontWeight: '800' }}>Sign up</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.poweredBy}>
          <Text style={{ color: 'rgba(255,255,255,0.25)', fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>POWERED BY KARIGAR AI ENGINE V3.0</Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#060912', justifyContent: 'center' },
  content: { padding: 28, width: '100%', maxWidth: 400, alignSelf: 'center' },
  logoBadge: {
    width: 72, height: 72, borderRadius: 24,
    backgroundColor: 'rgba(13, 115, 119, 0.15)',
    borderWidth: 2, borderColor: '#0D7377',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  logoK: { fontSize: 36, fontWeight: '900', color: '#14FFEC' },
  title: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: 2, marginBottom: 8 },
  subtitle: { fontSize: 14, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  roleToggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 16,
    padding: 4,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  roleBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 14 },
  roleBtnActive: { backgroundColor: '#0D7377' },
  roleTxt: { color: 'rgba(255,255,255,0.5)', fontWeight: '800', fontSize: 14 },
  roleTxtActive: { color: '#fff' },
  input: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    color: '#fff',
    padding: 18,
    borderRadius: 16,
    fontSize: 15,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.08)',
    fontWeight: '500',
  },
  loginBtn: {
    backgroundColor: '#14FFEC', padding: 18, borderRadius: 16, alignItems: 'center',
    shadowColor: '#14FFEC', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4, shadowRadius: 16,
  },
  loginBtnTxt: { color: '#000', fontSize: 16, fontWeight: '900', letterSpacing: 0.5 },
  signupRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  poweredBy: { alignItems: 'center', marginTop: 40 },
});
