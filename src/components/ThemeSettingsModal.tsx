import React, { useState, useRef } from 'react';
import { X, Palette, Image as ImageIcon, RotateCcw, Check, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { APP_THEME_PRESETS, ChatBackground, useThemeSettings } from '../context/ThemeContext';

interface ThemeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeChatId: string | null;
  initialTab?: 'app' | 'chat';
}

const CHAT_COLOR_SWATCHES = [
  { name: 'Soft Sage', value: '#e8f5e9' },
  { name: 'Sky Mist', value: '#e0f2fe' },
  { name: 'Lavender', value: '#f3e8ff' },
  { name: 'Warm Sand', value: '#fef3c7' },
  { name: 'Blush Rose', value: '#fce7f3' },
  { name: 'Slate Mist', value: '#e2e8f0' },
  { name: 'Deep Ocean', value: '#0f3d56' },
  { name: 'Midnight', value: '#1e293b' },
];

export function ThemeSettingsModal({
  isOpen,
  onClose,
  activeChatId,
  initialTab = 'app',
}: ThemeSettingsModalProps) {
  const { appColor, setAppColor, getChatBackground, setChatBackground, resetAllThemes } = useThemeSettings();
  const [tab, setTab] = useState<'app' | 'chat'>(initialTab);
  const [applyScope, setApplyScope] = useState<'this' | 'all'>(activeChatId ? 'this' : 'all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setApplyScope(activeChatId ? 'this' : 'all');
      setErrorMsg(null);
    }
  }, [isOpen, initialTab, activeChatId]);

  if (!isOpen) return null;

  const targetChatId = applyScope === 'this' && activeChatId ? activeChatId : null;
  const currentChatBg = getChatBackground(targetChatId);

  const handleUpdateChatBg = (next: ChatBackground) => {
    setErrorMsg(null);
    setChatBackground(next, targetChatId);
  };

  const handleWallpaperUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 450000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        }
        handleUpdateChatBg({
          mode: 'image',
          image: dataUrl,
          dim: currentChatBg.dim ?? true,
        });
      };
      img.onerror = () => {
        setErrorMsg('Could not read that image. Please choose another photo.');
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1000] flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 md:p-4">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          className="w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm"
                style={{ backgroundColor: appColor }}
              >
                <Palette size={18} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 leading-tight">Colors & Wallpaper</h2>
                <p className="text-xs text-slate-500">Customize app color and chat background</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
              aria-label="Close appearance settings"
            >
              <X size={20} />
            </button>
          </div>

          {/* Segmented Tabs */}
          <div className="px-5 pt-4 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setTab('app')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'app' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                App Color
              </button>
              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'chat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chat Color & Picture
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {tab === 'app' ? (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 mb-3">Theme Presets</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {APP_THEME_PRESETS.map((preset) => {
                      const active = appColor.toLowerCase() === preset.accent.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setAppColor(preset.accent)}
                          className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                            active
                              ? 'border-slate-900 bg-slate-50 shadow-sm'
                              : 'border-slate-200 hover:border-slate-300 bg-white'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-white shadow-inner"
                            style={{ background: `linear-gradient(135deg, ${preset.dark}, ${preset.accent})` }}
                          >
                            {active && <Check size={12} />}
                          </span>
                          <span className="text-xs font-medium text-slate-800 truncate">{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Pick Any Custom App Color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={appColor}
                      onChange={(e) => setAppColor(e.target.value)}
                      className="w-12 h-11 rounded-xl border border-slate-200 cursor-pointer p-1 bg-white"
                      aria-label="Custom app color"
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-800 uppercase tabular-nums">{appColor}</p>
                      <p className="text-xs text-slate-500">Updates buttons, backdrop, and sent bubbles</p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {activeChatId && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-xs font-medium text-slate-700">Apply to</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setApplyScope('this')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          applyScope === 'this' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        This Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => setApplyScope('all')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          applyScope === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        All Chats
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat Background Preview */}
                <div
                  className="relative h-28 rounded-2xl border border-slate-200 overflow-hidden p-3 flex flex-col justify-between"
                  style={
                    currentChatBg.mode === 'color' && currentChatBg.color
                      ? { backgroundColor: currentChatBg.color }
                      : currentChatBg.mode === 'image' && currentChatBg.image
                      ? {
                          backgroundImage: `url(${currentChatBg.image})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : { background: 'var(--app-bg-gradient)' }
                  }
                >
                  {currentChatBg.mode !== 'default' && currentChatBg.dim && (
                    <div className="absolute inset-0 bg-black/25 pointer-events-none" />
                  )}
                  <div className="relative z-10 self-start bg-white/85 text-slate-800 text-xs px-3 py-1.5 rounded-xl rounded-bl-none shadow-sm max-w-[70%]">
                    Hey! Love the new chat look.
                  </div>
                  <div
                    className="relative z-10 self-end text-slate-800 text-xs px-3 py-1.5 rounded-xl rounded-br-none shadow-sm max-w-[70%]"
                    style={{ backgroundColor: 'var(--app-bubble-out)' }}
                  >
                    Looks awesome!
                  </div>
                </div>

                {/* Chat Colors */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-semibold text-slate-700">Chat Color</h3>
                    <button
                      type="button"
                      onClick={() => handleUpdateChatBg({ mode: 'default' })}
                      className={`text-xs font-medium px-2.5 py-1 rounded-lg transition-colors ${
                        currentChatBg.mode === 'default'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Default Glass
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2.5">
                    {CHAT_COLOR_SWATCHES.map((swatch) => {
                      const active =
                        currentChatBg.mode === 'color' &&
                        currentChatBg.color?.toLowerCase() === swatch.value.toLowerCase();
                      return (
                        <button
                          key={swatch.name}
                          type="button"
                          onClick={() =>
                            handleUpdateChatBg({
                              mode: 'color',
                              color: swatch.value,
                              dim: false,
                            })
                          }
                          className={`min-h-[44px] rounded-xl border-2 flex items-center justify-center transition-transform ${
                            active ? 'border-slate-900 scale-[1.03]' : 'border-slate-200'
                          }`}
                          style={{ backgroundColor: swatch.value }}
                          title={swatch.name}
                        >
                          {active && (
                            <span className="w-5 h-5 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow">
                              <Check size={12} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <input
                      type="color"
                      value={currentChatBg.mode === 'color' && currentChatBg.color ? currentChatBg.color : '#e8f5e9'}
                      onChange={(e) =>
                        handleUpdateChatBg({
                          mode: 'color',
                          color: e.target.value,
                          dim: false,
                        })
                      }
                      className="w-11 h-10 rounded-xl border border-slate-200 cursor-pointer p-1 bg-white"
                      aria-label="Custom chat background color"
                    />
                    <span className="text-xs text-slate-600">Pick custom chat color</span>
                  </div>
                </div>

                {/* Chat Picture */}
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <h3 className="text-xs font-semibold text-slate-700">Chat Picture Wallpaper</h3>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleWallpaperUpload}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Upload size={16} />
                      <span>{currentChatBg.mode === 'image' ? 'Change Picture' : 'Choose Picture'}</span>
                    </button>
                    {currentChatBg.mode === 'image' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateChatBg({ mode: 'default' })}
                        className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-medium whitespace-nowrap"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {currentChatBg.mode === 'image' && (
                    <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                      <div className="flex items-center gap-2">
                        <ImageIcon size={16} className="text-slate-600" />
                        <span className="text-xs font-medium text-slate-700">Dim picture for easy reading</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={Boolean(currentChatBg.dim)}
                        onChange={(e) =>
                          handleUpdateChatBg({
                            ...currentChatBg,
                            dim: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-slate-900"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={resetAllThemes}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw size={14} />
              <span>Reset All</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-wa-green hover:bg-wa-teal text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
