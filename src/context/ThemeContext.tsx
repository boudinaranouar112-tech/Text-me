import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface ChatBackground {
  mode: 'default' | 'color' | 'image';
  color?: string;
  image?: string;
  dim?: boolean;
}

export interface AppThemePreset {
  id: string;
  name: string;
  accent: string;
  mid: string;
  dark: string;
  bubbleOut: string;
}

export const APP_THEME_PRESETS: AppThemePreset[] = [
  {
    id: 'emerald',
    name: 'Emerald',
    accent: '#25D366',
    mid: '#128C7E',
    dark: '#075E54',
    bubbleOut: 'rgba(220, 248, 198, 0.85)',
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    accent: '#0EA5E9',
    mid: '#0284C7',
    dark: '#0C4A6E',
    bubbleOut: 'rgba(224, 242, 254, 0.88)',
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    accent: '#8B5CF6',
    mid: '#6D28D9',
    dark: '#3B0764',
    bubbleOut: 'rgba(237, 233, 254, 0.88)',
  },
  {
    id: 'coral',
    name: 'Sunset Coral',
    accent: '#F97316',
    mid: '#EA580C',
    dark: '#7C2D12',
    bubbleOut: 'rgba(255, 237, 213, 0.88)',
  },
  {
    id: 'rose',
    name: 'Rose Berry',
    accent: '#EC4899',
    mid: '#BE185D',
    dark: '#701A45',
    bubbleOut: 'rgba(252, 231, 243, 0.88)',
  },
  {
    id: 'gold',
    name: 'Warm Amber',
    accent: '#D97706',
    mid: '#B45309',
    dark: '#451A03',
    bubbleOut: 'rgba(254, 243, 199, 0.9)',
  },
  {
    id: 'midnight',
    name: 'Midnight Slate',
    accent: '#475569',
    mid: '#334155',
    dark: '#0F172A',
    bubbleOut: 'rgba(226, 232, 240, 0.9)',
  },
];

const STORAGE_KEY = 'textme_theme_settings_v1';

interface StoredThemeState {
  appColor: string;
  defaultChatBg: ChatBackground;
  chatBackgrounds: Record<string, ChatBackground>;
}

const DEFAULT_STATE: StoredThemeState = {
  appColor: '#25D366',
  defaultChatBg: { mode: 'default' },
  chatBackgrounds: {},
};

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function mixColor(r: number, g: number, b: number, target: number, amount: number): string {
  const nr = Math.round(r + (target - r) * amount);
  const ng = Math.round(g + (target - g) * amount);
  const nb = Math.round(b + (target - b) * amount);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

function applyCssVariables(appColor: string) {
  const preset = APP_THEME_PRESETS.find((p) => p.accent.toLowerCase() === appColor.toLowerCase());
  const root = document.documentElement;

  if (preset) {
    root.style.setProperty('--app-accent', preset.accent);
    root.style.setProperty('--app-accent-mid', preset.mid);
    root.style.setProperty('--app-accent-dark', preset.dark);
    root.style.setProperty('--app-bubble-out', preset.bubbleOut);
    root.style.setProperty(
      '--app-bg-gradient',
      `linear-gradient(135deg, ${preset.dark} 0%, ${preset.mid} 40%, ${preset.accent} 100%)`
    );
    return;
  }

  const rgb = hexToRgb(appColor);
  if (!rgb) return;
  const mid = mixColor(rgb.r, rgb.g, rgb.b, 0, 0.35);
  const dark = mixColor(rgb.r, rgb.g, rgb.b, 0, 0.62);
  // Soft pastel tint of chosen accent color for outgoing bubble so dark text stays crisp
  const br = Math.round(rgb.r + (255 - rgb.r) * 0.8);
  const bg = Math.round(rgb.g + (255 - rgb.g) * 0.8);
  const bb = Math.round(rgb.b + (255 - rgb.b) * 0.8);

  root.style.setProperty('--app-accent', appColor);
  root.style.setProperty('--app-accent-mid', mid);
  root.style.setProperty('--app-accent-dark', dark);
  root.style.setProperty('--app-bubble-out', `rgba(${br}, ${bg}, ${bb}, 0.88)`);
  root.style.setProperty(
    '--app-bg-gradient',
    `linear-gradient(135deg, ${dark} 0%, ${mid} 40%, ${appColor} 100%)`
  );
}

interface ThemeContextValue {
  appColor: string;
  setAppColor: (color: string) => void;
  defaultChatBg: ChatBackground;
  getChatBackground: (chatId: string | null) => ChatBackground;
  setChatBackground: (bg: ChatBackground, chatId?: string | null) => void;
  resetAllThemes: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoredThemeState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          appColor: parsed.appColor || DEFAULT_STATE.appColor,
          defaultChatBg: parsed.defaultChatBg || DEFAULT_STATE.defaultChatBg,
          chatBackgrounds: parsed.chatBackgrounds || {},
        };
      }
    } catch {
      // Ignore invalid localStorage
    }
    return DEFAULT_STATE;
  });

  useEffect(() => {
    applyCssVariables(state.appColor);
  }, [state.appColor]);

  const persistState = useCallback((next: StoredThemeState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('Could not persist theme settings:', err);
    }
  }, []);

  const setAppColor = useCallback(
    (color: string) => {
      setState((prev) => {
        const next = { ...prev, appColor: color };
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const getChatBackground = useCallback(
    (chatId: string | null): ChatBackground => {
      if (chatId && state.chatBackgrounds[chatId]) {
        return state.chatBackgrounds[chatId];
      }
      return state.defaultChatBg;
    },
    [state.chatBackgrounds, state.defaultChatBg]
  );

  const setChatBackground = useCallback(
    (bg: ChatBackground, chatId?: string | null) => {
      setState((prev) => {
        let next: StoredThemeState;
        if (chatId) {
          const updatedMap = { ...prev.chatBackgrounds };
          if (bg.mode === 'default') {
            delete updatedMap[chatId];
          } else {
            updatedMap[chatId] = bg;
          }
          next = { ...prev, chatBackgrounds: updatedMap };
        } else {
          next = { ...prev, defaultChatBg: bg };
        }
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const resetAllThemes = useCallback(() => {
    setState(DEFAULT_STATE);
    persistState(DEFAULT_STATE);
  }, [persistState]);

  return (
    <ThemeContext.Provider
      value={{
        appColor: state.appColor,
        setAppColor,
        defaultChatBg: state.defaultChatBg,
        getChatBackground,
        setChatBackground,
        resetAllThemes,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeSettings() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeSettings must be used inside ThemeProvider');
  return ctx;
}
