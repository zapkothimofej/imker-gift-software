import type { ReactNode } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { palette } from "../../app/lib/appearance";
import { appName } from "../../app/lib/brand";
import { ApiaryArt } from "./ApiaryArt";
import { s } from "./ui";

const meadow = require("../../public/bienenwiese.webp");
const source = Image.resolveAssetSource(meadow);

function Meadow() {
  const { width, height } = useWindowDimensions();
  const frame = Math.min(height * 0.22, width * 0.47);
  const ratio =
    source?.width && source.height ? source.width / source.height : 2.5;
  const imageWidth = Math.max(width, frame * ratio);
  return (
    <View pointerEvents="none" style={{ height: frame, overflow: "hidden" }}>
      <Image
        accessible={false}
        source={meadow}
        fadeDuration={0}
        style={{
          position: "absolute",
          bottom: 0,
          left: (width - imageWidth) * 0.16,
          width: imageWidth,
          height: imageWidth / ratio,
        }}
      />
      <Svg width="100%" height="35%" accessible={false}>
        <Defs>
          <LinearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor={palette.parchment} />
            <Stop offset="1" stopColor={palette.parchment} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sky)" />
      </Svg>
    </View>
  );
}

export function AccessPage({
  german,
  switchLanguage,
  children,
}: {
  german: boolean;
  switchLanguage?: () => void;
  children: ReactNode;
}) {
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[s.page, { backgroundColor: palette.parchment }]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <View style={[s.row, { paddingHorizontal: 16, paddingTop: 8 }]}>
            <View style={[s.row, { flex: 1, gap: 4 }]}>
              <ApiaryArt width={38} />
              <Text
                style={[
                  s.title,
                  {
                    fontSize: german ? 21 : 18,
                    letterSpacing: -0.85,
                    flexShrink: 1,
                  },
                ]}
              >
                {german ? appName.de : appName.ru}
              </Text>
            </View>
            {switchLanguage && (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [s.quietButton, pressed && s.pressed]}
                onPress={switchLanguage}
              >
                <Text style={[s.label, { fontSize: 15 }]}>
                  {german ? "Русский" : "Deutsch"}
                </Text>
              </Pressable>
            )}
          </View>
          <View
            style={[
              s.content,
              {
                maxWidth: 450,
                paddingHorizontal: 20,
                justifyContent: "center",
                gap: 16,
              },
            ]}
          >
            {children}
          </View>
          <Meadow />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
