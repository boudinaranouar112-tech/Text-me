import { useEffect, useRef } from 'react';
import { subscribeToChats } from '../services/chatService';
import { auth } from '../lib/firebase';
import { Chat } from '../types';

interface NotificationManagerProps {
  activeChatId: string | null;
  user: any;
}

export function NotificationManager({ activeChatId, user }: NotificationManagerProps) {
  const lastUpdateRef = useRef<Record<string, number>>({});
  const isInitialLoad = useRef(true);

  useEffect(() => {
    // Request permission on mount
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = subscribeToChats((chats: Chat[]) => {
      if (isInitialLoad.current) {
        // Just populate the initial set
        chats.forEach(chat => {
          if (chat.updatedAt) {
            lastUpdateRef.current[chat.id] = chat.updatedAt.toMillis();
          }
        });
        isInitialLoad.current = false;
        return;
      }

      chats.forEach(chat => {
        const lastUpdate = lastUpdateRef.current[chat.id] || 0;
        const currentUpdate = chat.updatedAt?.toMillis() || 0;

        if (currentUpdate > lastUpdate) {
          // Message seen!
          lastUpdateRef.current[chat.id] = currentUpdate;

          // Check if we should notify
          const lastMsg = chat.lastMessage;
          if (lastMsg && lastMsg.senderId !== user.uid && chat.id !== activeChatId) {
            showNotification(chat);
          }
        }
      });
    });

    return unsubscribe;
  }, [activeChatId, user]);

  const showNotification = (chat: Chat) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      const title = chat.type === 'ai' ? 'Gemini AI' : 'New Message';
      const body = chat.lastMessage?.text || 'Sent an attachment';

      const n = new Notification(title, {
        body,
        icon: '/vite.svg', // Fallback icon
      });

      n.onclick = (e) => {
        e.preventDefault();
        window.focus();
      };

      // Play sound
      const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2354/2354-preview.mp3');
      audio.play().catch(() => {}); // Browser might block auto-play
    }
  };

  return null; // Invisible component
}
