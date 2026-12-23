import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  Image,
  TextInput,
  StyleSheet,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import brand from "../../../packages/config/brand.json";
export type Episode = {
  _id: string;
  season: number;
  number: number;
  title: string;
  access: string;
  price: number;
  releaseAt: string;
};
export type Drama = {
  _id: string;
  title: string;
  slug: string;
  poster: string;
  synopsis: string;
  genres: string[];
  episodes?: Episode[];
};
export async function request<T>(
  path: string,
  method = "GET",
  signal?: AbortSignal,
): Promise<T> {
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) throw Error("Set EXPO_PUBLIC_API_URL in the mobile environment.");
  const r = await fetch(base.replace(/\/$/, "") + path, { method, signal });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? "This episode is restricted."
        : r.status === 404
          ? "This episode is unavailable."
          : "Unable to reach the catalog.",
    );
  return r.json();
}
export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.background, padding: 16 },
  title: { color: brand.foreground, fontSize: 32, fontWeight: "800" },
  body: { color: brand.muted, fontSize: 16, marginVertical: 8 },
  button: {
    backgroundColor: brand.accent,
    minHeight: 46,
    borderRadius: 10,
    padding: 12,
    justifyContent: "center",
    marginVertical: 5,
  },
  label: { color: "white", fontSize: 16, fontWeight: "600" },
  input: {
    color: "white",
    backgroundColor: "#282329",
    padding: 12,
    borderRadius: 8,
    marginVertical: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginVertical: 8,
  },
});
export function Button({
  title,
  onPress,
}: {
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.button}
    >
      <Text style={styles.label}>{title}</Text>
    </Pressable>
  );
}
export const useList = create<{ slugs: string[]; ready: boolean }>(() => ({
  slugs: [],
  ready: false,
}));
export async function loadList() {
  const raw = await SecureStore.getItemAsync("dv.list");
  useList.setState({ slugs: raw ? JSON.parse(raw) : [], ready: true });
}
let pending = Promise.resolve();
export function toggle(slug: string) {
  pending = pending
    .catch(() => {})
    .then(async () => {
      const { slugs } = useList.getState();
      const next = slugs.includes(slug)
        ? slugs.filter((s) => s !== slug)
        : [slug, ...slugs];
      await SecureStore.setItemAsync("dv.list", JSON.stringify(next));
      useList.setState({ slugs: next });
    });
  return pending;
}
export function Row({ d }: { d: Drama }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(("/title/" + d.slug) as never)}
      style={styles.row}
    >
      <Image
        source={{ uri: d.poster }}
        style={{ width: 74, height: 105, borderRadius: 8 }}
      />
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{d.title}</Text>
        <Text style={styles.body}>{d.genres.join(" · ")}</Text>
      </View>
    </Pressable>
  );
}
export function Catalog({ explore = false }: { explore?: boolean }) {
  const params = useLocalSearchParams<{ q?: string }>();
  const initial = typeof params.q === "string" ? params.q : "";
  const [draft, setDraft] = useState(initial),
    [q, setQ] = useState(initial),
    [page, setPage] = useState(1);
  useEffect(() => {
    if (explore && typeof params.q === "string") setDraft(params.q);
  }, [explore, params.q]);
  useEffect(() => {
    const h = setTimeout(() => {
      setPage(1);
      setQ(draft);
    }, 300);
    return () => clearTimeout(h);
  }, [draft]);
  const sections = useQuery({
    queryKey: ["home"],
    enabled: !explore,
    queryFn: ({ signal }) =>
      request<
        { id: string; title: string; sponsored: boolean; items: Drama[] }[]
      >("/home", "GET", signal),
  });
  const query = useQuery({
    queryKey: ["catalog", q, page],
    queryFn: ({ signal }) =>
      request<Drama[]>(
        "/dramas?q=" + encodeURIComponent(q) + "&page=" + page,
        "GET",
        signal,
      ),
  });
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{explore ? "Explore" : brand.name}</Text>
      {explore && (
        <TextInput
          accessibilityLabel="Search titles, genres or people"
          placeholder="Search titles, genres or people"
          placeholderTextColor={brand.muted}
          style={styles.input}
          value={draft}
          maxLength={120}
          onChangeText={setDraft}
        />
      )}
      <FlatList
        ListHeaderComponent={
          !explore ? (
            <>
              {sections.data?.map((row) => (
                <View key={row.id}>
                  <Text style={styles.label}>{row.title}</Text>
                  {row.sponsored && <Text style={styles.body}>Sponsored</Text>}
                  <FlatList
                    horizontal
                    data={row.items}
                    keyExtractor={(d) => d._id}
                    renderItem={({ item }) => (
                      <View style={{ width: 220 }}>
                        <Row d={item} />
                      </View>
                    )}
                  />
                </View>
              ))}
            </>
          ) : undefined
        }
        data={query.data ?? []}
        keyExtractor={(d) => d._id}
        renderItem={({ item }) => <Row d={item} />}
        ListEmptyComponent={
          <Text style={styles.body}>
            {query.isPending
              ? "Loading series…"
              : (query.error?.message ?? "No series available.")}
          </Text>
        }
        ListFooterComponent={
          <>
            {query.isError && (
              <Button title="Retry" onPress={() => void query.refetch()} />
            )}{" "}
            {page > 1 && (
              <Button title="Previous page" onPress={() => setPage(page - 1)} />
            )}{" "}
            {query.data?.length === 24 && (
              <Button title="Next page" onPress={() => setPage(page + 1)} />
            )}
          </>
        }
      />
    </View>
  );
}