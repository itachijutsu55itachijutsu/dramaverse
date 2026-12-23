import { useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import brand from "../../../../packages/config/brand.json";
import { request, type Drama } from "../../src/common";

type Row = { id: string; title: string; sponsored: boolean; items: Drama[] };

const GLYPHS: Record<string, string> = {
  romance: "♥",
  ceo: "♛",
  drama: "☺",
  revenge: "☆",
};
const DEFAULT_CATEGORIES = ["Romance", "CEO", "Drama", "Revenge"];

// "DramaVerse" -> white "Drama" + accent "Verse"
const split = brand.name.search(/[A-Z][a-z]*$/);
const nameStart = split > 0 ? brand.name.slice(0, split) : brand.name;
const nameEnd = split > 0 ? brand.name.slice(split) : "";

function SectionHeader({
  icon,
  title,
  onMore,
}: {
  icon: string;
  title: string;
  onMore?: () => void;
}) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle}>
        <Text style={{ color: brand.accent }}>{icon}</Text> {title}
      </Text>
      {onMore && (
        <Pressable accessibilityRole="link" onPress={onMore} hitSlop={10}>
          <Text style={s.seeAll}>See All ›</Text>
        </Pressable>
      )}
    </View>
  );
}

function PosterCard({ d, width }: { d: Drama; width: number }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={d.title}
      onPress={() => router.push(("/title/" + d.slug) as never)}
      style={{ width, marginRight: 10 }}
    >
      <View>
        <Image
          source={{ uri: d.poster }}
          style={{
            width,
            height: width * 1.5,
            borderRadius: 12,
            backgroundColor: "#282329",
          }}
          resizeMode="cover"
        />
        {!!d.genres?.[0] && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{d.genres[0]}</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={1} style={s.cardTitle}>
        {d.title}
      </Text>
    </Pressable>
  );
}

function PosterRow({ items, width }: { items: Drama[]; width: number }) {
  return (
    <FlatList
      horizontal
      showsHorizontalScrollIndicator={false}
      data={items}
      keyExtractor={(d) => d._id ?? d.slug}
      renderItem={({ item }) => <PosterCard d={item} width={width} />}
    />
  );
}

export default function Home() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const inner = width - 32;
  const cardWidth = Math.floor((inner - 30) / 3.4);
  const [slide, setSlide] = useState(0);

  const dramas = useQuery({
    queryKey: ["home-dramas"],
    queryFn: ({ signal }) => request<Drama[]>("/dramas?page=1", "GET", signal),
  });
  const shelves = useQuery({
    queryKey: ["home"],
    queryFn: ({ signal }) => request<Row[]>("/home", "GET", signal),
  });

  const all = dramas.data ?? [];
  const hero = all.slice(0, 4);
  const genres = [...new Set(all.flatMap((d) => d.genres ?? []))].slice(0, 8);
  const categories = genres.length ? genres : DEFAULT_CATEGORIES;

  function onSlide(e: NativeSyntheticEvent<NativeScrollEvent>) {
    setSlide(Math.round(e.nativeEvent.contentOffset.x / inner));
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: brand.background }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      <View style={s.header}>
        <Text style={s.logo}>
          <Text style={{ color: brand.accent }}>▶ </Text>
          {nameStart}
          <Text style={{ color: brand.accent }}>{nameEnd}</Text>
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search"
          hitSlop={12}
          onPress={() => router.push("/explore" as never)}
        >
          <Text style={s.search}>⌕</Text>
        </Pressable>
      </View>

      {dramas.isPending && <Text style={s.muted}>Loading series…</Text>}
      {dramas.isError && (
        <Pressable
          accessibilityRole="button"
          onPress={() => void dramas.refetch()}
        >
          <Text style={s.muted}>
            Unable to reach the catalog. Tap to retry.
          </Text>
        </Pressable>
      )}
      {dramas.isSuccess && all.length === 0 && (
        <Text style={s.muted}>The first series will appear here.</Text>
      )}

      {hero.length > 0 && (
        <View>
          <FlatList
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            data={hero}
            keyExtractor={(d) => d._id ?? d.slug}
            onMomentumScrollEnd={onSlide}
            getItemLayout={(_, i) => ({
              length: inner,
              offset: inner * i,
              index: i,
            })}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={item.title}
                onPress={() => router.push(("/title/" + item.slug) as never)}
                style={[s.hero, { width: inner, height: inner * 0.95 }]}
              >
                <Image
                  source={{ uri: item.poster }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                />
                <View style={s.shadeWide} />
                <View style={s.shadeNarrow} />
                <View style={s.heroText}>
                  <Text numberOfLines={2} style={s.heroTitle}>
                    {item.title}
                  </Text>
                  <Text numberOfLines={2} style={s.heroSub}>
                    {item.synopsis}
                  </Text>
                  <View style={s.watch}>
                    <Text style={s.watchText}>▶  Watch Now</Text>
                  </View>
                </View>
              </Pressable>
            )}
          />
          {hero.length > 1 && (
            <View style={s.dots}>
              {hero.map((d, i) => (
                <View
                  key={d._id ?? d.slug}
                  style={[
                    s.dot,
                    i === slide && { backgroundColor: brand.accent },
                  ]}
                />
              ))}
            </View>
          )}
        </View>
      )}

      {all.length > 0 && (
        <>
          <SectionHeader
            icon="🔥"
            title="Trending Now"
            onMore={() => router.push("/explore" as never)}
          />
          <PosterRow items={all} width={cardWidth} />

          <SectionHeader
            icon="▦"
            title="Browse by Category"
            onMore={() => router.push("/explore" as never)}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {categories.map((name) => (
              <Pressable
                key={name}
                accessibilityRole="link"
                onPress={() =>
                  router.push({
                    pathname: "/explore",
                    params: { q: name },
                  } as never)
                }
                style={[s.category, { width: cardWidth + 10 }]}
              >
                <Text style={s.categoryGlyph}>
                  {GLYPHS[name.toLowerCase()] ?? "★"}
                </Text>
                <Text numberOfLines={1} style={s.categoryName}>
                  {name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      {shelves.data?.map((row) => (
        <View key={row.id}>
          <SectionHeader icon="★" title={row.title} />
          {row.sponsored && <Text style={s.sponsored}>Sponsored</Text>}
          <PosterRow items={row.items} width={cardWidth} />
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  logo: { color: brand.foreground, fontSize: 28, fontWeight: "800" },
  search: { color: brand.foreground, fontSize: 30 },
  muted: { color: brand.muted, fontSize: 16, marginVertical: 12 },
  hero: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#282329",
    justifyContent: "flex-end",
  },
  shadeWide: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  shadeNarrow: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "62%",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  heroText: { padding: 18, width: "70%", gap: 8 },
  heroTitle: {
    color: brand.foreground,
    fontSize: 28,
    fontWeight: "800",
    lineHeight: 32,
  },
  heroSub: { color: brand.muted, fontSize: 14 },
  watch: {
    alignSelf: "flex-start",
    backgroundColor: brand.accent,
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 22,
    marginTop: 4,
  },
  watchText: { color: "white", fontSize: 16, fontWeight: "700" },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 7,
    marginTop: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4a434a",
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 12,
  },
  sectionTitle: { color: brand.foreground, fontSize: 22, fontWeight: "800" },
  seeAll: { color: brand.muted, fontSize: 15 },
  sponsored: { color: brand.muted, fontSize: 13, marginBottom: 6 },
  badge: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: "white", fontSize: 11, fontWeight: "600" },
  cardTitle: {
    color: brand.foreground,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 6,
  },
  category: {
    backgroundColor: "#211d23",
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: "center",
    gap: 8,
  },
  categoryGlyph: { color: brand.foreground, fontSize: 26 },
  categoryName: { color: brand.foreground, fontSize: 15 },
});