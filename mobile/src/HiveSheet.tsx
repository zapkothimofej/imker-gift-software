import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  useAnimatedValue,
  PanResponder,
  Platform,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppModal } from "./AppModal";
import { palette } from "../../app/lib/appearance";

export function HiveSheet({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  if (Platform.OS !== "android")
    return (
      <AppModal
        presentationStyle="pageSheet"
        allowSwipeDismissal
        animationType="slide"
        onRequestClose={onClose}
      >
        {children}
      </AppModal>
    );
  return <AndroidSheet onClose={onClose}>{children}</AndroidSheet>;
}

function AndroidSheet({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const { height } = useWindowDimensions();
  const y = useAnimatedValue(0);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      subscription.remove();
      y.stopAnimation();
    };
  }, [y]);
  const drag = useMemo(
    () => createDrag(y, height, reduce, onClose),
    [y, height, reduce, onClose],
  );
  return (
    <AppModal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: palette.ink,
          opacity: y.interpolate({
            inputRange: [0, height],
            outputRange: [0.36, 0],
            extrapolate: "clamp",
          }),
        }}
      />
      <Animated.View
        style={{
          flex: 1,
          backgroundColor: palette.paper,
          transform: [{ translateY: y }],
        }}
      >
        <SafeAreaView edges={["top"]}>
          <View
            {...drag.panHandlers}
            style={{
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 42,
                height: 5,
                borderRadius: 3,
                backgroundColor: "#bcb7ac",
              }}
            />
          </View>
        </SafeAreaView>
        {children}
      </Animated.View>
    </AppModal>
  );
}

function createDrag(
  y: Animated.Value,
  height: number,
  reduce: boolean,
  onClose: () => void,
) {
  let start = 0,
    position = 0;
  function settle(close: boolean, vy: number) {
    const target = close ? height : 0;
    if (reduce) {
      y.setValue(target);
      if (close) onClose();
      return;
    }
    Animated.spring(y, {
      toValue: target,
      velocity: Math.max(-4, Math.min(4, vy)) * 1000,
      stiffness: 420,
      damping: 40,
      mass: 1,
      overshootClamping: true,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && close) onClose();
    });
  }
  return PanResponder.create({
    // Only the handle owns the pan. The list retains native scrolling and taps.
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      y.stopAnimation((value) => {
        start = position = value;
      });
    },
    onPanResponderMove: (_, g) => {
      if (g.numberActiveTouches !== 1) return;
      const next = start + g.dy;
      position = next < 0 ? next * 0.12 : next;
      y.setValue(position);
    },
    onPanResponderRelease: (_, g) =>
      settle(position > height * 0.38 || (position > 28 && g.vy > 0.75), g.vy),
    onPanResponderTerminate: () => settle(false, 0),
  });
}
