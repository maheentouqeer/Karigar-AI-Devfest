/**
 * CompactVoiceButton — sits beside the chat input bar.
 * Tap once to start recording, tap again to stop and transcribe.
 * Shows animated waveform bars while recording.
 * On success: calls onTranscript(text) — caller puts text in input.
 * On failure: shows inline error as a "system" message via onTranscript('').
 */

import React, { useRef, useState } from 'react';
import {
  TouchableOpacity, View, StyleSheet, Animated, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { transcribeVoice } from '../services/api';
import { showAlert } from '../services/alert';

interface Props {
  onTranscript: (text: string) => void;
  isLoading?: boolean;
}

export default function CompactVoiceButton({ onTranscript, isLoading }: Props) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);

  // 3 animated waveform bars
  const bar1 = useRef(new Animated.Value(4)).current;
  const bar2 = useRef(new Animated.Value(4)).current;
  const bar3 = useRef(new Animated.Value(4)).current;
  const waveAnim = useRef<Animated.CompositeAnimation | null>(null);

  const startWave = () => {
    const wave = (bar: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(bar, { toValue: 18, duration: 300, useNativeDriver: false }),
          Animated.timing(bar, { toValue: 4,  duration: 300, useNativeDriver: false }),
        ])
      );
    waveAnim.current = Animated.parallel([
      wave(bar1, 0),
      wave(bar2, 100),
      wave(bar3, 200),
    ]);
    waveAnim.current.start();
  };

  const stopWave = () => {
    waveAnim.current?.stop();
    bar1.setValue(4); bar2.setValue(4); bar3.setValue(4);
  };

  async function startRec() {
    if (isLoading || processing) return;
    if (Platform.OS === 'web' && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)) {
      showAlert('Voice Input Unavailable', 'Browser microphone access requires HTTPS (or localhost) and a supported browser. Please type your message.');
      return;
    }
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        showAlert('Microphone', 'Allow microphone access to use voice input.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      // HIGH_QUALITY: MPEG-4/AAC on Android, CAF/AAC on iOS — both accepted by Google STT
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      recordingRef.current = rec;
      setRecording(true);
      startWave();
    } catch (e) {
      console.error('Mic start error', e);
      showAlert('Voice Input Unavailable', 'Could not start microphone recording. Please type your message instead.');
    }
  }

  async function stopRec() {
    const rec = recordingRef.current;
    if (!rec) return;
    stopWave();
    setRecording(false);
    setProcessing(true);
    try {
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI() || '';
      recordingRef.current = null;
      if (!uri) throw new Error('Recording URI not found.');
      const transcript = await transcribeVoice(uri);
      if (transcript && transcript.trim().length > 0) {
        onTranscript(transcript.trim());
      } else {
        showAlert('Voice AI', 'Could not understand the audio. Please speak clearly or type your message.');
        onTranscript('');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      showAlert('Voice Support', `Failed to process audio: ${msg}`);
      onTranscript('');
    } finally {
      setProcessing(false);
    }
  }

  const handlePress = () => {
    if (recording) stopRec();
    else startRec();
  };

  const btnColor = recording ? '#E74C3C' : processing ? '#F39C12' : '#0D7377';

  return (
    <TouchableOpacity
      style={[styles.btn, { backgroundColor: btnColor }]}
      onPress={handlePress}
      disabled={!!isLoading}
      activeOpacity={0.8}
    >
      {recording ? (
        // Waveform bars while recording
        <View style={styles.wave}>
          {[bar1, bar2, bar3].map((b, i) => (
            <Animated.View key={i} style={[styles.bar, { height: b }]} />
          ))}
        </View>
      ) : processing ? (
        <Ionicons name="hourglass-outline" size={20} color="#fff" />
      ) : (
        <Ionicons name="mic" size={20} color="#fff" />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  wave: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 24,
  },
  bar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: '#fff',
  },
});
