import { useEffect, useState } from 'react';
import Constants from 'expo-constants';

type MockModeDefault = 'auto' | 'on' | 'off';

type Listener = (value: boolean) => void;

const listeners = new Set<Listener>();

const parseMockModeDefault = (value: unknown): MockModeDefault => {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'on' || normalized === 'true' || normalized === '1') {
      return 'on';
    }
    if (normalized === 'off' || normalized === 'false' || normalized === '0') {
      return 'off';
    }
  }

  if (typeof value === 'boolean') {
    return value ? 'on' : 'off';
  }

  return 'auto';
};

const appOwnership = Constants?.appOwnership ?? 'standalone';

const rawMockModeDefault =
  (Constants?.expoConfig?.extra as Record<string, unknown> | undefined)?.expoGoMockModeDefault ??
  (Constants?.manifest?.extra as Record<string, unknown> | undefined)?.expoGoMockModeDefault ??
  'auto';

const mockModeDefault = parseMockModeDefault(rawMockModeDefault);

const computeInitialMockMode = (): boolean => {
  switch (mockModeDefault) {
    case 'on':
      return true;
    case 'off':
      return false;
    default:
      return appOwnership === 'expo';
  }
};

let mockModeEnabled = computeInitialMockMode();

const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener(mockModeEnabled);
    } catch (error) {
      console.error('[nativeFeatures] Failed to notify listener', error);
    }
  });
};

export const isRunningInExpoGo = appOwnership === 'expo';

export const isExpoGoMockModeEnabled = (): boolean => mockModeEnabled;

export const setExpoGoMockModeEnabled = (value: boolean) => {
  if (mockModeEnabled === value) {
    return;
  }
  mockModeEnabled = value;
  notifyListeners();
};

export const useExpoGoMockMode = (): boolean => {
  const [value, setValue] = useState(mockModeEnabled);

  useEffect(() => {
    listeners.add(setValue);
    return () => {
      listeners.delete(setValue);
    };
  }, []);

  return value;
};

export const isNativeCameraAvailable = () => !isExpoGoMockModeEnabled();
export const isNativeAudioAvailable = () => !isExpoGoMockModeEnabled();
export const isNativeFilesystemAvailable = () => !isExpoGoMockModeEnabled();
export const areNativeNotificationsAvailable = () => !isExpoGoMockModeEnabled();
