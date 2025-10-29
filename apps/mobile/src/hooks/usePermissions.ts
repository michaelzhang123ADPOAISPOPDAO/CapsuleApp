import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { isNativeCameraAvailable } from '../config/nativeFeatures';
import { safeRequire } from '../utils/safeRequire';

type VisionCameraModule = typeof import('react-native-vision-camera');

type PermissionStatus = 'authorized' | 'denied' | 'granted' | 'not-determined' | 'limited';

const toGranted = (status: PermissionStatus): PermissionStatus => {
  if (status === 'authorized') {
    return 'granted';
  }
  return status;
};

let cachedVisionCamera: VisionCameraModule | null | undefined;

const getVisionCamera = (): VisionCameraModule | null => {
  if (cachedVisionCamera === undefined) {
    cachedVisionCamera = safeRequire<VisionCameraModule>('react-native-vision-camera');
  }
  return cachedVisionCamera ?? null;
};

const grantInMockMode = (
  setter: Dispatch<SetStateAction<PermissionStatus>>,
): PermissionStatus => {
  const status: PermissionStatus = 'granted';
  setter(status);
  return status;
};

export const usePermissions = () => {
  const [cameraPermission, setCameraPermission] = useState<PermissionStatus>('not-determined');
  const [microphonePermission, setMicrophonePermission] = useState<PermissionStatus>('not-determined');

  const checkCameraPermission = async () => {
    if (!isNativeCameraAvailable()) {
      return grantInMockMode(setCameraPermission);
    }

    try {
      const module = getVisionCamera();
      if (!module?.Camera) {
        return grantInMockMode(setCameraPermission);
      }
      const status = toGranted(await module.Camera.getCameraPermissionStatus());
      setCameraPermission(status);
      return status;
    } catch (error) {
      console.error('Failed to check camera permission:', error);
      return 'denied';
    }
  };

  const checkMicrophonePermission = async () => {
    if (!isNativeCameraAvailable()) {
      return grantInMockMode(setMicrophonePermission);
    }

    try {
      const module = getVisionCamera();
      if (!module?.Camera) {
        return grantInMockMode(setMicrophonePermission);
      }
      const status = toGranted(await module.Camera.getMicrophonePermissionStatus());
      setMicrophonePermission(status);
      return status;
    } catch (error) {
      console.error('Failed to check microphone permission:', error);
      return 'denied';
    }
  };

  const requestCameraPermission = async () => {
    if (!isNativeCameraAvailable()) {
      return grantInMockMode(setCameraPermission);
    }

    try {
      const module = getVisionCamera();
      if (!module?.Camera) {
        return grantInMockMode(setCameraPermission);
      }
      const status = toGranted(await module.Camera.requestCameraPermission());
      setCameraPermission(status);
      return status;
    } catch (error) {
      console.error('Failed to request camera permission:', error);
      return 'denied';
    }
  };

  const requestMicrophonePermission = async () => {
    if (!isNativeCameraAvailable()) {
      return grantInMockMode(setMicrophonePermission);
    }

    try {
      const module = getVisionCamera();
      if (!module?.Camera) {
        return grantInMockMode(setMicrophonePermission);
      }
      const status = toGranted(await module.Camera.requestMicrophonePermission());
      setMicrophonePermission(status);
      return status;
    } catch (error) {
      console.error('Failed to request microphone permission:', error);
      return 'denied';
    }
  };

  const requestAllPermissions = async () => {
    const [camera, microphone] = await Promise.all([
      requestCameraPermission(),
      requestMicrophonePermission(),
    ]);

    return {
      camera,
      microphone,
      allGranted: camera === 'granted' && microphone === 'granted',
    };
  };

  const checkAllPermissions = async () => {
    const [camera, microphone] = await Promise.all([
      checkCameraPermission(),
      checkMicrophonePermission(),
    ]);

    return {
      camera,
      microphone,
      allGranted: camera === 'granted' && microphone === 'granted',
    };
  };

  return {
    cameraPermission,
    microphonePermission,
    requestCameraPermission,
    requestMicrophonePermission,
    requestAllPermissions,
    checkAllPermissions,
    hasAllPermissions: cameraPermission === 'granted' && microphonePermission === 'granted',
  };
};
