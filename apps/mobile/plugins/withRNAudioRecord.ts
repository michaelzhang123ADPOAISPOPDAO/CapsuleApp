import {
  AndroidConfig,
  ConfigPlugin,
  withAndroidManifest,
  withInfoPlist,
} from '@expo/config-plugins';

const MICROPHONE_USAGE_DESCRIPTION =
  'Capsule records audio so you can capture the sound that goes with your moments.';

const ANDROID_PERMISSIONS: string[] = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

const withRNAudioRecord: ConfigPlugin = (config) => {
  config = withInfoPlist(config, (configWithInfoPlist) => {
    const infoPlist = configWithInfoPlist.modResults;
    if (!infoPlist.NSMicrophoneUsageDescription) {
      infoPlist.NSMicrophoneUsageDescription = MICROPHONE_USAGE_DESCRIPTION;
    }
    return configWithInfoPlist;
  });

  config = withAndroidManifest(config, (configWithAndroidManifest) => {
    const androidManifest = configWithAndroidManifest.modResults;
    AndroidConfig.Permissions.addPermissions(androidManifest, ANDROID_PERMISSIONS);
    return configWithAndroidManifest;
  });

  return config;
};

export default withRNAudioRecord;
