import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  StatusBar,
  Animated,
} from 'react-native';
import type { CameraDevice } from 'react-native-vision-camera';
import { useRecording } from '../hooks/useRecording';
import Icon from '../components/Icon';
import { COLORS, MAX_RECORDING_DURATION } from '../constants';
import HapticFeedback from 'react-native-haptic-feedback';
import { useExpoGoMockMode } from '../config/nativeFeatures';
import { safeRequire } from '../utils/safeRequire';

import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '../types/navigation';

type RecordingScreenProps = StackScreenProps<RootStackParamList, 'Recording'>;

type VisionCameraModule = typeof import('react-native-vision-camera');
type CameraInstance = import('react-native-vision-camera').Camera | null;

type CameraLoadState = 'idle' | 'loading' | 'error' | 'ready';

let cachedVisionCameraModule: VisionCameraModule | null | undefined;

const getVisionCameraModule = (): VisionCameraModule | null => {
  if (cachedVisionCameraModule === undefined) {
    cachedVisionCameraModule = safeRequire<VisionCameraModule>('react-native-vision-camera');
  }
  return cachedVisionCameraModule ?? null;
};

const fetchAvailableCameraDevices = async (): Promise<CameraDevice[]> => {
  const module = getVisionCameraModule();
  if (!module?.Camera) {
    return [];
  }

  try {
    return await module.Camera.getAvailableCameraDevices();
  } catch (error) {
    console.error('[RecordingScreen] Failed to fetch camera devices', error);
    return [];
  }
};

const RecordingScreen: React.FC<RecordingScreenProps> = ({ route, navigation }) => {
  const { type } = route.params;
  const isMockMode = useExpoGoMockMode();
  const [isVideo, setIsVideo] = useState(true);
  const [cameraPosition, setCameraPosition] = useState<'front' | 'back'>('front');
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [cameraLoadState, setCameraLoadState] = useState<CameraLoadState>('idle');
  const camera = useRef<CameraInstance>(null);

  const cameraModule = useMemo(() => (isMockMode ? null : getVisionCameraModule()), [isMockMode]);

  useEffect(() => {
    let isMounted = true;

    if (isMockMode) {
      setCameraDevices([]);
      setCameraLoadState('ready');
      return;
    }

    setCameraLoadState('loading');
    fetchAvailableCameraDevices()
      .then((devicesList) => {
        if (!isMounted) {
          return;
        }
        setCameraDevices(devicesList);
        setCameraLoadState(devicesList.length > 0 ? 'ready' : 'error');
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }
        setCameraDevices([]);
        setCameraLoadState('error');
      });

    return () => {
      isMounted = false;
    };
  }, [isMockMode]);

  useEffect(() => {
    if (cameraDevices.length === 0) {
      return;
    }
    const match = cameraDevices.find((d) => d.position === cameraPosition);
    if (!match) {
      setCameraPosition((cameraDevices[0].position as 'front' | 'back') ?? 'front');
    }
  }, [cameraDevices, cameraPosition]);

  const activeCameraDevice = useMemo(() => {
    if (cameraDevices.length === 0) {
      return null;
    }
    const match = cameraDevices.find((d) => d.position === cameraPosition);
    return match ?? cameraDevices[0];
  }, [cameraDevices, cameraPosition]);

  const CameraComponent = cameraModule?.Camera ?? null;

  const {
    isRecording,
    duration,
    startRecording,
    stopRecording,
  } = useRecording();

  const recordButtonScale = useRef(new Animated.Value(1)).current;
  const audioVisualizerScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (duration >= MAX_RECORDING_DURATION) {
      handleStopRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration]);

  useEffect(() => {
    if (isRecording && !isVideo) {
      // Animate audio visualizer
      Animated.loop(
        Animated.sequence([
          Animated.timing(audioVisualizerScale, {
            toValue: 1.2,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(audioVisualizerScale, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      audioVisualizerScale.setValue(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, isVideo]);

  const handleStartRecording = async () => {
    try {
      HapticFeedback.trigger('impactMedium');
      const path = await startRecording(camera.current, isVideo);
      console.log('Recording started at:', path);
    } catch (error) {
      Alert.alert('Recording Error', 'Failed to start recording. Please try again.');
      console.error('Recording error:', error);
    }
  };

  const handleStopRecording = async () => {
    try {
      HapticFeedback.trigger('impactMedium');
      const result = await stopRecording();
      if (result && result.path) {
        navigation.navigate('Review', { 
          ...result, 
          type,
          mediaType: isVideo ? 'video' : 'audio' 
        });
      } else {
        Alert.alert('Error', 'Failed to save recording. Please try again.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to stop recording. Please try again.');
      console.error('Stop recording error:', error);
    }
  };

  const toggleCamera = () => {
    if (isRecording) return;
    if (cameraDevices.length < 2) return;
    HapticFeedback.trigger('impactLight');
    setCameraPosition((position) => (position === 'front' ? 'back' : 'front'));
  };

  const toggleMediaType = () => {
    if (isRecording) return;
    HapticFeedback.trigger('impactLight');
    setIsVideo(!isVideo);
  };

  const handleRecordButtonPressIn = () => {
    Animated.timing(recordButtonScale, {
      toValue: 0.97,
      duration: 100,
      useNativeDriver: true,
    }).start();
  };

  const handleRecordButtonPressOut = () => {
    Animated.timing(recordButtonScale, {
      toValue: 1,
      duration: 100,
      useNativeDriver: true,
    }).start();
  };

  const handleClose = () => {
    if (isRecording) {
      Alert.alert(
        'Stop Recording?',
        'Are you sure you want to stop and discard this recording?',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Discard', 
            style: 'destructive',
            onPress: async () => {
              await stopRecording();
              navigation.goBack();
            }
          },
        ]
      );
    } else {
      navigation.goBack();
    }
  };

  const getTypeInfo = () => {
    switch (type) {
      case 'daily':
        return { icon: 'daily', title: 'Daily Capsule' };
      case 'future':
        return { icon: 'future', title: 'Future Capsule' };
      case 'lift':
        return { icon: 'lift', title: 'Lift Capsule' };
    }
  };

  // Format time without leading zeros for warmth
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const typeInfo = getTypeInfo();

  const shouldShowCameraPreview =
    isVideo && !!CameraComponent && !!activeCameraDevice && !isMockMode;

  const cameraStatusMessage = (() => {
    if (isMockMode) {
      return 'Camera preview disabled in Expo Go mock mode. Build the Expo Dev Client to record video capsules.';
    }
    if (cameraLoadState === 'loading') {
      return 'Preparing camera...';
    }
    if (cameraLoadState === 'error') {
      return 'Unable to access the camera on this device.';
    }
    return 'Camera not available.';
  })();

  const canFlipCamera = isVideo && cameraDevices.length > 1 && !!CameraComponent && !isMockMode;
  const audioTitle = isMockMode ? 'Audio Mock Recording' : 'Audio Recording';

  useEffect(() => {
    if (!shouldShowCameraPreview) {
      camera.current = null;
    }
  }, [shouldShowCameraPreview]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="black" />
      
      {/* Camera or Audio Visualization */}
      {isVideo ? (
        shouldShowCameraPreview && CameraComponent && activeCameraDevice ? (
          <CameraComponent
            ref={(instance) => {
              camera.current = instance;
            }}
            style={StyleSheet.absoluteFill}
            device={activeCameraDevice}
            isActive
            video
            audio
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.previewFallback]}>
            <Icon name="video" size={64} color={COLORS.surface} />
            <Text style={styles.previewFallbackTitle}>Video preview unavailable</Text>
            <Text style={styles.previewFallbackSubtitle}>{cameraStatusMessage}</Text>
          </View>
        )
      ) : (
        <View style={styles.audioContainer}>
          <Animated.View
            style={[
              styles.audioVisualizer,
              { transform: [{ scale: audioVisualizerScale }] },
            ]}
          >
            <Icon name="audio" size={60} color={COLORS.surface} />
            <Text style={styles.audioText}>{audioTitle}</Text>
            <Text style={styles.audioHint}>
              {isMockMode
                ? 'Tap record to generate a placeholder clip while running in Expo Go.'
                : 'Tap record to capture your voice.'}
            </Text>
            {isRecording && (
              <View style={styles.audioDots}>
                <View style={[styles.dot, styles.dot1]} />
                <View style={[styles.dot, styles.dot2]} />
                <View style={[styles.dot, styles.dot3]} />
              </View>
            )}
          </Animated.View>
        </View>
      )}

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
          <Icon name="close" size={28} color="white" />
        </TouchableOpacity>
        
        <View style={styles.typeIndicator}>
          <Icon name={typeInfo.icon} size={20} color="white" />
          <Text style={styles.typeTitle}>{typeInfo.title}</Text>
        </View>
        
        <View style={styles.placeholder} />
      </View>

      {/* Timer */}
      <View style={styles.timerContainer}>
        <View style={styles.timerBubble}>
          <Text style={styles.timerText}>
            {formatTime(duration)} / 10:00
          </Text>
        </View>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        <TouchableOpacity 
          onPress={toggleMediaType}
          style={[styles.controlButton, isRecording && styles.controlButtonDisabled]}
          disabled={isRecording}
        >
          <Icon 
            name={isVideo ? 'video' : 'audio'} 
            size={24} 
            color={isRecording ? 'rgba(255,255,255,0.4)' : '#FFFFFF'} 
          />
        </TouchableOpacity>

        <Animated.View style={{ transform: [{ scale: recordButtonScale }] }}>
          <TouchableOpacity
            onPress={isRecording ? handleStopRecording : handleStartRecording}
            onPressIn={handleRecordButtonPressIn}
            onPressOut={handleRecordButtonPressOut}
            style={[styles.recordButton, isRecording && styles.recordButtonActive]}
            activeOpacity={0.8}
          >
            <View style={isRecording ? styles.stopIcon : styles.recordIcon} />
          </TouchableOpacity>
        </Animated.View>

        {isVideo ? (
          <TouchableOpacity
            onPress={toggleCamera}
            style={[
              styles.controlButton,
              (isRecording || !canFlipCamera) && styles.controlButtonDisabled,
            ]}
            disabled={isRecording || !canFlipCamera}
          >
            <Icon
              name="flip"
              size={24}
              color={isRecording || !canFlipCamera ? 'rgba(255,255,255,0.4)' : '#FFFFFF'}
            />
          </TouchableOpacity>
        ) : (
          <View style={styles.controlButton} />
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  previewFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    paddingHorizontal: 32,
  },
  previewFallbackTitle: {
    color: COLORS.surface,
    fontSize: 20,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  previewFallbackSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 20,
  },
  audioContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    paddingHorizontal: 24,
  },
  audioVisualizer: {
    alignItems: 'center',
  },
  audioText: {
    color: COLORS.surface,
    fontSize: 18,
    marginTop: 16,
    fontWeight: '500',
  },
  audioHint: {
    color: COLORS.textSecondary,
    fontSize: 14,
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 20,
  },
  audioDots: {
    flexDirection: 'row',
    marginTop: 20,
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.surface,
  },
  dot1: {
    opacity: 0.4,
  },
  dot2: {
    opacity: 0.7,
  },
  dot3: {
    opacity: 1,
  },
  topBar: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 10,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
  },
  typeTitle: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  placeholder: {
    width: 44,
  },
  timerContainer: {
    position: 'absolute',
    top: 120,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  timerBubble: {
    backgroundColor: COLORS.overlay,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  timerText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: 'SpaceMono-Regular',
    fontWeight: '500',
  },
  controls: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 50,
  },
  controlButton: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 25,
  },
  controlButtonDisabled: {
    backgroundColor: 'rgba(102, 102, 102, 0.2)',
  },
  recordButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'white',
  },
  recordButtonActive: {
    backgroundColor: '#FF3B3B',
  },
  recordIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'white',
  },
  stopIcon: {
    width: 30,
    height: 30,
    backgroundColor: 'white',
    borderRadius: 4,
  },
});

export default RecordingScreen;