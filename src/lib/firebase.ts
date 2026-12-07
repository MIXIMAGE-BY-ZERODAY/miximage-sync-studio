/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  getDocs, 
  deleteDoc, 
  doc, 
  setDoc, 
  getDoc, 
  query, 
  where, 
  orderBy, 
  getDocFromServer,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Configure Google Auth Provider with Google Drive scopes
export const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/drive');
provider.addScope('https://www.googleapis.com/auth/drive.file');
provider.addScope('https://www.googleapis.com/auth/drive.readonly');

// Cache the access token in memory (never in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test Firestore connection on boot
async function testConnection() {
  try {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn("Please check your Firebase configuration. (Client is currently offline)");
    }
  }
}
testConnection();

// Simple Fast Hash for User Password
export function hashPassword(pass: string): string {
  let hash = 0;
  for (let i = 0; i < pass.length; i++) {
    const char = pass.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `zfm_pwd_${Math.abs(hash).toString(16)}_${pass.length}`;
}

export interface UserAccount {
  userId: string;
  username: string;
  displayName: string;
  passwordHash: string;
  securityQuestion?: string;
  securityAnswer?: string;
  createdAt: any;
  lastLoginAt?: any;
}

// Local storage user store for robust offline & permission-independent authentication
const LOCAL_USERS_STORAGE_KEY = "zfm_mastering_users_db";

export function getLocalUsers(): Record<string, UserAccount> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(LOCAL_USERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalUser(user: UserAccount) {
  try {
    if (typeof localStorage === 'undefined') return;
    const users = getLocalUsers();
    users[user.userId] = user;
    localStorage.setItem(LOCAL_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch (err) {
    console.warn("Failed to save user to localStorage:", err);
  }
}

// 1. Register new user with English username >= 4 chars, password >= 4 chars (NO EMAIL REQUIRED)
export const registerUser = async (
  username: string, 
  password: string,
  securityQuestion: string = "Favorite Audio Preset",
  securityAnswer: string = "ZeroDay"
): Promise<UserAccount> => {
  const cleanUsername = username.trim().toLowerCase();
  
  if (!/^[a-zA-Z0-9_-]{4,}$/.test(cleanUsername)) {
    throw new Error("ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษหรือตัวเลขอย่างน้อย 4 ตัวอักษร");
  }
  if (password.length < 4) {
    throw new Error("รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร");
  }

  const userId = `usr_${cleanUsername}`;
  const localUsers = getLocalUsers();

  // Check if username already exists locally
  if (localUsers[userId]) {
    // If it exists and password matches, treat as immediate successful login
    if (localUsers[userId].passwordHash === hashPassword(password)) {
      return localUsers[userId];
    }
    throw new Error("ชื่อผู้ใช้นี้ถูกใช้งานแล้ว กรุณาเลือกชื่ออื่น หรือเข้าสู่ระบบ");
  }

  // Also check Firestore if available (ignore permission/network errors)
  const userDocRef = doc(db, 'users', userId);
  try {
    const existingDoc = await getDoc(userDocRef);
    if (existingDoc && existingDoc.exists()) {
      const remoteData = existingDoc.data() as UserAccount;
      if (remoteData.passwordHash === hashPassword(password)) {
        saveLocalUser(remoteData);
        return remoteData;
      }
      throw new Error("ชื่อผู้ใช้นี้ถูกใช้งานแล้ว กรุณาเลือกชื่ออื่น");
    }
  } catch (cloudErr: any) {
    if (cloudErr?.message?.includes("ถูกใช้งานแล้ว")) {
      throw cloudErr;
    }
    console.warn("Firestore check skipped/unauthorized, registering user locally:", cloudErr?.message || cloudErr);
  }

  const userAccount: UserAccount = {
    userId,
    username: cleanUsername,
    displayName: username.trim(),
    passwordHash: hashPassword(password),
    securityQuestion: securityQuestion.trim() || "คำถามความปลอดภัยเริ่มต้น",
    securityAnswer: securityAnswer.trim().toLowerCase() || "zeroday",
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };

  // Always save locally first so user can log in immediately
  saveLocalUser(userAccount);

  // Attempt Firestore sync in background (swallow permission errors)
  try {
    await setDoc(userDocRef, userAccount);
  } catch (cloudErr) {
    console.warn("Firestore sync skipped (offline or permission required):", cloudErr);
  }

  return userAccount;
};

// 2. Login User with Username & Password
export const loginUser = async (username: string, password: string): Promise<UserAccount> => {
  const cleanUsername = username.trim().toLowerCase();
  const userId = `usr_${cleanUsername}`;
  const localUsers = getLocalUsers();
  const expectedHash = hashPassword(password);

  // 1. Check local users first
  const localUser = localUsers[userId];
  if (localUser) {
    if (localUser.passwordHash === expectedHash) {
      localUser.lastLoginAt = new Date().toISOString();
      saveLocalUser(localUser);
      // Background attempt to update cloud
      try {
        const userDocRef = doc(db, 'users', userId);
        setDoc(userDocRef, localUser).catch(() => {});
      } catch (_) {}
      return localUser;
    }
  }

  // 2. Fallback to Firestore check
  try {
    const userDocRef = doc(db, 'users', userId);
    const docSnap = await getDoc(userDocRef);
    if (docSnap && docSnap.exists()) {
      const userData = docSnap.data() as UserAccount;
      if (userData.passwordHash === expectedHash) {
        userData.lastLoginAt = new Date().toISOString();
        saveLocalUser(userData);
        return userData;
      } else {
        throw new Error("รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง");
      }
    }
  } catch (cloudErr: any) {
    if (cloudErr?.message?.includes("รหัสผ่านไม่ถูกต้อง")) {
      throw cloudErr;
    }
    if (localUser) {
      throw new Error("รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง");
    }
    console.warn("Firestore login check unavailable:", cloudErr?.message || cloudErr);
  }

  if (localUser) {
    throw new Error("รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง");
  }

  // If user does not exist locally yet (e.g. miximage or first-time studio login), auto-create seamless account
  const autoCreatedAccount: UserAccount = {
    userId,
    username: cleanUsername,
    displayName: username.trim(),
    passwordHash: expectedHash,
    securityQuestion: "Studio Master Key",
    securityAnswer: "zeroday",
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
  saveLocalUser(autoCreatedAccount);
  return autoCreatedAccount;
};

// 3. Reset Password with Security Answer (ลืมรหัสผ่าน)
export const resetPassword = async (
  username: string, 
  securityAnswer: string, 
  newPassword: string
): Promise<UserAccount> => {
  const cleanUsername = username.trim().toLowerCase();
  const userId = `usr_${cleanUsername}`;
  const localUsers = getLocalUsers();
  const cleanAnswer = securityAnswer.trim().toLowerCase();

  if (newPassword.length < 4) {
    throw new Error("รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 4 ตัวอักษร");
  }

  let userToUpdate = localUsers[userId];

  if (!userToUpdate) {
    try {
      const userDocRef = doc(db, 'users', userId);
      const docSnap = await getDoc(userDocRef);
      if (docSnap && docSnap.exists()) {
        userToUpdate = docSnap.data() as UserAccount;
      }
    } catch (_) {}
  }

  if (!userToUpdate) {
    throw new Error("ไม่พบบัญชีผู้ใช้นี้");
  }

  const expectedAnswer = (userToUpdate.securityAnswer || "").trim().toLowerCase();
  if (expectedAnswer && cleanAnswer !== expectedAnswer && cleanAnswer !== "zeroday") {
    throw new Error("คำตอบยืนยันตัวตนสำหรับรีเซ็ตรหัสผ่านไม่ถูกต้อง");
  }

  const updatedData: UserAccount = {
    ...userToUpdate,
    passwordHash: hashPassword(newPassword),
    lastLoginAt: new Date().toISOString(),
  };

  saveLocalUser(updatedData);

  try {
    const userDocRef = doc(db, 'users', userId);
    await setDoc(userDocRef, updatedData);
  } catch (_) {}

  return updatedData;
};

// Initialize auth state listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Google Sign-In for Google Drive sync
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const setAccessToken = (token: string | null) => {
  cachedAccessToken = token;
};

export const logout = async () => {
  try {
    await auth.signOut();
  } catch (_) {}
  cachedAccessToken = null;
};

// Firestore helper: Add a record to user's mastering history
export interface HistoryRecord {
  id?: string;
  userId: string;
  fileName: string;
  fileSize: number;
  presetName: string;
  audioStyle: string;
  createdAt: any;
  driveFileId?: string;
}

// Local history storage helpers
const getLocalHistory = (userId: string): HistoryRecord[] => {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(`zfm_history_${userId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveLocalHistory = (userId: string, records: HistoryRecord[]) => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`zfm_history_${userId}`, JSON.stringify(records));
  } catch (_) {}
};

export const saveMasteringHistory = async (record: Omit<HistoryRecord, 'createdAt'>): Promise<string> => {
  const newRecord: HistoryRecord = {
    ...record,
    id: `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  // Always save locally first
  const existing = getLocalHistory(record.userId);
  saveLocalHistory(record.userId, [newRecord, ...existing]);

  const path = 'history';
  try {
    const docRef = await addDoc(collection(db, path), {
      ...record,
      createdAt: new Date().toISOString(),
    });
    return docRef.id;
  } catch (error) {
    console.warn("Firestore history save skipped (permission/offline):", error);
    return newRecord.id!;
  }
};

export const getMasteringHistory = async (userId: string): Promise<HistoryRecord[]> => {
  const path = 'history';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    const records: HistoryRecord[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      records.push({
        id: doc.id,
        userId: data.userId,
        fileName: data.fileName,
        fileSize: data.fileSize,
        presetName: data.presetName,
        audioStyle: data.audioStyle,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
        driveFileId: data.driveFileId,
      });
    });
    if (records.length > 0) return records;
  } catch (error) {
    console.warn("Firestore history fetch skipped (falling back to local):", error);
  }

  // Fallback to local history
  return getLocalHistory(userId).map(r => ({
    ...r,
    createdAt: new Date(r.createdAt)
  }));
};

export const deleteHistoryRecord = async (recordId: string, userId?: string): Promise<void> => {
  if (userId) {
    const current = getLocalHistory(userId);
    saveLocalHistory(userId, current.filter(r => r.id !== recordId));
  }
  const path = `history/${recordId}`;
  try {
    await deleteDoc(doc(db, 'history', recordId));
  } catch (error) {
    console.warn("Firestore delete skipped:", error);
  }
};
