import { Tabs } from "expo-router";
import { View, Platform, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { AccountGate } from "../Account";
import { useApiary } from "../store";
import { Icon, ink, muted, line, honey } from "../ui";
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
        width: 54,
        height: 32,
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
                ...props
              }) => <Pressable {...props} />,
            }
          : {}),
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: ink,
        tabBarInactiveTintColor: muted,
        tabBarStyle: {
          borderTopColor: line,
          height: 68 + bottom,
          paddingTop: 6,
        },
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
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
  return (
    <AccountGate>
      <StatusBar style="dark" />
      <Navigation />
    </AccountGate>
  );
}
