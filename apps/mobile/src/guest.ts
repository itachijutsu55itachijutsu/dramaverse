import * as SecureStore from "expo-secure-store";
let creating: Promise<string> | undefined;
export async function account() {
  const cached = await SecureStore.getItemAsync("dv.guest");
  if (cached) return cached;
  if (!creating)
    creating = (async () => {
      const origin = process.env.EXPO_PUBLIC_API_URL;
      if (!origin) throw Error("API URL is missing");
      const r = await fetch(origin.replace(/\/$/, "") + "/guest", {
        method: "POST",
      });
      if (!r.ok) throw Error("Could not create guest wallet");
      const { secret } = await r.json();
      await SecureStore.setItemAsync("dv.guest", secret);
      return secret as string;
    })().finally(() => {
      creating = undefined;
    });
  return creating;
}
export async function walletCall(path: string, method = "GET") {
  const secret = await account();
  const r = await fetch(
    process.env.EXPO_PUBLIC_API_URL!.replace(/\/$/, "") + path,
    { method, headers: { authorization: "Bearer " + secret } },
  );
  if (!r.ok)
    throw Error(
      r.status === 402
        ? "Your balance is too low for this episode."
        : r.status === 403
          ? "Unavailable under the current viewing rights."
          : "Request failed (" + r.status + ").",
    );
  return r.status === 204 ? null : r.json();
}
