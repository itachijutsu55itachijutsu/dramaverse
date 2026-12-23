import { Tabs } from "expo-router";
import { Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import brand from "../../../../packages/config/brand.json";
const TABS = [
  ["index", "Home", "⌂"],
  ["explore", "Explore", "⌕"],
  ["list", "My List", "▣"],
  ["profile", "Profile", "☺"],
] as const;
export default function Layout() {
  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: brand.background }}
    >
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: true,
          tabBarStyle: {
            backgroundColor: brand.background,
            borderTopColor: "#2a252c",
          },
          tabBarActiveTintColor: brand.accent,
          tabBarInactiveTintColor: brand.muted,
        }}
      >
        {TABS.map(([name, title, glyph]) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title,
              tabBarIcon: ({ color }) => (
                <Text style={{ color, fontSize: 22 }}>{glyph}</Text>
              ),
            }}
          />
        ))}
      </Tabs>
    </SafeAreaView>
  );
}