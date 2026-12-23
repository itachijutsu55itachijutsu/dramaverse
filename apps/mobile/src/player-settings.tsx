import { useState } from "react";
import { Modal, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { VideoPlayer } from "expo-video";
import { Button, styles } from "./common";
export function PlayerSettings({ player }: { player: VideoPlayer }) {
  const [open, setOpen] = useState(false);
  const choose = (apply: () => void) => {
    apply();
    setOpen(false);
  };
  return (
    <>
      <Button title="Playback settings" onPress={() => setOpen(true)} />
      <Modal
        visible={open}
        animationType="none"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={styles.screen}>
          <ScrollView>
            <Button title="Close settings" onPress={() => setOpen(false)} />
            <Text style={styles.title}>Playback speed</Text>
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <Button
                key={rate}
                title={
                  rate +
                  "×" +
                  (player.playbackRate === rate ? " · selected" : "")
                }
                onPress={() =>
                  choose(() => {
                    player.playbackRate = rate;
                  })
                }
              />
            ))}
            {player.availableAudioTracks.length > 1 && (
              <>
                <Text style={styles.title}>Audio</Text>
                {player.availableAudioTracks.map((track, i) => (
                  <Button
                    key={i}
                    title={track.label || track.language}
                    onPress={() =>
                      choose(() => {
                        player.audioTrack = track;
                      })
                    }
                  />
                ))}
              </>
            )}
            {player.availableSubtitleTracks.length > 0 && (
              <>
                <Text style={styles.title}>Subtitles</Text>
                <Button
                  title="Off"
                  onPress={() =>
                    choose(() => {
                      player.subtitleTrack = null;
                    })
                  }
                />
                {player.availableSubtitleTracks.map((track, i) => (
                  <Button
                    key={i}
                    title={track.label || track.language}
                    onPress={() =>
                      choose(() => {
                        player.subtitleTrack = track;
                      })
                    }
                  />
                ))}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
