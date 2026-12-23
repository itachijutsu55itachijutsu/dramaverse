import { FlatList, Text, View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { styles, useList } from "../../src/common";
export default function List() {
  const { slugs, ready } = useList(),
    router = useRouter();
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>My List</Text>
      <FlatList
        data={slugs}
        keyExtractor={(s) => s}
        ListEmptyComponent={
          <Text style={styles.body}>
            {ready ? "Save a series from its detail page." : "Loading…"}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push(("/title/" + item) as never)}
          >
            <Text style={styles.button}>{item.replaceAll("-", " ")}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
