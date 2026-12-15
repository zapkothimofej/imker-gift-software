import { MedovaLaunch } from "../MedovaIntro";
import { useEffect } from "react";
import { SplashScreen, Tabs } from "expo-router";
import { useFonts } from "expo-font";
import { View, Platform, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AccountGate } from "../Account";
import { useApiary } from "../store";
import { Icon, ink, muted, line, honey } from "../ui";
import { palette } from "../../../app/lib/appearance";

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Expo Go may already have handed off to the app.
});

function TabIcon({
  name,
  focused,
}: {
  name: "edit" | "book" | "hive";
  focused: boolean;
}) {
  return (
    <View
      style={{
        width: 50,
        height: 31,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: focused ? honey : "transparent",
      }}
    >
      <Icon name={name} color={focused ? ink : muted} />
    </View>
  );
}
function Navigation() {
  const { bottom } = useSafeAreaInsets();
  const { t } = useApiary();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        ...(Platform.OS === "android"
          ? {
              tabBarButton: ({
                ref,
                android_ripple,
                pressOpacity,
                hoverEffect,
                href,
                style,
                ...props
              }) => (
                <Pressable
                  {...props}
                  accessibilityRole="tab"
                  style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
                />
              ),
            }
          : {}),
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: ink,
        tabBarInactiveTintColor: muted,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: line,
          height: 64 + bottom,
          paddingTop: 5,
        },
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: {
          fontFamily: "Onest",
          fontSize: 13,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("Осмотр", "Durchsicht"),
          tabBarIcon: ({ focused }) => (
            <TabIcon name="edit" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: t("Журнал", "Journal"),
          tabBarIcon: ({ focused }) => (
            <TabIcon name="book" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="hives"
        options={{
          title: t("Пасека", "Völker"),
          tabBarIcon: ({ focused }) => (
            <TabIcon name="hive" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
export default function Layout() {
  const [loaded, error] = useFonts({
    Onest: require("../../assets/fonts/Onest.ttf"),
    Vollkorn: require("../../assets/fonts/Vollkorn.ttf"),
  });
  useEffect(() => {
    if (loaded || error) SplashScreen.hide();
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <>
      <StatusBar style="dark" />
      <AccountGate>
        <MedovaLaunch>
          <Navigation />
        </MedovaLaunch>
      </AccountGate>
    </>
  );
}
