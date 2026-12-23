const brand = require("../../packages/config/brand.json");
module.exports = {
  name: brand.name,
  slug: brand.slug,
  scheme: brand.scheme,
  version: "0.1.0",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  ios: { bundleIdentifier: brand.iosBundleId, supportsTablet: true },
  android: { package: brand.androidPackage },
  plugins: [
    "expo-router",
    "expo-video",
    "expo-secure-store",
    "expo-dev-client",
  ],
};
