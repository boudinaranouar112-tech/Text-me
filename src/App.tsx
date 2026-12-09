import { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatWindow } from './components/ChatWindow';
import { NotificationManager } from './components/NotificationManager';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CallProvider } from './components/CallManager';
import { ThemeProvider } from './context/ThemeContext';
import { ThemeSettingsModal } from './components/ThemeSettingsModal';
import { auth, db } from './lib/firebase';
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import { createAIChat, updateUserStatus } from './services/chatService';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const signingInRef = useRef(false);
  const [themeModal, setThemeModal] = useState<{ open: boolean; tab: 'app' | 'chat' }>({
    open: false,
    tab: 'app',
  });
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);

  const openThemeSettings = (tab: 'app' | 'chat' = 'app') => {
    setThemeModal({ open: true, tab });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        updateUserStatus('online');
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;

    const handleVisibilityChange = () => {
      updateUserStatus(document.visibilityState === 'visible' ? 'online' : 'offline');
    };

    const handleBeforeUnload = () => {
      updateUserStatus('offline');
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [user]);

  const handleJoin = async () => {
    if (signingInRef.current) return;
    signingInRef.current = true;
    setIsSigningIn(true);
    setAuthError(null);

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      
      if (result.user) {
        setLoading(true);
        
        // Save user profile to Firestore
        await setDoc(doc(db, 'users', result.user.uid), {
          id: result.user.uid,
          name: result.user.displayName || 'Anonymous',
          email: result.user.email?.toLowerCase() || '',
          photoURL: result.user.photoURL || '',
          status: 'Available',
          lastSeen: serverTimestamp()
        }, { merge: true });

        const id = await createAIChat();
        if (id) setActiveChatId(id);
      }
    } catch (err: any) {
      const code = err?.code;
      if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
        // User dismissed the popup or a superseded popup request occurred; allow clean retry
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Please allow popups and try again.');
        return;
      }
      if (code === 'auth/admin-restricted-operation') {
        setAuthError('Google Sign-In is not enabled. Please ensure Google Login is enabled in Firebase Authentication.');
        return;
      }
      console.error("Auth Error:", err);
      setAuthError('Unable to sign in right now. Please try again.');
    } finally {
      signingInRef.current = false;
      setIsSigningIn(false);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <ThemeProvider>
        <div className="flex items-center justify-center h-screen bg-wa-bg">
          <div className="text-wa-teal font-bold animate-pulse text-xl">Text Me</div>
        </div>
      </ThemeProvider>
    );
  }

  if (!user) {
    return (
      <ThemeProvider>
        <div className="flex flex-col items-center justify-center h-screen bg-wa-bg px-4">
          <div className="bg-white p-8 rounded-xl shadow-xl w-full max-w-md text-center">
            <div className="w-20 h-20 bg-wa-green rounded-full mx-auto mb-6 flex items-center justify-center shadow-lg">
               <span className="text-white text-3xl font-bold">T</span>
            </div>
            <h1 className="text-2xl font-bold mb-2">Text Me</h1>
            <p className="text-gray-500 mb-6">Simple, reliable, private messaging and calling, available all over the world.</p>
            {authError && (
              <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 text-left">
                {authError}
              </div>
            )}
            <button 
              type="button"
              onClick={handleJoin}
              disabled={isSigningIn}
              className="w-full bg-wa-green hover:bg-wa-teal disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-lg transition-colors shadow-md cursor-pointer"
            >
              {isSigningIn ? 'Signing in...' : 'Agree and Continue'}
            </button>
          </div>
        </div>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <CallProvider>
        <OfflineIndicator />
        <div className="flex h-[100dvh] w-full overflow-hidden relative font-sans text-slate-800 p-[env(safe-area-inset-top)_env(safe-area-inset-right)_env(safe-area-inset-bottom)_env(safe-area-inset-left)]">
          <NotificationManager activeChatId={activeChatId} user={user} />
          {/* Main Container */}
          <div className="flex flex-1 max-w-[1600px] h-full md:h-[95vh] md:m-auto relative z-10 overflow-hidden md:rounded-2xl border border-white/20 shadow-2xl">
            {/* Vertical Rail */}
            <nav className="hidden md:flex w-[64px] h-full flex-col items-center py-4 bg-white/20 backdrop-blur-xl border-r border-white/10 shrink-0">
              <div className="mb-8">
                <div className="w-10 h-10 rounded-full bg-white/30 flex items-center justify-center border border-white/40">
                  <span className="text-white font-bold">T</span>
                </div>
              </div>
              <div className="flex flex-col gap-6 flex-1">
                 <button
                   type="button"
                   onClick={() => setActiveChatId(null)}
                   className="p-2 bg-white/30 rounded-lg shadow-sm text-white hover:bg-white/40 transition-colors"
                   title="Chats"
                 >
                   <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z"/></svg>
                 </button>
                 <button
                   type="button"
                   onClick={() => setIsCreateGroupOpen(true)}
                   className="p-2 text-white/75 hover:text-white hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                   title="Create Group"
                 >
                   <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/></svg>
                 </button>
              </div>
              <button
                type="button"
                onClick={() => openThemeSettings('app')}
                className="p-2 text-white/75 hover:text-white hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
                title="App Colors & Chat Wallpaper"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              </button>
            </nav>
    
            <div className={`${activeChatId ? 'hidden md:flex' : 'flex'} w-full md:w-[350px] shrink-0 h-full`}>
              <Sidebar
                onSelectChat={setActiveChatId}
                activeChatId={activeChatId}
                onOpenThemeSettings={openThemeSettings}
                isCreateGroupOpen={isCreateGroupOpen}
                setIsCreateGroupOpen={setIsCreateGroupOpen}
              />
            </div>
            <div className={`${activeChatId ? 'flex' : 'hidden md:flex'} flex-1 h-full`}>
              <ChatWindow
                key={activeChatId || 'empty'}
                chatId={activeChatId}
                onBack={() => setActiveChatId(null)}
                onOpenThemeSettings={openThemeSettings}
              />
            </div>
          </div>
        </div>

        <ThemeSettingsModal
          isOpen={themeModal.open}
          onClose={() => setThemeModal((prev) => ({ ...prev, open: false }))}
          activeChatId={activeChatId}
          initialTab={themeModal.tab}
        />
      </CallProvider>
    </ThemeProvider>
  );
}

