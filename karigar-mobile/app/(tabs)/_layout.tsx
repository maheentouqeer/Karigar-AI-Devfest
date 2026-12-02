import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../../store';

export default function TabLayout() {
  const { role, isAuthenticated } = useStore();
  const isProviderMode = role === 'provider';

  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => {
    setHydrated(true);
  }, []);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A0F', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#0D7377" />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#0A0E1A',
          borderTopColor: 'rgba(20, 255, 236, 0.08)',
          height: 72,
          paddingBottom: 14,
          paddingTop: 8,
          borderTopWidth: 1,
          elevation: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.3,
          shadowRadius: 12,
        },
        tabBarActiveTintColor: '#14FFEC',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.3)',
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3, marginTop: 2 },
      }}
    >
      {/* 1. HOME (Customer: index, Provider: provider-home) */}
      <Tabs.Screen
        name="index"
        options={{
          href: isProviderMode ? null : '/',
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="provider-home"
        options={{
          href: !isProviderMode ? null : '/provider-home',
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />

      {/* 2. CHATS/ASSISTANCE (Customer Only) */}
      <Tabs.Screen
        name="chats"
        options={{
          href: isProviderMode ? null : '/chats',
          title: 'Assistance',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubbles" size={size} color={color} />
          ),
        }}
      />

      {/* 3. JOBS/HISTORY (Customer: bookings, Provider: provider-jobs) */}
      <Tabs.Screen
        name="bookings"
        options={{
          href: isProviderMode ? null : '/bookings',
          title: 'History',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="provider-jobs"
        options={{
          href: !isProviderMode ? null : '/provider-jobs',
          title: 'Jobs',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="briefcase" size={size} color={color} />
          ),
        }}
      />

      {/* 4. TRACK/STATS (Customer: track, Provider: provider) */}
      <Tabs.Screen
        name="track"
        options={{
          href: isProviderMode ? null : '/track',
          title: 'Track',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="location" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="provider"
        options={{
          href: !isProviderMode ? null : '/provider',
          title: 'Stats',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bar-chart" size={size} color={color} />
          ),
        }}
      />

      {/* 5. PROFILE (Shared) */}
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />

      {/* Hide map-based active job manager and other internal screens from direct tab access */}
      <Tabs.Screen name="provider-job-active" options={{ href: null }} />
    </Tabs>
  );
}
