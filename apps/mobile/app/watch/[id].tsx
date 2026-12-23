import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEventListener } from "expo";
import { useQuery } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import { PlayerSettings } from "../../src/player-settings";
import { walletCall } from "../../src/guest";
import { request, Button, styles, type Drama } from "../../src/common";
export default function Watch() {
  const { id, slug } = useLocalSearchParams<{ id: string; slug: string }>();
  return <Playback key={id} id={id} slug={slug} />;
}
function Playback({ id, slug }: { id: string; slug: string }) {
  const router = useRouter(),
    touch = useRef(0),
    position = useRef(0),
    [error, setError] = useState("");
  const series = useQuery({
    queryKey: ["drama", slug],
    queryFn: () => request<Drama>("/dramas/" + encodeURIComponent(slug)),
  });
  const coin =
    series.data?.episodes?.find((e) => e._id === id)?.access === "coins";
  const vip =
    series.data?.episodes?.find((e) => e._id === id)?.access === "vip";
  const [unlockError, setUnlockError] = useState("");
  const token = useQuery({
    queryKey: ["play", id, coin, vip],
    enabled: !!series.data,
    queryFn: ({ signal }) =>
      coin || vip
        ? walletCall("/episodes/" + id + "/play", "POST")
        : request<{ url: string }>("/episodes/" + id + "/play", "POST", signal),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const episodes = series.data?.episodes ?? [],
    index = episodes.findIndex((e) => e._id === id);
  const go = (offset: number) => {
    if (index < 0) return;
    const e = episodes[index + offset];
    if (e)
      router.replace({ pathname: "/watch/[id]", params: { id: e._id, slug } });
  };
  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 1;
  });
  useEffect(() => {
    let active = true;
    if (token.data)
      void (async () => {
        setError("");
        await player.replaceAsync({ uri: token.data.url, contentType: "hls" });
        const saved = await SecureStore.getItemAsync("position." + id);
        if (active) {
          player.currentTime = Number(saved) || 0;
          if (AppState.currentState === "active") player.play();
        }
      })().catch(() => {
        if (active) setError("Unable to load this episode.");
      });
    return () => {
      active = false;
    };
  }, [token.dataUpdatedAt, player, id]);
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    position.current = currentTime;
  });
  useEventListener(player, "statusChange", ({ error }) => {
    if (error) setError("Playback interrupted. Retry to reconnect.");
  });
  useEventListener(player, "playToEnd", () => {
    position.current = 0;
    void SecureStore.getItemAsync("dv.auto").then((v) => {
      if (v !== "off" && AppState.currentState === "active") go(1);
    });
  });
  useEffect(() => {
    const save = () =>
      void SecureStore.setItemAsync(
        "position." + id,
        String(position.current),
      ).catch(() => {});
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") {
        player.pause();
        save();
      }
    });
    return () => {
      sub.remove();
      save();
    };
  }, [player, id]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "black" }}>
      <Button
        title="← Episodes"
        onPress={() => router.replace(("/title/" + slug) as never)}
      />
      <View
        style={{ flex: 1 }}
        onTouchStart={(e) => (touch.current = e.nativeEvent.pageY)}
        onTouchEnd={(e) => {
          const dy = e.nativeEvent.pageY - touch.current;
          if (Math.abs(dy) > 90) go(dy < 0 ? 1 : -1);
        }}
      >
        {error || series.isError || token.isError ? (
          <>
            <Text style={styles.body}>
              {error || series.error?.message || token.error?.message}
            </Text>
            {vip && (
              <Button
                title="View VIP options"
                onPress={() => router.replace("/(tabs)/profile")}
              />
            )}
            {coin && (
              <Button
                title={"Unlock for " + episodes[index]?.price + " coins"}
                onPress={() => {
                  setUnlockError("");
                  walletCall("/episodes/" + id + "/unlock", "POST")
                    .then(() => token.refetch())
                    .catch((e) => setUnlockError(e.message));
                }}
              />
            )}
            {unlockError && <Text style={styles.body}>{unlockError}</Text>}
            <Button
              title="Retry"
              onPress={() => {
                if (series.isError) void series.refetch();
                else void token.refetch();
              }}
            />
          </>
        ) : (
          <VideoView
            style={{ flex: 1 }}
            player={player}
            nativeControls
            contentFit="contain"
          />
        )}
      </View>
      <Text style={styles.body}>{episodes[index]?.title}</Text>
      {token.data && !error && <PlayerSettings player={player} />}
      <View style={styles.row}>
        {index > 0 && <Button title="Previous" onPress={() => go(-1)} />}{" "}
        {index >= 0 && index < episodes.length - 1 && (
          <Button title="Next" onPress={() => go(1)} />
        )}
      </View>
    </SafeAreaView>
  );
}
