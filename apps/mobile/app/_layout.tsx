import { Stack } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { loadList } from "../src/common";
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});
export default function Layout() {
  useEffect(() => {
    loadList().catch(() => Alert.alert("Saved list unavailable"));
  }, []);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: "#171317" },
            headerTintColor: "white",
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="title/[slug]" options={{ title: "Series" }} />
          <Stack.Screen name="watch/[id]" options={{ headerShown: false }} />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
