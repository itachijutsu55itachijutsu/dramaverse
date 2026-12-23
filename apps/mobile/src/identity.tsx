import { useState, useEffect } from "react";
import { Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { useQueryClient } from "@tanstack/react-query";
import { Button, styles } from "./common";
import { Membership } from "./membership";
import { account } from "./guest";
export function Identity() {
  const client = useQueryClient(),
    [status, set] = useState<{ email: string | null; enabled: boolean }>(),
    [email, mail] = useState(""),
    [code, proof] = useState(""),
    [sent, step] = useState(false),
    [message, msg] = useState(""),
    [busy, lock] = useState(false);
  const origin = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");
  async function load() {
    const secret = await SecureStore.getItemAsync("dv.guest");
    const r = await fetch(origin + "/identity", {
      headers: secret ? { authorization: "Bearer " + secret } : {},
    });
    if (!r.ok) throw Error("Account service unavailable.");
    const data = await r.json();
    if (secret && !data.active) await SecureStore.deleteItemAsync("dv.guest");
    set(data);
  }
  useEffect(() => {
    load().catch((e) => msg(e.message));
  }, []);
  async function send(action: string, body: object) {
    if (busy) return;
    lock(true);
    msg("");
    try {
      const secret = await account(),
        r = await fetch(origin + "/identity/" + action, {
          method: "POST",
          headers: {
            authorization: "Bearer " + secret,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
      if (!r.ok)
        throw Error(
          r.status === 409
            ? "This guest wallet contains activity. Link it to a new email or use another device for the existing account."
            : r.status === 401
              ? "Invalid or expired code."
              : r.status === 429
                ? "Please wait before requesting another code."
                : "Account service unavailable.",
        );
      if (action === "request") {
        step(true);
        msg("Paste the code from your email within ten minutes.");
        return;
      }
      if (action === "verify")
        await SecureStore.setItemAsync("dv.guest", (await r.json()).secret);
      else await SecureStore.deleteItemAsync("dv.guest");
      step(false);
      proof("");
      await load();
      await client.invalidateQueries();
    } catch (e) {
      msg((e as Error).message);
    } finally {
      lock(false);
    }
  }
  if (!status?.enabled && !status?.email)
    return message ? <Text style={styles.body}>{message}</Text> : null;
  return (
    <View>
      <Text style={styles.title}>Your account</Text>
      {status.email ? (
        <>
          <Text style={styles.body}>{status.email}</Text>
          <Membership email={status.email} />
          <Button
            title="Sign out here"
            onPress={() => void send("logout", { all: false })}
          />
          <Button
            title="Sign out on all devices"
            onPress={() => void send("logout", { all: true })}
          />
        </>
      ) : (
        <>
          <Text style={styles.body}>
            Use your email to keep coins and unlocked episodes across devices.
          </Text>
          <TextInput
            key={sent ? "code" : "email"}
            style={styles.input}
            accessibilityLabel={sent ? "Email code" : "Email address"}
            placeholder={sent ? "Email code" : "Email address"}
            placeholderTextColor="#c5bac1"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType={sent ? "default" : "email-address"}
            value={sent ? code : email}
            onChangeText={sent ? proof : mail}
          />
          <Button
            title={sent ? "Verify code" : "Email me a sign-in code"}
            onPress={() =>
              void send(
                sent ? "verify" : "request",
                sent ? { code: code.trim() } : { email: email.trim() },
              )
            }
          />
          {sent && (
            <Button title="Request another code" onPress={() => step(false)} />
          )}
        </>
      )}
      <Text style={styles.body} accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  );
}
