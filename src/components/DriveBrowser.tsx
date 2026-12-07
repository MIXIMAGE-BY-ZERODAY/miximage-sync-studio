/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  googleSignIn, 
  logout, 
  initAuth, 
  getAccessToken, 
  saveMasteringHistory, 
  getMasteringHistory, 
  deleteHistoryRecord,
  HistoryRecord 
} from '../lib/firebase';
import { 
  listDriveAudioFiles, 
  downloadDriveFile, 
  uploadFileToDrive, 
  GoogleDriveFile,
  getGoogleDoc,
  createGoogleDoc,
  updateGoogleDocContent,
  GoogleDoc
} from '../lib/drive';
import { 
  FolderOpen, 
  CloudUpload, 
  History, 
  Trash2, 
  Loader2, 
  Check, 
  AlertCircle, 
  LogOut, 
  FileAudio, 
  User as UserIcon, 
  ArrowRight,
  RefreshCw,
  FileText,
  FilePlus,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import { User } from 'firebase/auth';
import { MasteringPreset } from '../types';

interface DriveBrowserProps {
  onFileImported: (file: File) => void;
  masteredBlob: Blob | null;
  masteredFilename: string | null;
  selectedPresetName: string | null;
  selectedAudioStyle: string | null;
  preset: MasteringPreset | null;
  geminiExplanation: string | null;
}

export const DriveBrowser: React.FC<DriveBrowserProps> = ({
  onFileImported,
  masteredBlob,
  masteredFilename,
  selectedPresetName,
  selectedAudioStyle,
  preset,
  geminiExplanation
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Drive state
  const [driveFiles, setDriveFiles] = useState<GoogleDriveFile[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);

  // Firestore history state
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Upload to Drive state
  const [uploadFilename, setUploadFilename] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  // Active Tab: 'drive' | 'history' | 'docs'
  const [activeTab, setActiveTab] = useState<'drive' | 'history' | 'docs'>('drive');

  // Google Picker State
  const [isPickerLoading, setIsPickerLoading] = useState(false);

  // Google Docs state
  const [activeDoc, setActiveDoc] = useState<GoogleDoc | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [isExportingDoc, setIsExportingDoc] = useState(false);
  const [exportedDocId, setExportedDocId] = useState<string | null>(null);
  const [exportedDocTitle, setExportedDocTitle] = useState<string | null>(null);
  const [docExportTitle, setDocExportTitle] = useState<string>('');

  // Set default report title
  useEffect(() => {
    if (masteredFilename) {
      const baseName = masteredFilename.replace(/\.[^/.]+$/, "");
      setDocExportTitle(`${baseName} - Mastering Report`);
    } else if (selectedAudioStyle) {
      setDocExportTitle(`${selectedAudioStyle} - Mastering Report`);
    } else {
      setDocExportTitle('My Track - Mastering Report');
    }
  }, [masteredFilename, selectedAudioStyle]);

  const handleExportReportToDoc = async () => {
    if (!token || !preset) {
      alert('Missing authentication token or DSP mastering preset.');
      return;
    }

    // Explicit confirmation dialog (Required by workspace-integration skill for mutating actions)
    const confirmed = window.confirm(
      `Create and export your Mastering Report "${docExportTitle}" to Google Docs?`
    );
    if (!confirmed) return;

    setIsExportingDoc(true);
    setExportedDocId(null);
    try {
      // 1. Create Google Doc
      const docId = await createGoogleDoc(token, docExportTitle);
      
      // 2. Generate detailed formatted report body
      const now = new Date().toLocaleString('th-TH');
      const songName = masteredFilename ? masteredFilename : (selectedAudioStyle ? `${selectedAudioStyle} Track` : 'My Mastered Track');
      
      const reportText = `==================================================
AI AUDIO MASTERING STUDIO REPORT
==================================================
วันที่ปรับแต่งเสียง: ${now}
ชื่อเพลง/ไฟล์: ${songName}
สไตล์/ประเภทดนตรี: ${selectedAudioStyle || 'ตรวจไม่พบ / ทั่วไป'}
การปรับแต่งพรีเซต: ${selectedPresetName || 'ปรับแต่งแบบกำหนดเอง (Custom)'}

--------------------------------------------------
DSP MASTERING PARAMETERS (พารามิเตอร์การประมวลผลเสียง)
--------------------------------------------------
• Input Gain Trim: ${preset.inputGain?.toFixed(1) ?? '0.0'} dB
• Low Cut High-pass Filter (EQ): ${preset.eq?.lowCut?.frequency ?? 30} Hz
• Low-shelf EQ Boost/Cut: ${preset.eq?.lowShelf?.gain?.toFixed(1) ?? '0.0'} dB
• Mid-range Peaking EQ: ${preset.eq?.midPeak?.gain?.toFixed(1) ?? '0.0'} dB
• High-shelf Air EQ: ${preset.eq?.highShelf?.gain?.toFixed(1) ?? '0.0'} dB
• Compressor Threshold: ${preset.compressor?.threshold?.toFixed(1) ?? '-15.0'} dB
• Compressor Ratio: ${preset.compressor?.ratio?.toFixed(1) ?? '2.0'}:1
• Compressor Attack Time: ${((preset.compressor?.attack ?? 0.025) * 1000).toFixed(0)} ms
• Compressor Release Time: ${((preset.compressor?.release ?? 0.12) * 1000).toFixed(0)} ms
• Post-comp Makeup Gain: ${preset.makeupGain?.toFixed(1) ?? '3.0'} dB
• Safety Brickwall Ceiling: -1.0 dBTP (ระดับมาตรฐานสากลโซเชียลมีเดียสตรีมมิ่ง)

--------------------------------------------------
GEMINI AI AUTO-MASTERING ANALYSIS & FEEDBACK
--------------------------------------------------
${geminiExplanation ? geminiExplanation : 'ใช้การปรับตั้งค่าด้วยมือแมนนวลหรือพรีเซตดั้งเดิมของระบบ'}

--------------------------------------------------
รายงานนี้ถูกบันทึกโดยตรงเข้าสู่ Google Workspace ของท่านอย่างปลอดภัย
ขอให้มีความสุขกับการสรรค์สร้างผลงานเสียงระดับพรีเมียม!
ทีม ZERODAY - AI Mastering Studio 2026
==================================================`;

      // 3. Write/insert text content to Google Doc
      await updateGoogleDocContent(token, docId, reportText);

      setExportedDocId(docId);
      setExportedDocTitle(docExportTitle);
    } catch (err: any) {
      console.error(err);
      alert(`Failed to export mastering report: ${err.message}`);
    } finally {
      setIsExportingDoc(false);
    }
  };

  // Initialize auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, cachedToken) => {
        setUser(currentUser);
        setToken(cachedToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Fetch Drive and History when user logs in
  useEffect(() => {
    if (user && token) {
      loadDriveFiles();
      loadHistory();
    }
  }, [user, token]);

  // Set default upload filename when a new mastered file is ready
  useEffect(() => {
    if (masteredFilename) {
      // e.g. "MASTER_songname.wav"
      const baseName = masteredFilename.replace(/\.[^/.]+$/, "");
      setUploadFilename(`${baseName}.wav`);
    }
  }, [masteredFilename]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setDriveError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error('Login failed:', err);
      setDriveError(err.message || 'Authentication failed. Please check popup blockers.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setToken(null);
      setDriveFiles([]);
      setHistory([]);
      setNeedsAuth(true);
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const loadDriveFiles = async () => {
    if (!token) return;
    setIsLoadingDrive(true);
    setDriveError(null);
    try {
      const files = await listDriveAudioFiles(token);
      setDriveFiles(files);
    } catch (err: any) {
      console.error(err);
      setDriveError(err.message || 'Failed to fetch Google Drive audio tracks.');
    } finally {
      setIsLoadingDrive(false);
    }
  };

  const loadHistory = async () => {
    if (!user) return;
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const records = await getMasteringHistory(user.uid);
      setHistory(records);
    } catch (err: any) {
      console.error('Failed to load history:', err);
      let errMsg = err.message || String(err);
      if (errMsg.includes("not found") || errMsg.includes("Database")) {
        setHistoryError("ฐานข้อมูล Firestore สำหรับบัญชีของคุณยังไม่ได้สร้างในโครงการ Firebase Console กรุณาไปที่หน้า Firebase Console แล้วกดสร้างฐานข้อมูล (default) ในโหมด Cloud Firestore เพื่อเปิดใช้งานบันทึกประวัติเซสชัน");
      } else if (errMsg.includes("permission-denied")) {
        setHistoryError("สิทธิ์การเข้าถึงฐานข้อมูลของท่านถูกปฏิเสธ (Permission Denied) กรุณาอัปเดตกฎความปลอดภัย (Security Rules) ของ Firestore ใน Firebase Console");
      } else {
        setHistoryError(`ไม่สามารถดึงข้อมูลประวัติได้: ${errMsg}`);
      }
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleImportFile = async (driveFile: GoogleDriveFile) => {
    if (!token) return;
    setDownloadingFileId(driveFile.id);
    setDownloadProgress(0);
    try {
      const file = await downloadDriveFile(
        token,
        driveFile.id,
        driveFile.name,
        (progress) => setDownloadProgress(progress)
      );
      onFileImported(file);
    } catch (err: any) {
      console.error(err);
      alert(`Import failed: ${err.message}`);
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleUploadToDrive = async () => {
    if (!token || !user || !masteredBlob || !uploadFilename) return;

    // Explicit confirmation dialog (Required by workspace-integration skill for mutating actions)
    const confirmed = window.confirm(
      `Save and upload your mastered audio track "${uploadFilename}" to Google Drive?`
    );
    if (!confirmed) return;

    setIsUploading(true);
    setUploadProgress(0);
    setUploadSuccess(false);

    try {
      const driveId = await uploadFileToDrive(
        token,
        uploadFilename,
        masteredBlob,
        (progress) => setUploadProgress(progress)
      );

      setUploadSuccess(true);
      
      // Save to Firebase Firestore history
      await saveMasteringHistory({
        userId: user.uid,
        fileName: uploadFilename,
        fileSize: masteredBlob.size,
        presetName: selectedPresetName || 'Custom EQ & Limiter',
        audioStyle: selectedAudioStyle || 'Default / Generic',
        driveFileId: driveId
      });

      // Reload lists
      loadHistory();
      loadDriveFiles();

      setTimeout(() => setUploadSuccess(false), 5000);
    } catch (err: any) {
      console.error(err);
      alert(`Google Drive Upload failed: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteHistory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to remove this record from your history? (This will not delete the file from Google Drive).')) return;
    
    try {
      await deleteHistoryRecord(id);
      loadHistory();
    } catch (err) {
      console.error(err);
      alert('Failed to delete history record.');
    }
  };

  const initGooglePicker = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if ((window as any).gapi && (window as any).google?.picker) {
        resolve();
        return;
      }

      const loadPickerLib = () => {
        const gapi = (window as any).gapi;
        if (!gapi) {
          reject(new Error('Google API (gapi) failed to load.'));
          return;
        }
        gapi.load('picker', {
          callback: () => {
            if ((window as any).google?.picker) {
              resolve();
            } else {
              reject(new Error('Google Picker library failed to initialize.'));
            }
          },
          onerror: () => {
            reject(new Error('Failed to load Google Picker library.'));
          }
        });
      };

      if ((window as any).gapi) {
        loadPickerLib();
      } else {
        const script = document.createElement('script');
        script.src = 'https://apis.google.com/js/api.js';
        script.async = true;
        script.defer = true;
        script.onload = loadPickerLib;
        script.onerror = () => reject(new Error('Failed to load Google API script.'));
        document.body.appendChild(script);
      }
    });
  };

  const handleOpenPicker = async () => {
    if (!token) {
      alert('Please connect your account first.');
      return;
    }

    setIsPickerLoading(true);
    try {
      await initGooglePicker();

      const pickerOrigin =
        window.location.ancestorOrigins &&
        window.location.ancestorOrigins.length > 0
          ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
          : window.location.origin;

      const google = (window as any).google;

      // Filter docs view based on active tab
      let mimeTypes = "audio/wav,audio/mp3,audio/mpeg,audio/ogg,audio/flac,audio/x-wav,audio/aac,audio/m4a,audio/mp4";
      if (activeTab === 'docs') {
        mimeTypes = "application/vnd.google-apps.document";
      }

      const docsView = new google.picker.DocsView(google.picker.ViewId.DOCS)
        .setMimeTypes(mimeTypes);

      const pickerBuilder = new google.picker.PickerBuilder()
        .addView(docsView)
        .setOAuthToken(token)
        .setCallback(async (data: any) => {
          if (data.action === google.picker.Action.PICKED) {
            const doc = data.docs[0];
            if (activeTab === 'docs') {
              setIsLoadingDoc(true);
              try {
                const fetchedDoc = await getGoogleDoc(token, doc.id);
                setActiveDoc(fetchedDoc);
              } catch (err: any) {
                console.error(err);
                alert(`Failed to load Google Doc: ${err.message}`);
              } finally {
                setIsLoadingDoc(false);
              }
            } else {
              const driveFile: GoogleDriveFile = {
                id: doc.id,
                name: doc.name,
                mimeType: doc.mimeType,
                size: doc.sizeBytes ? String(doc.sizeBytes) : undefined,
              };
              handleImportFile(driveFile);
            }
          }
        })
        .setOrigin(pickerOrigin);

      // We can set the AppId (Google Project Number) to allow Picker to authenticate properly
      const appId = "638656841345"; // Google project number
      if (appId) {
        pickerBuilder.setAppId(appId);
      }

      const picker = pickerBuilder.build();
      picker.setVisible(true);
    } catch (err: any) {
      console.error('Error opening Google Picker:', err);
      alert(`Could not open Google Picker: ${err.message || err}`);
    } finally {
      setIsPickerLoading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = 2;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  return (
    <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#141417]/80 backdrop-blur-xl overflow-hidden shadow-xl">
      {/* Tab bar header */}
      <div className="flex items-center justify-between border-b border-[#D4AF37]/20 bg-[#09090B]/90 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#09090B] flex items-center justify-center border border-[#D4AF37]/40 shadow-xs">
            <FolderOpen className="w-5 h-5 text-[#F5D77F]" />
          </div>
          <div>
            <h2 className="font-sans text-sm font-extrabold uppercase tracking-wider text-white">
              CLOUD WORKSPACE (GOOGLE DRIVE & FIREBASE)
            </h2>
            <p className="font-mono text-[9px] text-[#A1A1AA] uppercase mt-0.5">
              SECURE CLOUD STORAGE, SYNC & GOOGLE DOCS INTEGRATION
            </p>
          </div>
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-[#A1A1AA]">
              {user.photoURL ? (
                <img src={user.photoURL} alt="Avatar" className="w-5 h-5 rounded-full border border-[#D4AF37]/40" referrerPolicy="no-referrer" />
              ) : (
                <UserIcon className="w-4 h-4 text-[#F5D77F]" />
              )}
              <span className="text-white">{user.email}</span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/10 text-[#A1A1AA] hover:text-white hover:border-[#D4AF37]/50 font-mono text-[10px] uppercase cursor-pointer transition-all bg-[#09090B]"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 text-[#F5D77F]" />
              Sign Out
            </button>
          </div>
        )}
      </div>

      {needsAuth ? (
        <div className="p-8 text-center space-y-6 bg-transparent">
          <div className="max-w-md mx-auto space-y-3">
            <h3 className="font-sans text-base font-bold text-white">Connect to Google Drive & Secure Auth</h3>
            <p className="font-sans text-xs text-[#A1A1AA] leading-relaxed">
              Unlock the ability to import files directly from Google Drive, save your high-fidelity mastered tracks back to your cloud storage instantly, and sync your master settings history securely with Firebase Firestore.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center gap-3">
            {isLoggingIn ? (
              <div className="flex items-center gap-2 font-mono text-xs text-[#F5D77F]">
                <Loader2 className="w-5 h-5 animate-spin" />
                ESTABLISHING SECURE OAUTH CONNECTION...
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="gsi-material-button inline-flex items-center justify-center cursor-pointer hover:shadow-lg transition-all"
                id="google-signin-btn"
              >
                <div className="gsi-material-button-state"></div>
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block" }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents font-sans font-semibold">Sign in with Google</span>
                </div>
              </button>
            )}

            {driveError && (
              <div className="flex items-center gap-2 text-rose-300 font-sans text-xs bg-rose-950/50 px-4 py-2.5 rounded-xl border border-rose-800/60">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{driveError}</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-5 space-y-6 bg-transparent">
          {/* Internal sub-tab switching */}
          <div className="flex border-b border-white/10">
            <button
              onClick={() => setActiveTab('drive')}
              className={`flex items-center gap-2 px-5 py-2.5 font-sans text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer transition-all ${
                activeTab === 'drive'
                  ? 'border-[#D4AF37] text-[#F5D77F]'
                  : 'border-transparent text-[#A1A1AA] hover:text-white'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              Google Drive Files
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-2 px-5 py-2.5 font-sans text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer transition-all ${
                activeTab === 'history'
                  ? 'border-[#D4AF37] text-[#F5D77F]'
                  : 'border-transparent text-[#A1A1AA] hover:text-white'
              }`}
            >
              <History className="w-4 h-4" />
              Mastering History
            </button>
            <button
              onClick={() => setActiveTab('docs')}
              className={`flex items-center gap-2 px-5 py-2.5 font-sans text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer transition-all ${
                activeTab === 'docs'
                  ? 'border-[#D4AF37] text-[#F5D77F]'
                  : 'border-transparent text-[#A1A1AA] hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4" />
              Google Docs Workspace
            </button>
          </div>

          {/* SAVE/UPLOAD COMPONENT FOR ACTIVE MASTER */}
          {masteredBlob && (
            <div className="p-4 rounded-xl border border-[#D4AF37]/30 bg-[#09090B] space-y-3.5 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CloudUpload className="w-4.5 h-4.5 text-[#F5D77F]" />
                  <h4 className="font-sans text-xs font-bold uppercase tracking-wider text-white">
                    Save Current Mastered HD to Google Drive
                  </h4>
                </div>
                <span className="font-mono text-[10px] text-[#F5D77F] font-semibold px-2 py-0.5 bg-[#18181B] border border-[#D4AF37]/30 rounded">
                  READY
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <input
                  type="text"
                  value={uploadFilename}
                  onChange={(e) => setUploadFilename(e.target.value)}
                  className="flex-1 w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 font-sans text-xs text-white outline-none"
                  placeholder="Filename.flac"
                  disabled={isUploading}
                />
                
                <button
                  onClick={handleUploadToDrive}
                  disabled={isUploading || !uploadFilename}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-xs font-sans font-black uppercase tracking-wider text-black shadow-[0_0_15px_rgba(212,175,55,0.25)] disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                      Uploading ({uploadProgress}%)
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-4 h-4 text-black" />
                      Upload to Drive
                    </>
                  )}
                </button>
              </div>

              {isUploading && (
                <div className="w-full bg-white/10 h-1.5 rounded overflow-hidden">
                  <div 
                    className="h-full bg-[#D4AF37] transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}

              {uploadSuccess && (
                <div className="flex items-center gap-2 text-[#F5D77F] font-sans text-[11px] bg-[#09090B] p-2.5 rounded-lg border border-[#D4AF37]/40">
                  <Check className="w-3.5 h-3.5 text-[#F5D77F]" />
                  <span>Mastered HD track uploaded and logged successfully to your Google Drive and history!</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: GOOGLE DRIVE FILE BROWSER */}
          {activeTab === 'drive' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-sans text-[11px] text-brand-text-dim">
                  Select an audio track from Google Drive to import it instantly for processing.
                </span>
                <button
                  onClick={loadDriveFiles}
                  disabled={isLoadingDrive}
                  className="flex items-center gap-1 text-brand-text-dim hover:text-brand-text font-mono text-[10px] uppercase cursor-pointer"
                  title="Reload Drive Files"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingDrive ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {/* GOOGLE PICKER BUTTON */}
              <button
                onClick={handleOpenPicker}
                disabled={isPickerLoading}
                className="w-full flex items-center justify-center gap-3 px-5 py-3.5 border border-dashed border-[#D4AF37]/40 hover:border-[#D4AF37] bg-[#09090B] hover:bg-[#18181B] rounded-xl cursor-pointer transition-all group disabled:opacity-50"
              >
                {isPickerLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#F5D77F]" />
                ) : (
                  <svg className="w-5 h-5 text-[#F5D77F] group-hover:scale-110 transition-transform shrink-0" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12.5 2L17 10H8L12.5 2z" fill="#0066D6" />
                    <path d="M12.5 2L17 10H12.5V2z" fill="#0077EF" />
                    <path d="M17 10L21.5 18H12.5L17 10z" fill="#00A852" />
                    <path d="M17 10L21.5 18H17L17 10z" fill="#00C060" />
                    <path d="M8 10L12.5 18H3.5L8 10z" fill="#FFC400" />
                    <path d="M8 10L12.5 18H8L8 10z" fill="#FFD600" />
                  </svg>
                )}
                <div className="text-left min-w-0">
                  <p className="font-sans text-xs font-bold uppercase tracking-wider text-white">
                    {isPickerLoading ? 'Loading Google Picker...' : 'Browse with Google Picker'}
                  </p>
                  <p className="font-sans text-[10px] text-[#A1A1AA] leading-tight">
                    Natively search, filter, and select audio tracks directly from your Google Drive.
                  </p>
                </div>
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/10"></div>
                <span className="flex-shrink mx-4 font-mono text-[9px] text-[#A1A1AA] uppercase tracking-wider">or browse list</span>
                <div className="flex-grow border-t border-white/10"></div>
              </div>

              {isLoadingDrive ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 font-mono text-xs text-[#A1A1AA]">
                  <Loader2 className="w-8 h-8 animate-spin text-[#F5D77F]" />
                  <span>READING GOOGLE DRIVE DIRECTORY MATRIX...</span>
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="py-12 border border-dashed border-white/10 rounded-xl text-center font-sans text-xs text-[#A1A1AA]">
                  No audio files found in your Google Drive. Upload WAV or MP3 files to your Drive first!
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto border border-white/10 rounded-xl divide-y divide-white/5 bg-[#09090B]">
                  {driveFiles.map((file) => (
                    <div 
                      key={file.id} 
                      className="flex items-center justify-between p-3.5 hover:bg-[#18181B] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#18181B] border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                          <FileAudio className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-sans text-xs font-semibold text-white truncate pr-2">
                            {file.name}
                          </p>
                          <p className="font-mono text-[9px] text-[#A1A1AA] mt-0.5">
                            {file.size ? formatBytes(parseInt(file.size, 10)) : 'Unknown Size'} | {file.mimeType.split('/').pop()?.toUpperCase()}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleImportFile(file)}
                        disabled={downloadingFileId !== null}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] hover:border-[#D4AF37]/60 border border-white/10 text-white text-xs font-sans font-semibold transition-all cursor-pointer disabled:opacity-40"
                      >
                        {downloadingFileId === file.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5D77F]" />
                            <span>Importing ({downloadProgress}%)</span>
                          </>
                        ) : (
                          <>
                            <span>Import</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#F5D77F]" />
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FIRESTORE MASTERING HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-sans text-[11px] text-[#A1A1AA]">
                  Historical ledger of mastering sessions safely backed up to Google Cloud.
                </span>
                <button
                  onClick={loadHistory}
                  disabled={isLoadingHistory}
                  className="flex items-center gap-1 text-[#A1A1AA] hover:text-white font-mono text-[10px] uppercase cursor-pointer"
                  title="Reload History"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingHistory ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {historyError ? (
                <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-200 font-sans text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-[#F5D77F]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Firestore Cloud Database Notice
                  </div>
                  <p className="leading-relaxed">
                    {historyError}
                  </p>
                  <p className="text-[10px] text-amber-200/60 leading-normal">
                    หมายเหตุ: ฟังก์ชันอื่น ๆ เช่น การประมวลผลเสียงและการนำเข้า/ส่งออกไฟล์ผ่าน Google Drive หรือ Google Docs ยังคงทำงานได้ตามปกติ 100% โดยไม่ได้รับผลกระทบ
                  </p>
                </div>
              ) : isLoadingHistory ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 font-mono text-xs text-[#A1A1AA]">
                  <Loader2 className="w-8 h-8 animate-spin text-[#F5D77F]" />
                  <span>RETRIEVING SECURE LEDGER HISTORY...</span>
                </div>
              ) : history.length === 0 ? (
                <div className="py-12 border border-dashed border-white/10 rounded-xl text-center font-sans text-xs text-[#A1A1AA]">
                  No mastering history found. Run a master and upload it to Google Drive to log a session!
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto border border-white/10 rounded-xl divide-y divide-white/5 bg-[#09090B]">
                  {history.map((record) => (
                    <div 
                      key={record.id} 
                      className="flex items-center justify-between p-3.5 hover:bg-[#18181B] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#18181B] border border-white/10 flex items-center justify-center shrink-0">
                          <Check className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-sans text-xs font-semibold text-white truncate pr-2">
                            {record.fileName}
                          </p>
                          <p className="font-mono text-[9px] text-[#A1A1AA] mt-0.5">
                            Preset: <span className="text-[#F5D77F]">{record.presetName}</span> | Style: {record.audioStyle} | Size: {formatBytes(record.fileSize)}
                          </p>
                          <p className="font-mono text-[8px] text-[#71717A] mt-0.5">
                            {new Date(record.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {record.driveFileId && (
                          <a
                            href={`https://drive.google.com/open?id=${record.driveFileId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg border border-white/10 text-[#A1A1AA] hover:text-[#F5D77F] hover:border-[#D4AF37]/50 transition-all"
                            title="Open in Google Drive"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M12.5 2L17 10H8L12.5 2z" fill="#0066D6" />
                              <path d="M12.5 2L17 10H12.5V2z" fill="#0077EF" />
                              <path d="M17 10L21.5 18H12.5L17 10z" fill="#00A852" />
                              <path d="M17 10L21.5 18H17L17 10z" fill="#00C060" />
                              <path d="M8 10L12.5 18H3.5L8 10z" fill="#FFC400" />
                              <path d="M8 10L12.5 18H8L8 10z" fill="#FFD600" />
                            </svg>
                          </a>
                        )}
                        <button
                          onClick={(e) => handleDeleteHistory(record.id!, e)}
                          className="p-1.5 rounded-lg border border-white/10 text-[#71717A] hover:text-rose-400 hover:border-rose-500/30 transition-all cursor-pointer"
                          title="Remove session from history"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: GOOGLE DOCS WORKSPACE */}
          {activeTab === 'docs' && (
            <div className="space-y-6">
              <div className="space-y-1">
                <span className="font-sans text-[11.5px] text-[#A1A1AA] block leading-relaxed">
                  เชื่อมต่อและใช้งาน Google Docs เพื่อนำเข้าเนื้อเพลง/บันทึกการผลิต (Production Notes) หรือส่งออกรายงานการจูนเสียงแบบละเอียดเก็บไว้ในไดรฟ์ของคุณ
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Import Lyrics / Song Notes */}
                <div className="p-4 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                    <FileText className="w-4.5 h-4.5 text-[#F5D77F]" />
                    <h4 className="font-sans text-xs font-bold uppercase tracking-wider text-white">
                      นำเข้าเอกสาร Google Docs
                    </h4>
                  </div>

                  <p className="font-sans text-[11px] text-[#A1A1AA] leading-relaxed">
                    เลือกเอกสาร Google Docs จาก Drive ของคุณ (เช่น เนื้อเพลง โน้ตย่อ โปรเจกต์เพลง) เพื่อแสดงผลในโปรแกรมขณะฟังและทำ Mastering
                  </p>

                  <button
                    onClick={handleOpenPicker}
                    disabled={isPickerLoading}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-dashed border-[#D4AF37]/40 hover:border-[#D4AF37] bg-[#18181B] hover:bg-[#27272A] transition-all text-xs font-sans font-bold uppercase tracking-wider text-white cursor-pointer"
                  >
                    {isPickerLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#F5D77F]" />
                    ) : (
                      <FolderOpen className="w-4 h-4 text-[#F5D77F]" />
                    )}
                    {isPickerLoading ? 'กำลังโหลด Picker...' : 'เลือก Google Doc ในเครื่องมือ'}
                  </button>

                  {/* Active Document Viewer */}
                  {isLoadingDoc ? (
                    <div className="py-8 flex flex-col items-center justify-center gap-2 font-mono text-[10.5px] text-[#A1A1AA]">
                      <Loader2 className="w-6 h-6 animate-spin text-[#F5D77F]" />
                      <span>กำลังโหลดเนื้อหาจาก GOOGLE DOCS...</span>
                    </div>
                  ) : activeDoc ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between bg-[#18181B] p-2 rounded-lg border border-white/10">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4.5 h-4.5 text-[#F5D77F] shrink-0" />
                          <span className="font-sans text-xs font-bold text-white truncate">
                            {activeDoc.title}
                          </span>
                        </div>
                        <button
                          onClick={() => setActiveDoc(null)}
                          className="text-xs text-[#A1A1AA] hover:text-rose-400 font-mono uppercase cursor-pointer"
                        >
                          ปิด
                        </button>
                      </div>

                      <div className="bg-[#18181B] p-3 rounded-lg border border-white/10 font-sans text-xs text-[#A1A1AA] h-48 overflow-y-auto whitespace-pre-wrap leading-relaxed scrollbar-thin">
                        {activeDoc.content ? activeDoc.content : "เอกสารนี้ไม่มีเนื้อหาตัวอักษร"}
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 border border-dashed border-white/10 rounded-xl text-center font-sans text-xs text-[#A1A1AA]">
                      ยังไม่มีเอกสารใดถูกเปิดอยู่ขณะนี้
                    </div>
                  )}
                </div>

                {/* 2. Export Mastering Report */}
                <div className="p-4 rounded-xl border border-white/10 bg-[#09090B] space-y-4">
                  <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                    <FilePlus className="w-4.5 h-4.5 text-[#F5D77F]" />
                    <h4 className="font-sans text-xs font-bold uppercase tracking-wider text-white">
                      ส่งออกรายงาน Mastering Report
                    </h4>
                  </div>

                  <p className="font-sans text-[11px] text-[#A1A1AA] leading-relaxed">
                    สร้างรายงานการจูนเสียงแบบละเอียด ประกอบด้วยพารามิเตอร์ DSP ทั้งหมด รวมถึงบทวิเคราะห์และคำแนะนำของ Gemini AI บันทึกเป็น Google Docs ใหม่โดยตรง
                  </p>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="block text-[10px] uppercase font-mono tracking-wider text-[#A1A1AA]">
                        ชื่อหัวข้อรายงานที่จะสร้าง
                      </label>
                      <input
                        type="text"
                        value={docExportTitle}
                        onChange={(e) => setDocExportTitle(e.target.value)}
                        className="w-full bg-[#18181B] border border-white/10 focus:border-[#D4AF37] rounded-xl px-4 py-2.5 font-sans text-xs text-white outline-none"
                        placeholder="กรอกชื่อเอกสาร..."
                        disabled={isExportingDoc}
                      />
                    </div>

                    <button
                      onClick={handleExportReportToDoc}
                      disabled={isExportingDoc || !preset}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] via-[#F5D77F] to-[#AA820A] hover:opacity-95 text-xs font-sans font-black uppercase tracking-wider text-black shadow-lg cursor-pointer transition-all disabled:opacity-40 select-none"
                    >
                      {isExportingDoc ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-black" />
                          กำลังสร้างและส่งออกเอกสาร...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4 text-black" />
                          ส่งออกไปยัง Google Docs
                        </>
                      )}
                    </button>

                    {!preset && (
                      <p className="text-[10px] text-rose-400 font-sans text-center">
                        * กรุณานำเข้าเพลงและตั้งค่าพรีเซตหรือวิเคราะห์ก่อนส่งออกรายงาน
                      </p>
                    )}

                    {exportedDocId && (
                      <div className="p-3 rounded-lg bg-[#18181B] border border-[#D4AF37]/40 space-y-2">
                        <p className="font-sans text-[10.5px] text-[#F5D77F] flex items-center gap-1.5 leading-normal">
                          <Check className="w-3.5 h-3.5 shrink-0 text-[#F5D77F]" />
                          ส่งออกรายงาน "{exportedDocTitle}" ไปยัง Google Docs สำเร็จ!
                        </p>
                        <a
                          href={`https://docs.google.com/document/d/${exportedDocId}/edit`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#09090B] border border-[#D4AF37]/50 hover:border-[#D4AF37] text-white hover:text-[#F5D77F] transition-all font-sans text-[10.5px] font-bold text-center"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          เปิดดูเอกสารบน Google Docs
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
