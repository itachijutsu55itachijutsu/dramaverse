import { View, Text } from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button, styles } from "./common";
import { walletCall } from "./guest";
type Entry = {
  _id: string;
  reason: string;
  earned: number;
  promotional: number;
  purchased: number;
};
export function Rewards() {
  const q = useQuery({
    queryKey: ["wallet"],
    queryFn: () => walletCall("/wallet"),
  });
  const check = useMutation({
    mutationFn: () => walletCall("/wallet/check-in", "POST"),
    onSuccess: () => q.refetch(),
  });
  if (!q.data)
    return (
      <View>
        <Text style={styles.body}>{q.error?.message ?? "Loading wallet…"}</Text>
        {q.isError && (
          <Button title="Retry wallet" onPress={() => void q.refetch()} />
        )}
      </View>
    );
  return (
    <View>
      <Text style={styles.title}>Wallet</Text>
      <Text style={styles.body}>
        Earned {q.data.earned} · Promotional {q.data.promotional} · Purchased{" "}
        {q.data.purchased}
      </Text>
      {q.data.daily > 0 &&
        (q.data.claimed ? (
          <Text style={styles.body}>Checked in today (UTC)</Text>
        ) : (
          <Button
            title={"Daily check-in · " + q.data.daily + " coins"}
            onPress={() => {
              if (!check.isPending) check.mutate();
            }}
          />
        ))}
      {check.error && <Text style={styles.body}>{check.error.message}</Text>}
      {q.data.history.map((e: Entry) => (
        <Text key={e._id} style={styles.body}>
          {e.reason === "daily" ? "Daily check-in" : "Episode unlock"}　
          {e.earned + e.purchased + e.promotional} coins
        </Text>
      ))}
    </View>
  );
}
