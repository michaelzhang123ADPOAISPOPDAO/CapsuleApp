import AsyncStorage from '@react-native-async-storage/async-storage';
import uuid from 'react-native-uuid';
import { Capsule, CapsuleType } from '../types';
import { STORAGE_KEYS, MEDIA_FORMATS } from '../constants';
import {
  isNativeFilesystemAvailable,
  isExpoGoMockModeEnabled,
} from '../config/nativeFeatures';
import { safeRequire } from '../utils/safeRequire';

type RNFSType = typeof import('react-native-fs');

type CapsuleMetadata = {
  type: CapsuleType;
  title?: string;
  duration: number;
  mediaType: 'video' | 'audio';
  unlockDate?: number;
  emotion?: string;
};

let cachedRNFS: RNFSType | null | undefined;

const getRNFS = (): RNFSType | null => {
  if (!isNativeFilesystemAvailable()) {
    return null;
  }

  if (cachedRNFS === undefined) {
    cachedRNFS = safeRequire<RNFSType>('react-native-fs');
  }

  return cachedRNFS ?? null;
};

const getMediaDirectory = (rnfs: RNFSType) => `${rnfs.DocumentDirectoryPath}/capsules`;

const ensureMediaDirectory = async (rnfs: RNFSType) => {
  const directory = getMediaDirectory(rnfs);
  const exists = await rnfs.exists(directory);
  if (!exists) {
    await rnfs.mkdir(directory);
  }
  return directory;
};

const createMockPath = (mediaType: 'video' | 'audio', capsuleId: string) =>
  `mock://${mediaType}/${capsuleId}`;

const isMockPath = (path: string) => path.startsWith('mock://');

class StorageService {
  static async initializeStorage(): Promise<void> {
    const rnfs = getRNFS();
    if (!rnfs) {
      return;
    }

    try {
      await ensureMediaDirectory(rnfs);
    } catch (error) {
      console.error('Failed to initialize storage:', error);
      throw error;
    }
  }

  static async saveCapsule(tempPath: string, metadata: CapsuleMetadata): Promise<Capsule> {
    const rnfs = getRNFS();
    const usingMock = !rnfs || isMockPath(tempPath) || isExpoGoMockModeEnabled();

    try {
      let filePath = tempPath;

      const capsuleId = uuid.v4() as string;
      const fileExtension =
        metadata.mediaType === 'video'
          ? MEDIA_FORMATS.VIDEO_EXTENSION
          : MEDIA_FORMATS.AUDIO_EXTENSION;

      if (!usingMock && rnfs) {
        await ensureMediaDirectory(rnfs);
        const fileName = `${capsuleId}.${fileExtension}`;
        const permanentPath = `${getMediaDirectory(rnfs)}/${fileName}`;
        await rnfs.moveFile(tempPath, permanentPath);
        filePath = fileName;
      } else if (!isMockPath(tempPath)) {
        filePath = createMockPath(metadata.mediaType, capsuleId);
      }

      const capsule: Capsule = {
        id: capsuleId,
        type: metadata.type,
        title: metadata.title,
        createdAt: Date.now(),
        duration: metadata.duration,
        mediaType: metadata.mediaType,
        filePath,
        isMock: usingMock,
        ...(metadata.type === 'future' && {
          unlockDate: metadata.unlockDate,
          isUnlocked: false,
        }),
        ...(metadata.type === 'lift' && {
          emotion: metadata.emotion,
        }),
      };

      const existing = await this.getCapsules();
      const updated = [...existing, capsule];
      await AsyncStorage.setItem(STORAGE_KEYS.CAPSULES, JSON.stringify(updated));

      return capsule;
    } catch (error) {
      console.error('Failed to save capsule:', error);
      throw error;
    }
  }

  static async getCapsules(): Promise<Capsule[]> {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEYS.CAPSULES);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Failed to get capsules:', error);
      return [];
    }
  }

  static async getCapsulesByType(type: CapsuleType): Promise<Capsule[]> {
    try {
      const all = await this.getCapsules();
      return all.filter((c) => c.type === type);
    } catch (error) {
      console.error('Failed to get capsules by type:', error);
      return [];
    }
  }

  static async updateCapsule(id: string, updates: Partial<Capsule>): Promise<void> {
    try {
      const capsules = await this.getCapsules();
      const index = capsules.findIndex((c) => c.id === id);

      if (index !== -1) {
        capsules[index] = { ...capsules[index], ...updates };
        await AsyncStorage.setItem(STORAGE_KEYS.CAPSULES, JSON.stringify(capsules));
      }
    } catch (error) {
      console.error('Failed to update capsule:', error);
      throw error;
    }
  }

  static async deleteCapsule(id: string): Promise<void> {
    try {
      const capsules = await this.getCapsules();
      const capsule = capsules.find((c) => c.id === id);
      const rnfs = getRNFS();

      if (capsule && rnfs && !capsule.isMock && !isMockPath(capsule.filePath)) {
        const fullPath = `${getMediaDirectory(rnfs)}/${capsule.filePath}`;
        try {
          await rnfs.unlink(fullPath);
        } catch (fileError) {
          console.warn('Failed to delete media file:', fileError);
        }
      }

      const filtered = capsules.filter((c) => c.id !== id);
      await AsyncStorage.setItem(STORAGE_KEYS.CAPSULES, JSON.stringify(filtered));
    } catch (error) {
      console.error('Failed to delete capsule:', error);
      throw error;
    }
  }

  static async getStorageInfo() {
    const rnfs = getRNFS();

    if (!rnfs) {
      const capsules = await this.getCapsules();
      return {
        totalSpace: 0,
        freeSpace: 0,
        usedSpace: 0,
        capsuleCount: capsules.length,
      };
    }

    try {
      const info = await rnfs.getFSInfo();
      const capsules = await this.getCapsules();

      let usedSpace = 0;
      for (const capsule of capsules) {
        if (capsule.isMock || isMockPath(capsule.filePath)) {
          continue;
        }
        try {
          const path = `${getMediaDirectory(rnfs)}/${capsule.filePath}`;
          const stat = await rnfs.stat(path);
          usedSpace += parseInt(stat.size.toString(), 10);
        } catch (statError) {
          console.warn('Failed to get file stats for:', capsule.filePath, statError);
        }
      }

      return {
        totalSpace: info.totalSpace,
        freeSpace: info.freeSpace,
        usedSpace,
        capsuleCount: capsules.length,
      };
    } catch (error) {
      console.error('Failed to get storage info:', error);
      return {
        totalSpace: 0,
        freeSpace: 0,
        usedSpace: 0,
        capsuleCount: 0,
      };
    }
  }

  static getMediaPath(fileName: string): string {
    if (isMockPath(fileName)) {
      return fileName;
    }

    const rnfs = getRNFS();
    if (!rnfs) {
      return fileName;
    }

    return `${getMediaDirectory(rnfs)}/${fileName}`;
  }

  static async checkUnlockedCapsules(): Promise<Capsule[]> {
    try {
      const futureCapsules = await this.getCapsulesByType('future');
      const now = Date.now();
      const newlyUnlocked: Capsule[] = [];

      for (const capsule of futureCapsules) {
        if (!capsule.isUnlocked && capsule.unlockDate && capsule.unlockDate <= now) {
          await this.updateCapsule(capsule.id, { isUnlocked: true });
          newlyUnlocked.push({ ...capsule, isUnlocked: true });
        }
      }

      return newlyUnlocked;
    } catch (error) {
      console.error('Failed to check unlocked capsules:', error);
      return [];
    }
  }
}

export default StorageService;
