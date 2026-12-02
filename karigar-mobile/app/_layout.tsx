import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import GlobalNotification from '../components/GlobalNotification';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#060912' },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="chat" />
        <Stack.Screen name="trace" />
        <Stack.Screen name="providers" />
        <Stack.Screen name="negotiation" />
        <Stack.Screen name="confirm" />
        <Stack.Screen name="recovery" />
        <Stack.Screen name="pricing" />
        <Stack.Screen name="feedback" />
        <Stack.Screen name="orchestration" />
        <Stack.Screen name="provider-job-active" />
        <Stack.Screen name="provider-customer-chat" />
        {/* FIX: agent-swarm was missing — crash when chat.tsx navigates here */}
        <Stack.Screen name="agent-swarm" />
      </Stack>
      <GlobalNotification />
    </GestureHandlerRootView>
  );
}
