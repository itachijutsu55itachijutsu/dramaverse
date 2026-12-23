import { useRef, useState } from "react";
import { View, Text, Platform, Linking } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Purchases, { type PurchasesPackage } from "react-native-purchases";
import { Button, styles } from "./common";
import { walletCall } from "./guest";
const apiKey =
  Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_RC_IOS_KEY
    : process.env.EXPO_PUBLIC_RC_ANDROID_KEY;
const offering = process.env.EXPO_PUBLIC_RC_VIP_OFFERING;
const terms = process.env.EXPO_PUBLIC_TERMS_URL,
  privacy = process.env.EXPO_PUBLIC_PRIVACY_URL;
const periods: Record<string, string> = {
  WEEKLY: "week",
  MONTHLY: "month",
  ANNUAL: "year",
};
async function identify(id: string) {
  if (!apiKey) throw Error("Store is unavailable.");
  if (!(await Purchases.isConfigured()))
    Purchases.configure({ apiKey, appUserID: id });
  else if ((await Purchases.getAppUserID()) !== id) await Purchases.logIn(id);
}
export function Membership({ email }: { email: string }) {
  const pending = useRef(false);
  const client = useQueryClient(),
    [busy, setBusy] = useState(false),
    [notice, msg] = useState("");
  const available = !!(
    apiKey &&
    offering &&
    terms?.startsWith("https://") &&
    privacy?.startsWith("https://")
  );
  const status = useQuery({
    queryKey: ["membership", email],
    enabled: available,
    queryFn: () => walletCall("/membership"),
    retry: false,
  });
  const customer = status.data?.customer as string | undefined;
  const products = useQuery({
    queryKey: ["offers", customer],
    enabled: !!customer,
    queryFn: async () => {
      await identify(customer!);
      const list = await Purchases.getOfferings();
      return (list.all[offering!]?.availablePackages ?? []).filter(
        (p) => periods[p.packageType],
      );
    },
    retry: false,
  });
  async function transact(pack?: PurchasesPackage) {
    if (!customer || pending.current) return;
    pending.current = true;
    setBusy(true);
    msg("");
    try {
      const current = await walletCall("/membership");
      if (current.customer !== customer)
        throw Error("Account changed. Open Profile again.");
      await identify(customer);
      if (pack) await Purchases.purchasePackage(pack);
      else await Purchases.restorePurchases();
      const verified = await status.refetch();
      if (verified.isError)
        throw Error("Store action finished. Retry membership verification.");
      msg(
        verified.data?.until
          ? "VIP access verified."
          : "No active VIP entitlement found yet. Refresh to check again.",
      );
      await client.invalidateQueries({ queryKey: ["play"] });
    } catch (e) {
      msg(
        (e as { userCancelled?: boolean }).userCancelled
          ? "Purchase canceled."
          : (e as Error).message,
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (!available || status.data?.enabled === false) return null;
  return (
    <View>
      <Text style={styles.title}>VIP membership</Text>
      <Text style={styles.body}>
        {status.data?.until
          ? "VIP access through " +
            new Date(status.data.until).toLocaleDateString()
          : "Watch episodes marked VIP while your subscription is active."}
      </Text>
      {!status.data?.until &&
        products.data?.map((pack) => (
          <Button
            key={pack.identifier}
            title={pack.product.priceString + " / " + periods[pack.packageType]}
            onPress={() => void transact(pack)}
          />
        ))}
      {customer && (
        <>
          <Text style={styles.body}>
            Plans renew automatically at the displayed interval until canceled.
            Manage renewal in your store subscriptions.
          </Text>
          <Button title="Restore purchases" onPress={() => void transact()} />
          <Button
            title="Manage subscriptions"
            onPress={() =>
              void Linking.openURL(
                Platform.OS === "ios"
                  ? "https://apps.apple.com/account/subscriptions"
                  : "https://play.google.com/store/account/subscriptions",
              )
            }
          />
          <Button
            title="Terms of use"
            onPress={() => void Linking.openURL(terms!)}
          />
          <Button
            title="Privacy policy"
            onPress={() => void Linking.openURL(privacy!)}
          />
        </>
      )}
      {products.isSuccess && !products.data?.length && !status.data?.until && (
        <Text style={styles.body}>No plans available in this storefront.</Text>
      )}
      {status.data?.history?.length > 0 && (
        <>
          <Text style={styles.label}>Membership history</Text>
          {status.data.history.map(
            (event: {
              _id: string;
              kind: string;
              receivedAt: string;
              product?: string;
            }) => (
              <Text key={event._id} style={styles.body}>
                {event.kind.replaceAll("_", " ").toLowerCase()} ·{" "}
                {new Date(event.receivedAt).toLocaleDateString()}{" "}
                {event.product}
              </Text>
            ),
          )}
        </>
      )}
      <Button
        title="Refresh membership"
        onPress={() => {
          void status.refetch();
          if (customer) void products.refetch();
        }}
      />
      <Text style={styles.body} accessibilityLiveRegion="polite">
        {busy
          ? "Waiting for the store…"
          : notice || status.error?.message || products.error?.message}
      </Text>
    </View>
  );
}
