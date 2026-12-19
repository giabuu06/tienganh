import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  KeyRound,
  LogOut,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Target,
  Upload,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { testGeminiConnection } from '../../services/gemini';
import {
  registerFcmPushToken,
  requestBrowserNotificationPermission,
  sendLocalReminderNotification,
} from '../../services/notifications';

export function SettingsView() {
  const {
    settings,
    updateSettings,
    user,
    firebaseEnabled,
    signInGoogle,
    signOutGoogle,
    loadSampleData,
    exportBackupJson,
    importBackupJson,
    speak,
    pushToast,
    canInstallPwa,
    installPwa,
  } = useApp();

  const [apiKeyDraft, setApiKeyDraft] = useState(settings.geminiApiKey);
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string | null>(null);

  const handleSaveAndTestKey = async () => {
    await updateSettings({ geminiApiKey: apiKeyDraft.trim() });
    if (!apiKeyDraft.trim()) {
      setKeyStatus('Đã xóa API Key khỏi thiết bị.');
      return;
    }
    setTestingKey(true);
    setKeyStatus(null);
    try {
      await testGeminiConnection(apiKeyDraft.trim());
      setKeyStatus('✅ Kết nối Gemini Interactions API thành công!');
    } catch (err) {
      setKeyStatus(
        `❌ Lỗi kết nối: ${err instanceof Error ? err.message : 'Kiểm tra lại API Key.'}`
      );
    } finally {
      setTestingKey(false);
    }
  };

  const handleEnableNotifications = async () => {
    const perm = await requestBrowserNotificationPermission();
    if (perm !== 'granted') {
      pushToast({
        title: 'Chưa được cấp quyền thông báo',
        message: 'Hãy bật quyền Thông báo trong cài đặt trình duyệt.',
        icon: '🔕',
      });
      return;
    }

    const fcmToken = await registerFcmPushToken();
    await updateSettings({
      notifications: {
        enabled: true,
        fcmToken: fcmToken ?? settings.notifications.fcmToken,
      },
    });
    await sendLocalReminderNotification(
      'StudyPlus đã bật nhắc ôn!',
      'Hệ thống sẽ nhắc bạn đúng giờ vàng và tôn trọng giờ ngủ Sleep-aware.'
    );
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studyplus-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importBackupJson(text);
      pushToast({
        title: 'Khôi phục dữ liệu thành công',
        message: `Đã nhập ${count} từ vựng từ tệp sao lưu.`,
        icon: '📦',
      });
    } catch {
      pushToast({
        title: 'Tệp sao lưu không hợp lệ',
        message: 'Hãy chọn tệp JSON xuất từ StudyPlus.',
        icon: '⚠️',
      });
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight">Cài đặt hệ thống</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Tùy chỉnh Gemini AI, bộ lọc giờ ngủ Sleep-aware, giọng đọc và đồng bộ Cloud.
        </p>
      </div>

      {/* Gemini API Key */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-indigo-600" />
          <h3 className="text-base font-bold">Gemini API Key (Interactions API)</h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Dùng để tự động đóng gói thẻ từ (<code className="font-mono">gemini-4-hydrogen</code>),
          lọc từ bài báo (<code className="font-mono">gemini-3.5-flash-lite</code>), chấm câu Lv 5
          và sáng tác AI Story. Key được lưu cục bộ trong IndexedDB trình duyệt của bạn.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="password"
            value={apiKeyDraft}
            onChange={(e) => setApiKeyDraft(e.target.value)}
            placeholder="AIza..."
            className="min-w-[220px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            disabled={testingKey}
            onClick={handleSaveAndTestKey}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {testingKey ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra'}
          </button>
        </div>
        {keyStatus && <p className="mt-2 text-xs font-semibold">{keyStatus}</p>}
      </section>

      {/* Daily Goal */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Target className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="text-base font-bold">Mục tiêu luyện tập hằng ngày</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Số lượt Active Recall mục tiêu mỗi ngày ({settings.dailyGoal} lượt/ngày)
              </p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[10, 20, 30, 50].map((val) => (
              <button
                key={val}
                onClick={() => updateSettings({ dailyGoal: val })}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  settings.dailyGoal === val
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {val}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Reduced Motion Accessibility */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h3 className="text-base font-bold">Giảm hiệu ứng chuyển động (Reduced Motion)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tắt hiệu ứng pháo giấy, lắc, shimmer và chuyển động nền để tiết kiệm pin hoặc dịu mắt hơn.
              </p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold shrink-0">
            <input
              type="checkbox"
              checked={Boolean(settings.reducedMotion)}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 rounded text-indigo-600"
            />
            {settings.reducedMotion ? 'Đang bật' : 'Tắt'}
          </label>
        </div>
      </section>

      {/* Sleep-aware Config */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Moon className="h-5 w-5 text-violet-600" />
            <h3 className="text-base font-bold">Bộ lọc giờ ngủ (Sleep-aware SRS)</h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
            <input
              type="checkbox"
              checked={settings.sleep.enabled}
              onChange={(e) =>
                updateSettings({ sleep: { ...settings.sleep, enabled: e.target.checked } })
              }
              className="h-4 w-4 rounded text-indigo-600"
            />
            Bật
          </label>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Tự động dời các mốc ôn rơi vào ban đêm sang giờ thức dậy sáng hôm sau và đóng băng tụt
          Máu trí nhớ khi bạn đang ngủ.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-500">Giờ đi ngủ</label>
            <select
              value={settings.sleep.sleepStartHour}
              onChange={(e) =>
                updateSettings({
                  sleep: { ...settings.sleep, sleepStartHour: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500">Giờ thức dậy</label>
            <select
              value={settings.sleep.sleepEndHour}
              onChange={(e) =>
                updateSettings({
                  sleep: { ...settings.sleep, sleepEndHour: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Audio & SFX */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-5 w-5 text-cyan-600" />
            <h3 className="text-base font-bold">Phát âm & Hiệu ứng âm thanh</h3>
          </div>
          <button
            onClick={() => speak('Resilience helps you overcome setbacks smoothly.')}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Nghe thử
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-bold text-slate-500">Giọng đọc mặc định</label>
            <select
              value={settings.audio.accent}
              onChange={(e) =>
                updateSettings({
                  audio: { ...settings.audio, accent: e.target.value as 'en-US' | 'en-GB' },
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="en-US">Anh - Mỹ (en-US)</option>
              <option value="en-GB">Anh - Anh (en-GB)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500">Tốc độ đọc</label>
            <select
              value={settings.audio.rate}
              onChange={(e) =>
                updateSettings({
                  audio: { ...settings.audio, rate: Number(e.target.value) as 0.75 | 1.0 | 1.25 },
                })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={0.75}>0.75x (Chậm rõ)</option>
              <option value={1}>1.0x (Chuẩn)</option>
              <option value={1.25}>1.25x (Nhanh)</option>
            </select>
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950">
              <span>Âm thanh SFX</span>
              <input
                type="checkbox"
                checked={settings.audio.sfxEnabled}
                onChange={(e) =>
                  updateSettings({
                    audio: { ...settings.audio, sfxEnabled: e.target.checked },
                  })
                }
                className="h-4 w-4 rounded text-indigo-600"
              />
            </label>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/30">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Giọng đọc AI tự nhiên (Gemini 3.8 TTS + Cache offline)
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tạo audio WAV tự nhiên 1 lần khi có Gemini Key, lưu cache nghe lại miễn phí; tự
                fallback Web Speech nếu offline.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.audio.aiTtsEnabled}
            onChange={(e) =>
              updateSettings({
                audio: { ...settings.audio, aiTtsEnabled: e.target.checked },
              })
            }
            className="h-4 w-4 rounded text-indigo-600"
          />
        </div>
      </section>

      {/* PWA Notifications & Firebase Cloud Sync */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-amber-500" />
            <h3 className="text-base font-bold">Nhắc ôn PWA</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Gửi thông báo trình duyệt khi có từ dưới 30% máu hoặc đến mốc 1h–4h.
          </p>
          <div className="mt-4 flex items-center gap-3">
            {settings.notifications.enabled ? (
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                Đã bật thông báo
                <button
                  onClick={() =>
                    updateSettings({
                      notifications: { ...settings.notifications, enabled: false },
                    })
                  }
                  className="ml-2 text-slate-400 underline"
                >
                  Tắt
                </button>
              </div>
            ) : (
              <button
                onClick={handleEnableNotifications}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600"
              >
                Bật thông báo nhắc ôn
              </button>
            )}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-indigo-500" />
            <h3 className="text-base font-bold">Đồng bộ Firebase Cloud</h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {firebaseEnabled
              ? 'Firebase đã được cấu hình sẵn sàng đồng bộ đa thiết bị.'
              : 'Đang chạy Local/Guest (IndexedDB). Thêm VITE_FIREBASE_* vào .env để bật Cloud Sync.'}
          </p>
          <div className="mt-4">
            {user ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-950">
                <span className="truncate font-bold">{user.email || user.displayName}</span>
                <button
                  onClick={signOutGoogle}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <LogOut className="h-3 w-3" />
                  Đăng xuất
                </button>
              </div>
            ) : (
              <button
                onClick={signInGoogle}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
              >
                Đăng nhập Google Sync
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Data & Seed */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-emerald-600" />
          <h3 className="text-base font-bold">Dữ liệu mẫu & Sao lưu JSON</h3>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={() => loadSampleData()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Nạp lại 20 từ mẫu (IELTS & Giao tiếp)
          </button>
          <button
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất JSON Backup
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            Khôi phục từ JSON
            <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
          </label>
          {canInstallPwa && (
            <button
              onClick={installPwa}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
            >
              <Download className="h-3.5 w-3.5" />
              Cài đặt App (PWA)
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
