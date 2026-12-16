const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
config.watchFolders.push(
  path.resolve(__dirname, "../app/lib"),
  path.resolve(__dirname, "../public"),
);
// Shared assets live above the Expo project and still need its React Native registry.
config.resolver.nodeModulesPaths.push(path.join(__dirname, "node_modules"));
// Hooks shared with Next must use the native renderer's React instance.
config.resolver.resolveRequest = (context, name, platform) =>
  name === "react"
    ? { type: "sourceFile", filePath: require.resolve("react") }
    : context.resolveRequest(context, name, platform);
module.exports = config;
