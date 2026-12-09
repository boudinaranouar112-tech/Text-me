import { User, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';

interface ChatListItemProps {
  name: string;
  message: string;
  time: string;
  unread?: number;
  isAi?: boolean;
  isGroup?: boolean;
  groupPhotoURL?: string;
  isActive?: boolean;
  participantId?: string;
  onClick?: () => void;
}

export function ChatListItem({ name: propName, message, time, unread, isAi, isGroup, groupPhotoURL, isActive, participantId, onClick }: ChatListItemProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>(propName);
  const [photoURL, setPhotoURL] = useState<string | null>(groupPhotoURL || null);

  useEffect(() => {
    setDisplayName(propName);
  }, [propName]);

  useEffect(() => {
    if (isGroup) {
      setPhotoURL(groupPhotoURL || null);
    }
  }, [isGroup, groupPhotoURL]);

  useEffect(() => {
    if (!participantId || isAi || isGroup) return;

    const unsub = onSnapshot(doc(db, 'users', participantId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setStatus(data.status);
        if (data.name) setDisplayName(data.name);
        if (data.photoURL) setPhotoURL(data.photoURL);
      }
    });

    return unsub;
  }, [participantId, isAi, isGroup]);

  return (
    <div 
      onClick={onClick}
      className={`flex items-center gap-3 p-4 mx-2 rounded-2xl transition-all cursor-pointer border-2 border-transparent hover:bg-white/30 ${
        isActive ? 'bg-white/50 backdrop-blur-sm shadow-sm border-white/40 border-l-wa-green' : ''
      }`}
    >
      {/* Avatar */}
      <div className="relative shrink-0">
        <div className={`w-12 h-12 rounded-full flex items-center justify-center overflow-hidden border-2 border-white/50 ${isAi ? 'bg-wa-blue text-white' : isGroup ? 'bg-wa-teal text-white' : 'bg-slate-300'}`}>
          {photoURL ? (
            <img src={photoURL} alt={displayName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            isAi ? <span className="font-bold">G</span> : isGroup ? <Users size={22} className="text-white" /> : <User size={24} className="text-white" />
          )}
        </div>
        {status === 'online' && !isAi && !isGroup && (
          <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-wa-green border-2 border-white rounded-full"></div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex justify-between items-baseline mb-0.5">
          <h3 className={`font-semibold truncate ${isActive ? 'text-slate-900' : 'text-slate-800'}`}>{displayName}</h3>
          <span className={`text-[10px] font-medium ${isActive ? 'text-emerald-600' : 'text-slate-500'}`}>
            {time}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <p className={`text-xs truncate mr-2 ${isActive ? 'text-emerald-700 italic' : 'text-slate-600'}`}>
            {message}
          </p>
          {unread ? (
            <div className="bg-wa-green text-white text-[10px] rounded-full px-1.5 py-0.5 min-w-[20px] text-center font-bold">
              {unread}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
