// Native modules that the DI container (#32) pulls in through @/store.
// Unit tests never use them: repositories and services are mocked per test.
jest.mock("expo-sqlite/localStorage/install", () => ({}));
jest.mock("@react-native-community/netinfo", () =>
  require("@react-native-community/netinfo/jest/netinfo-mock.js"),
);
