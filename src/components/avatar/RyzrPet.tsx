import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Colors } from '../../constants/theme';
import { AvatarMood } from '../../lib/avatar';

// The companion, drawn from scratch with react-native-svg rather than loaded
// as art. That is a deliberate trade: a procedural creature ships over OTA
// with no files in the `exercise-media` bucket, scales to any size without
// assets per density, and takes its colours from `Colors` so it can never
// drift from the theme. The cost is that it is a stylised ember cub rather
// than illustrated art.
//
// If hand-drawn or AI-generated art replaces it later, keep this component's
// props — every caller talks to it through `stage`/`mood`/`glow` only, so the
// swap is local to this file.

interface Props {
  /** Stage index, 0 (egg) .. 5 (titan). */
  stage: number;
  mood: AvatarMood;
  /** 0..1 liveliness. Drives colour warmth, flame size and breathing speed. */
  glow: number;
  /** Rendered square size in px. */
  size?: number;
  /** 0..1 progress through the egg stage; draws cracks as it fills. */
  crack?: number;
  /** Set false to render a still frame (lists, share cards, reduce motion). */
  animate?: boolean;
  style?: ViewStyle;
}

/** Per-stage proportions. `body` and `head` are multipliers on the base
 *  geometry; the rest are feature switches. The head multiplier falls behind
 *  the body one on purpose, so young stages are big-headed and read as cute
 *  while late stages read as powerful. */
const ART = [
  /* 0 egg       */ { body: 0.0, head: 0.0, ears: 'none', legs: 0, tail: 0, mane: 0, horns: false, crown: false, embers: 0 },
  /* 1 hatchling */ { body: 0.56, head: 0.64, ears: 'nub', legs: 2, tail: 0.5, mane: 0, horns: false, crown: false, embers: 0 },
  /* 2 cub       */ { body: 0.72, head: 0.72, ears: 'point', legs: 4, tail: 0.78, mane: 0, horns: false, crown: false, embers: 2 },
  /* 3 scrapper  */ { body: 0.85, head: 0.80, ears: 'point', legs: 4, tail: 0.98, mane: 0.6, horns: false, crown: false, embers: 3 },
  /* 4 beast     */ { body: 0.94, head: 0.87, ears: 'point', legs: 4, tail: 1.15, mane: 0.85, horns: true, crown: false, embers: 5 },
  /* 5 titan     */ { body: 1.0, head: 0.92, ears: 'point', legs: 4, tail: 1.3, mane: 1.0, horns: true, crown: true, embers: 7 },
] as const;

/** Colour the creature loses as it dims: ember orange cools towards ash. */
const ASH = '#6B5A52';
const ASH_DEEP = '#4A3F3A';

function lerpHex(from: string, to: string, t: number): string {
  const n = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = n(from);
  const [r2, g2, b2] = n(to);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return `#${[mix(r1, r2), mix(g1, g2), mix(b1, b2)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** A symmetric flame teardrop pointing up from (ax, ay). Used for the tail,
 *  the mane tufts and the titan's crown, so they all read as the same fire. */
function flamePath(ax: number, ay: number, w: number, h: number): string {
  return [
    `M ${ax} ${ay}`,
    `C ${ax - w} ${ay - h * 0.35}, ${ax - w * 0.72} ${ay - h * 0.78}, ${ax} ${ay - h}`,
    `C ${ax + w * 0.72} ${ay - h * 0.78}, ${ax + w} ${ay - h * 0.35}, ${ax} ${ay}`,
    'Z',
  ].join(' ');
}

/** A curling, tapered tail sweeping up and back from (x, y). The flame
 *  teardrop was tried here first and reads as a feather or a wing bolted to
 *  the creature's back — a tail needs the curve and the taper to read as
 *  part of the animal. */
function tailPath(x: number, y: number, len: number, w: number): string {
  const tipX = x - len * 0.5;
  const tipY = y - len;
  return [
    `M ${x} ${y}`,
    `C ${x - len * 0.75} ${y - len * 0.1}, ${tipX - w * 0.6} ${tipY + len * 0.4}, ${tipX} ${tipY}`,
    `C ${tipX + w * 1.15} ${tipY + len * 0.4}, ${x - len * 0.2} ${y - len * 0.08}, ${x + w * 0.55} ${y + w * 0.35}`,
    'Z',
  ].join(' ');
}

const SLEEPING: AvatarMood[] = ['sleepy', 'cold'];

export function RyzrPet({ stage, mood, glow, size = 96, crack = 0, animate = true, style }: Props) {
  const tier = ART[Math.max(0, Math.min(ART.length - 1, Math.round(stage)))];
  const asleep = SLEEPING.includes(mood);

  // Gradient ids MUST be unique per instance. SVG ids are document-global, so
  // two pets on one screen with a shared id both resolve `url(#...)` to
  // whichever was mounted first — every creature would then render in the
  // first one's colours and the dimming would silently do nothing.
  // `useId` output contains colons, which are not safe in an SVG id.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bodyFill = `pet-body-${uid}`;
  const fireFill = `pet-fire-${uid}`;

  // --- motion -------------------------------------------------------------
  const breath = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const moving = animate && !reduceMotion;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { if (alive) setReduceMotion(on); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    if (!moving) {
      breath.setValue(0);
      return;
    }
    // A dim creature breathes slowly — the drop in pace is as much of the
    // "it misses you" signal as the colour is.
    const period = 1500 + (1 - glow) * 2200;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: period, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [moving, glow, breath]);

  useEffect(() => {
    // Blinking is what makes it feel alive. A sleeping creature has its eyes
    // shut already, so there is nothing to blink.
    if (!moving || asleep || tier.legs === 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        setBlinking(true);
        setTimeout(() => setBlinking(false), 130);
        schedule();
      }, 2600 + Math.random() * 3400);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [moving, asleep, tier.legs]);

  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });

  // --- colour -------------------------------------------------------------
  const cool = 1 - Math.max(0, Math.min(1, glow)); // 0 = fully lit, 1 = ash
  const shellTop = lerpHex(Colors.flame, ASH, cool);
  const shellBottom = lerpHex(Colors.primaryDark, ASH_DEEP, cool);
  const fire = lerpHex('#FFC06B', ASH, cool * 0.85);
  const fireCore = lerpHex(Colors.flame, ASH, cool * 0.85);

  // --- geometry (viewBox is 100x100, ground at y=86) ----------------------
  const GROUND = 86;
  const legLen = 7 * tier.body;
  const bodyRx = 19 * tier.body;
  const bodyRy = 12.5 * tier.body;
  const bodyCy = GROUND - legLen - bodyRy;
  const headR = 14.5 * tier.head;
  const headCx = 52;
  const headCy = bodyCy - bodyRy * 0.55 - headR * 0.6;
  const eyeR = headR * 0.17;
  const eyeY = headCy + headR * 0.04;

  const label =
    tier.legs === 0
      ? 'Your ember egg'
      : `Your companion, ${asleep ? 'dimmed from time away' : 'glowing'}`;

  return (
    <Animated.View
      style={[{ width: size, height: size, transform: [{ scale }] }, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={bodyFill} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={shellTop} />
            <Stop offset="1" stopColor={shellBottom} />
          </LinearGradient>
          <LinearGradient id={fireFill} x1="0" y1="1" x2="0" y2="0">
            <Stop offset="0" stopColor={fireCore} />
            <Stop offset="1" stopColor={fire} stopOpacity={0.85} />
          </LinearGradient>
        </Defs>

        {/* Ground glow — the warmth it casts, and the first thing to go when
            it cools. */}
        <Ellipse
          cx={50}
          cy={GROUND + 2}
          rx={22 * Math.max(tier.body, 0.6)}
          ry={3.4}
          fill={fireCore}
          opacity={0.1 + 0.22 * glow}
        />

        {tier.legs === 0 ? (
          <EggArt crack={crack} top={shellTop} bottom={shellBottom} ground={GROUND} bodyFill={bodyFill} />
        ) : (
          <G>
            {/* Floating embers — more of them at higher stages, and they fade
                out as the creature cools. */}
            {Array.from({ length: tier.embers }).map((_, i) => {
              // Kept close to the silhouette: drifted out to the frame
              // edges they read as stray dots rather than as its own heat.
              const spots = [
                [30, 34, 1.5], [70, 28, 1.3], [24, 52, 1.1], [77, 48, 1.4],
                [40, 20, 1.2], [60, 17, 1.0], [20, 38, 1.2],
              ];
              const [cx, cy, r] = spots[i % spots.length];
              return <Circle key={i} cx={cx} cy={cy} r={r} fill={fire} opacity={0.25 + 0.5 * glow} />;
            })}

            {/* Tail flame, behind the body and deliberately tall. Tucked in
                tight against the body it just reads as a stubby arm, so it is
                anchored past the body edge and given real height — it is the
                clearest signal of how hot the creature is running. */}
            {tier.tail > 0 &&
              (() => {
                // Narrow and swept away from the body. Wide and upright it
                // reads as a wing growing out of the creature's back rather
                // than as a tail of fire.
                const ax = 50 - bodyRx * 0.78;
                const ay = bodyCy + bodyRy * 0.62;
                const len = (14 + 9 * tier.tail) * (0.6 + 0.4 * glow);
                return (
                  <Path
                    d={tailPath(ax, ay, len, 6 * tier.tail + 1.5)}
                    fill={`url(#${fireFill})`}
                  />
                );
              })()}

            {/* Mane tufts, arcing from the back of the head over the top. */}
            {tier.mane > 0 &&
              [-108, -86, -62, -36, -10].map((deg, i) => {
                const rad = (deg * Math.PI) / 180;
                const x = headCx + headR * 0.94 * Math.sin(rad);
                const y = headCy - headR * 0.94 * Math.cos(rad);
                const h = (5 + 4 * tier.mane) * (0.7 + 0.3 * glow);
                return (
                  <Path
                    key={i}
                    d={flamePath(x, y, 3 * tier.mane + 1.4, h)}
                    fill={`url(#${fireFill})`}
                    transform={`rotate(${deg} ${x} ${y})`}
                  />
                );
              })}

            {/* Back legs — drawn before the body, darker and shorter, so the
                creature has depth. Four evenly spaced stumps in one row read
                as a caterpillar; a back pair peeking out behind a front pair
                reads as an animal. */}
            {tier.legs === 4 &&
              [-0.86, 0.86].map((f) => (
                <Rect
                  key={f}
                  x={50 + bodyRx * f - 3 * tier.body}
                  y={GROUND - legLen * 0.8}
                  width={6 * tier.body}
                  height={legLen * 0.8 + 1}
                  rx={2.8 * tier.body}
                  fill={lerpHex(Colors.primaryDark, ASH_DEEP, Math.min(1, cool + 0.25))}
                />
              ))}

            {/* Body and belly. */}
            <Ellipse cx={50} cy={bodyCy} rx={bodyRx} ry={bodyRy} fill={`url(#${bodyFill})`} />
            <Ellipse
              cx={51}
              cy={bodyCy + bodyRy * 0.34}
              rx={bodyRx * 0.56}
              ry={bodyRy * 0.5}
              fill={fire}
              opacity={0.3 + 0.25 * glow}
            />

            {/* Front feet, in front of the body so they sit under the belly. */}
            {[-0.44, 0.44].map((f) => (
              <Rect
                key={f}
                x={50 + bodyRx * f - 3.4 * tier.body}
                y={GROUND - legLen}
                width={6.8 * tier.body}
                height={legLen + 1}
                rx={3.1 * tier.body}
                fill={shellBottom}
              />
            ))}

            {/* Ears. */}
            {(tier.ears === 'nub'
              ? [-0.58, 0.58].map((f) => ({ f, h: headR * 0.62, w: headR * 0.36 }))
              : [-0.62, 0.62].map((f) => ({ f, h: headR * 1.05, w: headR * 0.34 }))
            ).map(({ f, h, w }, i) => {
              const x = headCx + headR * f;
              const y = headCy - headR * 0.76;
              return (
                <Path
                  key={i}
                  d={`M ${x - w} ${y + h * 0.3} Q ${x + f * w * 0.6} ${y - h} ${x + w} ${y + h * 0.35} Z`}
                  fill={shellBottom}
                />
              );
            })}

            {/* Horns, from the beast stage on. */}
            {tier.horns &&
              [-1, 1].map((s) => {
                const x = headCx + s * headR * 0.66;
                const y = headCy - headR * 0.6;
                return (
                  <Path
                    key={s}
                    d={`M ${x} ${y} C ${x + s * 2.5} ${y - 5}, ${x + s * 6.5} ${y - 6.5}, ${x + s * 7.5} ${y - 12}`}
                    stroke={lerpHex('#FFD9A8', ASH, cool)}
                    strokeWidth={3.1}
                    strokeLinecap="round"
                    fill="none"
                  />
                );
              })}

            {/* Crown flame — the titan burns from the head. */}
            {tier.crown && (
              <Path
                d={flamePath(headCx, headCy - headR * 0.92, 5, 11 * (0.6 + 0.4 * glow))}
                fill={`url(#${fireFill})`}
              />
            )}

            {/* Head. */}
            <Circle cx={headCx} cy={headCy} r={headR} fill={`url(#${bodyFill})`} />
            {/* Muzzle. */}
            <Ellipse
              cx={headCx + headR * 0.08}
              cy={headCy + headR * 0.46}
              rx={headR * 0.42}
              ry={headR * 0.3}
              fill={fire}
              opacity={0.26 + 0.2 * glow}
            />

            <Face
              asleep={asleep}
              blinking={blinking}
              mood={mood}
              cx={headCx}
              eyeY={eyeY}
              eyeR={eyeR}
              headR={headR}
              headCy={headCy}
              ink={lerpHex(Colors.onPrimary, ASH_DEEP, cool * 0.5)}
              sclera={lerpHex('#FFF3E6', '#CFC6C0', cool)}
            />
          </G>
        )}
      </Svg>
    </Animated.View>
  );
}

function Face({
  asleep, blinking, mood, cx, eyeY, eyeR, headR, headCy, ink, sclera,
}: {
  asleep: boolean; blinking: boolean; mood: AvatarMood; cx: number;
  eyeY: number; eyeR: number; headR: number; headCy: number; ink: string; sclera: string;
}) {
  const dx = headR * 0.4;
  const shut = asleep || blinking;
  const wide = mood === 'fired_up';
  const r = eyeR * (wide ? 1.18 : 1);

  const mouthY = headCy + headR * 0.6;
  const mouthW = headR * 0.3;
  // A closed arc for a grin, a flat line when it has gone cold.
  const mouth =
    mood === 'cold'
      ? `M ${cx - mouthW} ${mouthY} L ${cx + mouthW} ${mouthY}`
      : wide
        ? `M ${cx - mouthW} ${mouthY - 1} Q ${cx} ${mouthY + mouthW * 1.5} ${cx + mouthW} ${mouthY - 1}`
        : `M ${cx - mouthW} ${mouthY} Q ${cx} ${mouthY + mouthW * 0.9} ${cx + mouthW} ${mouthY}`;

  return (
    <G>
      {[-1, 1].map((s) =>
        shut ? (
          <Path
            key={s}
            d={`M ${cx + s * dx - r} ${eyeY} Q ${cx + s * dx} ${eyeY + r * 1.1} ${cx + s * dx + r} ${eyeY}`}
            stroke={ink}
            strokeWidth={1.5}
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <G key={s}>
            <Circle cx={cx + s * dx} cy={eyeY} r={r} fill={sclera} />
            <Circle cx={cx + s * dx} cy={eyeY + r * 0.1} r={r * 0.52} fill={ink} />
            <Circle cx={cx + s * dx - r * 0.3} cy={eyeY - r * 0.35} r={r * 0.2} fill={sclera} />
          </G>
        )
      )}
      <Path d={mouth} stroke={ink} strokeWidth={1.6} strokeLinecap="round" fill="none" />
    </G>
  );
}

/** The pre-hatch stage. Cracks deepen with progress so the egg itself shows
 *  that something is coming, rather than sitting inert until it pops. */
function EggArt({ crack, top, bottom, ground, bodyFill }: { crack: number; top: string; bottom: string; ground: number; bodyFill: string }) {
  const cy = ground - 20;
  return (
    <G>
      <Path
        d={`M 50 ${cy - 24} C 64 ${cy - 20} 72 ${cy - 2} 72 ${cy + 6}
            C 72 ${cy + 18} 62 ${ground} 50 ${ground}
            C 38 ${ground} 28 ${cy + 18} 28 ${cy + 6}
            C 28 ${cy - 2} 36 ${cy - 20} 50 ${cy - 24} Z`}
        fill={`url(#${bodyFill})`}
      />
      {/* Speckles — reads as a shell rather than a blob. */}
      {[[42, cy - 8, 1.5], [58, cy - 2, 1.8], [47, cy + 9, 1.4], [61, cy + 14, 1.2]].map(
        ([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill={bottom} opacity={0.5} />
      )}
      {crack > 0.25 && (
        <Path
          d={`M 40 ${cy - 4} l 5 4 l -4 5 l 6 4`}
          stroke={top}
          strokeWidth={1.4}
          strokeLinecap="round"
          fill="none"
          opacity={Math.min(1, (crack - 0.25) * 2.2)}
        />
      )}
      {crack > 0.6 && (
        <Path
          d={`M 58 ${cy - 10} l -4 6 l 5 4 l -3 6`}
          stroke={top}
          strokeWidth={1.4}
          strokeLinecap="round"
          fill="none"
          opacity={Math.min(1, (crack - 0.6) * 2.5)}
        />
      )}
    </G>
  );
}
