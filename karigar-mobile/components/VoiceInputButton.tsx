import React, { useState, useEffect } from 'react';
import {
  TouchableOpacity, Text, View, StyleSheet,
  ActivityIndicator, Animated
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  startListening,
  stopListening,
  destroyVoice
} from '../services/voiceRecognition';

interface Props {
  onTranscript: (text: string) => void;
  language?: string; // 'ur-PK' | 'en-US'
}

export default function VoiceInputButton({ onTranscript, language = 'ur-PK' }: Props) {
  const [isListening, setIsListening] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [pulse] = useState(new Animated.Value(1));

  useEffect(() => {
    return () => {
      destroyVoice().catch(() => { });
    };
  }, []);

  useEffect(() => {
    if (isListening) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.15, duration: 600, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        ])
      ).start();
    } else {
      pulse.setValue(1);
    }
  }, [isListening]);

  const handlePress = async () => {
    if (isListening) {
      await stopListening();
      setIsListening(false);
      setLiveText('');
      return;
    }

    setIsListening(true);
    setLiveText('');

    await startListening({
      onStart: () => setLiveText('Listening...'),
      onResult: (text) => {
        setLiveText(text);
        setIsListening(false);
        onTranscript(text); // sends text to chat
      },
      onError: (err) => {
        console.warn('Voice error:', err);
        setIsListening(false);
        setLiveText('');
      },
      onEnd: () => setIsListening(false),
    }, language);
  };

  return (
    <View style={styles.container}>
      {/* Pulse rings when listening */}
      {isListening && (
        <>
          <Animated.View style={[styles.ring, styles.ring1, { transform: [{ scale: pulse }] }]} />
          <Animated.View style={[styles.ring, styles.ring2, { transform: [{ scale: pulse }] }]} />
        </>
      )}

      <TouchableOpacity
        style={[styles.button, isListening && styles.buttonActive]}
        onPress={handlePress}
        activeOpacity={0.8}
      >
        {isListening
          ? <ActivityIndicator color="#fff" size="small" />
          : <Ionicons name="mic" size={28} color="#fff" />
        }
      </TouchableOpacity>

      {/* Live transcription preview */}
      {liveText && liveText !== 'Listening...' ? (
        <View style={styles.liveBox}>
          <Text style={styles.liveText}>{liveText}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>
        {isListening ? 'Tap to stop' : 'Tap to speak'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  ring: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(13,115,119,0.4)',
  },
  ring1: { width: 96, height: 96 },
  ring2: { width: 120, height: 120, borderColor: 'rgba(13,115,119,0.2)' },
  button: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: '#0D7377',
    justifyContent: 'center', alignItems: 'center',
    elevation: 6,
    shadowColor: '#0D7377', shadowOpacity: 0.5, shadowRadius: 10,
  },
  buttonActive: { backgroundColor: '#E74C3C' },
  liveBox: {
    marginTop: 12, paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: 'rgba(13,115,119,0.15)',
    borderRadius: 12, maxWidth: 280,
  },
  liveText: { color: '#81d4d8', fontSize: 14, textAlign: 'center', fontStyle: 'italic' },
  label: { marginTop: 8, color: 'rgba(255,255,255,0.5)', fontSize: 12 },
});
