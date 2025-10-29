import { useState, useRef, useCallback, useEffect } from 'react';
import { MAX_RECORDING_DURATION } from '../constants';
import {
  isNativeAudioAvailable,
  isNativeCameraAvailable,
} from '../config/nativeFeatures';
import { safeRequire } from '../utils/safeRequire';

const audioOptions = {
  sampleRate: 16000,
  channels: 1,
  bitsPerSample: 16,
  audioSource: 6,
  wavFile: 'temp_audio.wav',
};

type VisionCameraModule = typeof import('react-native-vision-camera');
type CameraRef = import('react-native-vision-camera').Camera | null;

type AudioRecordModule = {
  init: (options: typeof audioOptions) => void;
  start: () => void;
  stop: () => Promise<string>;
};

type StopRecordingResult = {
  path: string;
  duration: number;
};

const mockRecordingPath = (mediaType: 'video' | 'audio') =>
  `mock://${mediaType}/${Date.now()}`;

let cachedVisionCamera: VisionCameraModule | null | undefined;
let cachedAudioRecord: AudioRecordModule | null | undefined;
let audioInitialized = false;

const getVisionCameraModule = (): VisionCameraModule | null => {
  if (cachedVisionCamera === undefined) {
    cachedVisionCamera = safeRequire<VisionCameraModule>('react-native-vision-camera');
  }
  return cachedVisionCamera ?? null;
};

const getAudioRecordModule = (): AudioRecordModule | null => {
  if (cachedAudioRecord === undefined) {
    const resolved = safeRequire<AudioRecordModule | { default: AudioRecordModule }>(
      'react-native-audio-record',
    );
    if (resolved) {
      cachedAudioRecord = 'default' in resolved ? resolved.default : resolved;
    } else {
      cachedAudioRecord = null;
    }
  }

  if (!cachedAudioRecord) {
    return null;
  }

  if (!audioInitialized) {
    try {
      cachedAudioRecord.init(audioOptions);
      audioInitialized = true;
    } catch (error) {
      console.warn('[useRecording] Failed to initialise audio recorder', error);
    }
  }

  return cachedAudioRecord;
};

export const useRecording = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const recordingPath = useRef<string | null>(null);
  const cameraRef = useRef<CameraRef>(null);
  const isVideoRef = useRef<boolean>(true);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    intervalRef.current = setInterval(() => {
      setDuration((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORDING_DURATION) {
          stopRecording();
        }
        return next;
      });
    }, 1000);
  };

  const startRecording = useCallback(
    async (camera: CameraRef, isVideo: boolean): Promise<string> => {
      isVideoRef.current = isVideo;

      if (!isVideo && !isNativeAudioAvailable()) {
        const path = mockRecordingPath('audio');
        recordingPath.current = path;
        setIsRecording(true);
        setDuration(0);
        startTimer();
        return path;
      }

      if (isVideo && !isNativeCameraAvailable()) {
        const path = mockRecordingPath('video');
        recordingPath.current = path;
        setIsRecording(true);
        setDuration(0);
        startTimer();
        return path;
      }

      try {
        const fileName = `temp_${Date.now()}.${isVideo ? 'mp4' : 'm4a'}`;
        recordingPath.current = fileName;
        cameraRef.current = camera;

        if (isVideo) {
          const module = getVisionCameraModule();
          if (!module?.Camera || !camera) {
            const path = mockRecordingPath('video');
            recordingPath.current = path;
            setIsRecording(true);
            setDuration(0);
            startTimer();
            return path;
          }

          await camera.startRecording({
            onRecordingFinished: (video) => {
              recordingPath.current = video.path;
            },
            onRecordingError: (error) => {
              console.error('[useRecording] Video recording error', error);
            },
          });
        } else {
          const audioRecord = getAudioRecordModule();
          if (!audioRecord) {
            const path = mockRecordingPath('audio');
            recordingPath.current = path;
            setIsRecording(true);
            setDuration(0);
            startTimer();
            return path;
          }
          audioRecord.start();
        }

        setIsRecording(true);
        setDuration(0);
        startTimer();
        return recordingPath.current ?? fileName;
      } catch (error) {
        console.error('[useRecording] Failed to start recording', error);
        throw error;
      }
    },
    [],
  );

  const stopRecording = useCallback(async (): Promise<StopRecordingResult | null> => {
    try {
      stopTimer();

      const finalIsVideo = isVideoRef.current;
      let finalPath = recordingPath.current;

      if (!isRecording) {
        return finalPath
          ? {
              path: finalPath,
              duration,
            }
          : null;
      }

      if (finalIsVideo && isNativeCameraAvailable()) {
        const module = getVisionCameraModule();
        if (module?.Camera && cameraRef.current) {
          try {
            await cameraRef.current.stopRecording();
          } catch (error) {
            console.warn('[useRecording] Failed to stop video recording cleanly', error);
          }
        }
      } else if (!finalIsVideo && isNativeAudioAvailable()) {
        const audioRecord = getAudioRecordModule();
        if (audioRecord) {
          try {
            finalPath = await audioRecord.stop();
          } catch (error) {
            console.warn('[useRecording] Failed to stop audio recording cleanly', error);
          }
        }
      }

      setIsRecording(false);

      finalPath = finalPath ?? mockRecordingPath(finalIsVideo ? 'video' : 'audio');

      return {
        path: finalPath,
        duration,
      };
    } catch (error) {
      console.error('[useRecording] Failed to stop recording', error);
      setIsRecording(false);
      return null;
    }
  }, [duration, isRecording]);

  const pauseRecording = useCallback(async () => {
    stopTimer();
    if (!isNativeAudioAvailable()) {
      return;
    }
    // Not supported by the underlying implementation.
  }, []);

  const resumeRecording = useCallback(async () => {
    if (!isNativeAudioAvailable()) {
      return;
    }
    // Not supported by the underlying implementation.
  }, []);

  return {
    isRecording,
    duration,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
  };
};
