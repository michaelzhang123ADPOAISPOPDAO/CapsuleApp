module.exports = {
  preset: 'jest-expo',
  transformIgnorePatterns: [
    'node_modules/(?!(?:expo|@expo|@react-native|react-native|react-clone-referenced-element|@react-navigation|react-native-vision-camera|react-native-reanimated|react-native-gesture-handler|react-native-vector-icons|@react-native-async-storage)/)'
  ],
};
