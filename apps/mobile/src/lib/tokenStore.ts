/**
 * 登录凭证存放位置：
 * - 手机（Android / iOS）：系统加密存储（expo-secure-store）
 * - 网页版：浏览器的会话存储（sessionStorage），关掉标签页就退出登录；以后正式网页版改用 SoulFrame 的 httpOnly Cookie
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const web = Platform.OS === 'web';
const ss = (): Storage | null => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

export const tokenStore = {
  get: async (key: string): Promise<string | null> => (web ? ss()?.getItem(key) ?? null : SecureStore.getItemAsync(key)),
  set: async (key: string, v: string): Promise<void> => { if (web) ss()?.setItem(key, v); else await SecureStore.setItemAsync(key, v); },
  remove: async (key: string): Promise<void> => { if (web) ss()?.removeItem(key); else await SecureStore.deleteItemAsync(key); },
};
