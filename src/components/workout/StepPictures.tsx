import React, { useEffect, useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts } from '../../constants/theme';

interface Props {
  /** One per cue. Some may not exist: those show the first picture. */
  urls: string[];
  cues: string[];
  height: number;
  active: boolean;
  fit: 'cover' | 'contain';
}

const STEP_MS = 4000;

/** An exercise's steps as pictures, playing in order like a clip. The words sit
 *  below the picture: over it they would hide the legs. */
export function StepPictures({ urls, cues, height, active, fit }: Props) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [missing, setMissing] = useState<number[]>([]);

  // Ready before their turn, and known to be missing before they'd show blank.
  useEffect(() => {
    let live = true;
    urls.slice(1).forEach((url, i) => {
      const gone = () => { if (live) setMissing((m) => [...m, i + 1]); };
      Image.prefetch(url).then((ok) => { if (!ok) gone(); }).catch(gone);
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!active || paused || cues.length < 2) return;
    const timer = setTimeout(() => setStep((s) => (s + 1) % cues.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [active, paused, step, cues.length]);

  const go = (by: number) => {
    setPaused(true);
    setStep((s) => (s + by + cues.length) % cues.length);
  };

  return (
    <View style={{ backgroundColor: Colors.surface, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
      <TouchableOpacity
        activeOpacity={1}
        onPress={() => setPaused((p) => !p)}
        accessibilityRole="button"
        accessibilityLabel={paused ? 'Play the steps' : 'Pause the steps'}
      >
        <Image
          source={{ uri: missing.includes(step) ? urls[0] : urls[step] }}
          style={{ width: '100%', height }}
          resizeMode={fit}
          fadeDuration={0}
          onError={() => setMissing((m) => [...m, step])}
        />
        {paused && (
          <View style={{ position: 'absolute', top: 12, right: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.background + 'CC', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="play" size={16} color={Colors.text} />
          </View>
        )}
      </TouchableOpacity>

      {/* Room for three lines, so the page below doesn't jump between steps. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 112, paddingVertical: 10 }}>
        <Arrow name="chevron-back" label="Previous step" onPress={() => go(-1)} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: Colors.primary, fontFamily: Fonts.monoBold, fontSize: 12, letterSpacing: 1, marginBottom: 4 }}>
            STEP {step + 1}/{cues.length}
          </Text>
          <Text style={{ color: Colors.text, fontFamily: Fonts.medium, fontSize: 16, lineHeight: 22 }}>{cues[step]}</Text>
        </View>
        <Arrow name="chevron-forward" label="Next step" onPress={() => go(1)} />
      </View>
    </View>
  );
}

function Arrow({ name, label, onPress }: { name: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={22} color={Colors.muted} />
    </TouchableOpacity>
  );
}
