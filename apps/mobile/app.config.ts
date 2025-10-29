import { ConfigContext, ExpoConfig } from '@expo/config';

const ANDROID_PACKAGE = process.env.EXPO_ANDROID_PACKAGE ?? 'com.capsuleapp.devclient';
const IOS_BUNDLE_IDENTIFIER = process.env.EXPO_IOS_BUNDLE_IDENTIFIER ?? 'com.capsuleapp.devclient';
const APP_VERSION = process.env.APP_VERSION ?? '0.1.0';
const BUILD_NUMBER = process.env.BUILD_NUMBER ?? '1';

const resolveMockModeDefault = () => {
  const raw = process.env.EXPO_GO_MOCK_MODE;
  if (!raw || raw.length === 0) {
    return 'auto';
  }

  if (raw === '0' || raw.toLowerCase() === 'false') {
    return 'off';
  }

  return 'on';
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const mockModeDefault = resolveMockModeDefault();

  return {
    name: config.name ?? 'Capsule',
    slug: config.slug ?? 'capsule-app',
    version: APP_VERSION,
    owner: config.owner,
    orientation: 'portrait',
    scheme: 'capsule',
    userInterfaceStyle: 'automatic',
    splash: {
      image: undefined,
      resizeMode: 'contain',
      backgroundColor: '#000000',
    },
    updates: {
      fallbackToCacheTimeout: 0,
    },
    runtimeVersion: {
      policy: 'nativeVersion',
    },
    ios: {
      bundleIdentifier: IOS_BUNDLE_IDENTIFIER,
      buildNumber: BUILD_NUMBER,
      supportsTablet: false,
      infoPlist: {
        NSCameraUsageDescription: 'Capsule needs access to your camera so you can record video capsules.',
        NSMicrophoneUsageDescription: 'Capsule needs access to your microphone so you can record audio capsules.',
        NSPhotoLibraryAddUsageDescription: 'Capsule saves recorded capsules to your private library.',
      },
    },
    android: {
      package: ANDROID_PACKAGE,
      versionCode: Number(BUILD_NUMBER),
      adaptiveIcon: {
        foregroundImage: undefined,
        backgroundColor: '#000000',
      },
      permissions: [
        'android.permission.CAMERA',
        'android.permission.RECORD_AUDIO',
        'android.permission.MODIFY_AUDIO_SETTINGS',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.POST_NOTIFICATIONS',
      ],
    },
    plugins: [
      [
        'react-native-vision-camera',
        {
          cameraPermissionText:
            'Capsule needs access to your camera so you can record video capsules.',
          microphonePermissionText:
            'Capsule needs access to your microphone so you can record audio capsules.',
        },
      ],
      './plugins/withRNAudioRecord',
      'expo-dev-client',
    ],
    extra: {
      appVersion: APP_VERSION,
      iosBundleIdentifier: IOS_BUNDLE_IDENTIFIER,
      androidPackage: ANDROID_PACKAGE,
      expoGoMockModeDefault: mockModeDefault,
    },
    experiments: {
      typedRoutes: false,
    },
  };
};
