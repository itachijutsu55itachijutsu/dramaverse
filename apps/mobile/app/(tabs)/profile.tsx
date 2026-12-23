import { Rewards } from "../../src/rewards";
import { Identity } from "../../src/identity";
import { ScrollView, View, Text, Switch } from "react-native";
import { useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";
import { styles } from "../../src/common";
export default function Profile() {
  const [auto, set] = useState(true);
  useEffect(() => {
    SecureStore.getItemAsync("dv.auto").then((v) => set(v !== "off"));
  }, []);
  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Profile</Text>
      <Text style={styles.body}>Playback preferences on this device</Text>
      <View style={styles.row}>
        <Text style={styles.label}>Play next episode automatically</Text>
        <Switch
          accessibilityLabel="Play next episode automatically"
          value={auto}
          onValueChange={(v) => {
            set(v);
            void SecureStore.setItemAsync("dv.auto", v ? "on" : "off");
          }}
        />
      </View>
      <Identity />
      <Rewards />
    </ScrollView>
  );
}
