import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';

const BAR_COUNT = 3;

type Props = {
  active: boolean;
  processing?: boolean;
  color?: string;
};

export default function VoiceWaveform({ active, processing, color = '#0D7377' }: Props) {
  const anims = useRef(Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.25))).current;

  useEffect(() => {
    if (!active && !processing) {
      anims.forEach((a) => a.setValue(0.2));
      return;
    }
    const loops = anims.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: processing ? 0.4 + i * 0.15 : 0.5 + i * 0.2,
            duration: processing ? 420 : 260 + i * 90,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.15,
            duration: processing ? 420 : 220 + i * 70,
            useNativeDriver: true,
          }),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, processing, anims]);

  return (
    <View style={styles.row}>
      {anims.map((anim, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              backgroundColor: processing ? '#9B59B6' : color,
              transform: [{ scaleY: anim }],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 36,
    flex: 1,
  },
  bar: {
    width: 6,
    height: 32,
    borderRadius: 2,
  },
});
