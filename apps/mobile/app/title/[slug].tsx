import { useLocalSearchParams, useRouter } from "expo-router";
import { Text, Image, FlatList, View, Alert, Share } from "react-native";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  request,
  styles,
  toggle,
  useList,
  type Drama,
} from "../../src/common";
export default function Detail() {
  const { slug } = useLocalSearchParams<{ slug: string }>(),
    router = useRouter(),
    { slugs, ready } = useList();
  const q = useQuery({
    queryKey: ["drama", slug],
    queryFn: ({ signal }) =>
      request<Drama>("/dramas/" + encodeURIComponent(slug), "GET", signal),
  });
  const d = q.data;
  function play(id: string) {
    router.push({ pathname: "/watch/[id]", params: { id, slug } });
  }
  if (!d)
    return (
      <View style={styles.screen}>
        <Text style={styles.body}>{q.error?.message ?? "Loading series…"}</Text>
        {q.isError && <Button title="Retry" onPress={() => void q.refetch()} />}
      </View>
    );
  const first = d.episodes?.find(
    (e) => e.access === "free" && Date.parse(e.releaseAt) <= Date.now(),
  );
  return (
    <FlatList
      style={styles.screen}
      data={d.episodes ?? []}
      keyExtractor={(e) => e._id}
      ListHeaderComponent={
        <>
          <Image
            source={{ uri: d.poster }}
            style={{ height: 220, width: "100%" }}
            resizeMode="contain"
          />
          <Text style={styles.title}>{d.title}</Text>
          <Text style={styles.body}>{d.synopsis}</Text>
          {first && (
            <Button title="▶ Watch now" onPress={() => play(first._id)} />
          )}{" "}
          {ready && (
            <Button
              title={slugs.includes(slug) ? "Remove from My List" : "+ My List"}
              onPress={() => {
                toggle(slug).catch(() => Alert.alert("Could not save list"));
              }}
            />
          )}
          <Button
            title="Share series"
            onPress={() =>
              void Share.share({
                message:
                  d.title +
                  " " +
                  (process.env.EXPO_PUBLIC_WEB_URL ?? "") +
                  "/drama/" +
                  slug,
              })
            }
          />
        </>
      }
      renderItem={({ item }) => (
        <Button
          title={
            "S" +
            item.season +
            " · E" +
            item.number +
            "　" +
            item.title +
            "　" +
            item.access
          }
          onPress={() => play(item._id)}
        />
      )}
    />
  );
}
