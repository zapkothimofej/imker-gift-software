import {
  createContext,
  useCallback,
  useRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, {
  G,
  Path,
  Circle,
  Rect,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
import storage from "expo-sqlite/kv-store";
import { appName } from "../../app/lib/brand";
import { useApiary } from "./store";
import { entrance } from "./ApiaryArt";

type Point = { x: number; y: number };
type NativeView = React.ComponentRef<typeof View>;
export const IntroTarget =
  createContext<React.RefObject<NativeView | null> | null>(null);

const introKey = "medova.intro.seen";
function hasSeenIntro() {
  try {
    return storage.getItemSync(introKey) === "1";
  } catch {
    return true;
  }
}

export function MedovaLaunch({ children }: { children: ReactNode }) {
  const [compact] = useState(hasSeenIntro);
  const [done, setDone] = useState(false);
  const hive = useRef<NativeView>(null);
  const finish = useCallback(() => {
    setDone(true);
    if (!compact)
      storage.setItem(introKey, "1").catch(() => {
        // A failed preference write must not prevent access to the journal.
      });
  }, [compact]);
  return (
    <IntroTarget.Provider value={done ? null : hive}>
      {children}
      {!done && <Intro compact={compact} hive={hive} finish={finish} />}
    </IntroTarget.Provider>
  );
}

function Intro({
  compact,
  hive,
  finish,
}: {
  compact: boolean;
  hive: React.RefObject<NativeView | null>;
  finish: () => void;
}) {
  const { t } = useApiary();
  const { width, height } = useWindowDimensions();
  const overlay = useRef<NativeView>(null);
  const [progress] = useState(() => new Animated.Value(compact ? 440 : 0));
  const [target, setTarget] = useState<Point | null | undefined>();
  const k = Math.min(width / 576, height / 850, 0.9);

  useEffect(() => {
    let active = true;
    const timeout = setTimeout(finish, 1600);
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!active) return;
        if (reduced) return finish();
        // Measure once after layout. Missing artwork (login, small screens)
        // gets the short fade instead of a flight to an arbitrary position.
        const resolve = (point: Point | null) => {
          if (active)
            setTarget((current) => (current === undefined ? point : current));
        };
        const art = hive.current;
        if (!art || !overlay.current) return resolve(null);
        overlay.current.measureInWindow((left, top) => {
          if (!active) return;
          art.measureInWindow((x, y, w, h) =>
            resolve(
              w && h && hive.current === art
                ? { x: x - left + w * entrance.x, y: y - top + h * entrance.y }
                : null,
            ),
          );
        });
      })
      .catch(finish);
    const fallback = setTimeout(
      () => setTarget((current) => (current === undefined ? null : current)),
      180,
    );
    return () => {
      active = false;
      clearTimeout(timeout);
      clearTimeout(fallback);
    };
  }, [hive, finish]);

  useEffect(() => {
    if (target === undefined) return;
    if (compact && !target) return finish();
    const animation = Animated.timing(progress, {
      toValue: target ? 1260 : 780,
      duration: compact ? 540 : target ? 1050 : 650,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) finish();
    });
    return () => animation.stop();
  }, [compact, finish, progress, target]);

  const tween = (inputRange: number[], outputRange: number[]) =>
    progress.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  const dx = target ? target.x - width / 2 : 0;
  const dy = target ? target.y - height / 2 - 20 * k : 0;
  // Sample the curve once. Android interpolates the positions on the UI
  // thread, including the acceleration out of the word and into the hive.
  const times = Array.from({ length: 64 }, (_, i) => i * 20);
  const smooth = (v: number) => {
    const t = Math.max(0, Math.min(1, v));
    return t * t * (3 - 2 * t);
  };
  const path = times.map((ms) => {
    const flight = smooth((ms - 440) / 790);
    const arc = Math.sin(Math.PI * flight);
    if (compact)
      return {
        x: dx - (1 - flight) * 70 * k,
        y: dy + ((1 - flight) * 24 - 21 * arc) * k,
      };
    return {
      x: dx * flight + 43 * k * arc,
      y: dy * flight - 58 * k * arc,
    };
  });
  const x = tween(
    times,
    path.map((point) => point.x),
  );
  const y = tween(
    times,
    path.map((point) => point.y),
  );
  const flap = Array.from({ length: 41 }, (_, i) => 440 + i * 20);
  const beeSize = (compact ? 61 : 200) * k;
  return (
    <Pressable
      pointerEvents={compact ? "none" : "auto"}
      ref={overlay}
      collapsable={false}
      style={StyleSheet.absoluteFill}
      onPress={finish}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {!compact && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "#ffe19a",
              opacity: tween([430, target ? 860 : 760], [1, 0]),
            },
          ]}
        />
      )}
      <Animated.View
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 0,
          height: 0,
          opacity: compact
            ? target
              ? tween([440, 540, 1140, 1240], [0, 1, 1, 0])
              : 0
            : target
              ? tween([1170, 1250], [1, 0])
              : tween([490, 745], [1, 0]),
          transform: [{ translateX: x }, { translateY: y }],
        }}
      >
        {!compact && (
          <Animated.View
            renderToHardwareTextureAndroid
            style={{
              position: "absolute",
              left: -240 * k,
              top: -55 * k,
              width: 480 * k,
              height: 110 * k,
              justifyContent: "center",
              opacity: tween([145, 320, 430], [1, 0.75, 0]),
              transform: [
                { scale: tween([130, 220, 350, 455], [1, 0.89, 0.31, 0.05]) },
              ],
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ textAlign: "center", color: "#562e16", fontSize: 56 * k, fontFamily: "Vollkorn", letterSpacing: -1.5 * k }}
            >
              {t(appName.ru, appName.de)}
            </Text>
          </Animated.View>
        )}
        <Animated.View
          style={{
            position: "absolute",
            width: beeSize,
            height: beeSize,
            left: -beeSize / 2,
            top: -beeSize / 2,
            opacity: tween([225, 340], [0, 1]),
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [260, 480, 810, 1030, 1230],
                  outputRange: ["0deg", "-9deg", "-38deg", "-23deg", "0deg"],
                  extrapolate: "clamp",
                }),
              },
              {
                scale: tween(
                  [220, 340, 455, 545, 680, 800, 920, 1040, 1160, 1240],
                  [0.12, 0.54, 1.04, 1, 0.93, 0.73, 0.48, 0.29, 0.16, 0.04],
                ),
              },
            ],
          }}
        >
          <Animated.View
            renderToHardwareTextureAndroid
            style={{
              position: "absolute",
              width: beeSize,
              height: beeSize,
              top: -0.09 * beeSize,
              opacity: tween([315, 415], [0, 1]),
              transform: [
                {
                  scaleY: tween(
                    flap,
                    flap.map(
                      (_, i) => 0.76 + 0.24 * Math.cos((i * Math.PI) / 3),
                    ),
                  ),
                },
              ],
            }}
          >
            <Svg width="100%" height="100%" viewBox="-50 -50 100 100">
              <G stroke="#562e16" strokeWidth="2.7">
                <Path
                  transform="rotate(15)"
                  d="M0 0C-14 -7 -19 -36 -3 -36C13 -36 14 -14 0 0Z"
                  fill="#fff1c8"
                />
                <Path
                  transform="rotate(-43)"
                  d="M0 0C-14 -7 -19 -36 -3 -36C13 -36 14 -14 0 0Z"
                  fill="#fffbee"
                />
              </G>
            </Svg>
          </Animated.View>
          <View renderToHardwareTextureAndroid style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" viewBox="-50 -50 100 100">
              <Defs>
                <LinearGradient id="gold" x1="25%" x2="70%" y1="0%" y2="100%">
                  <Stop offset="0" stopColor="#ffb628" />
                  <Stop offset="62%" stopColor="#f39818" />
                  <Stop offset="1" stopColor="#df740c" />
                </LinearGradient>
              </Defs>

              <G fill="#562e16" transform="translate(2 -1)">
                <Path d="M-26 -4L-39 1 -25 6Z" />
                <Rect x="-32" y="-16" width="57" height="34" rx="17" />
                <Path
                  fill="url(#gold)"
                  d="M-18 -13Q-26 1 -18 15Q-34 11 -28 -5Q-25 -11 -18 -13ZM-10 -13H-1Q-8 1 -1 15H-10Q-18 1 -10 -13ZM7 -13H10A14 14 0 0 1 10 15H7Q0 1 7 -13Z"
                />
                <Circle cx="23" cy="-2" r="13" fill="#562e16" />
                <Circle cx="27" cy="-5" r="2.5" fill="#fff9de" />
                <Path
                  d="M19 -12Q17 -22 22 -25M26 -12Q29 -20 36 -20"
                  stroke="#562e16"
                  strokeWidth="2.6"
                  fill="none"
                  strokeLinecap="round"
                />
                <G fill="#562e16">
                  <Circle cx="22" cy="-25" r="2.4" />
                  <Circle cx="36" cy="-20" r="2.4" />
                </G>
              </G>
            </Svg>
          </View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
