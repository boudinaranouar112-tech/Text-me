import { Plus, LogOut, Camera, User as UserIcon, Users, Palette } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, useRef } from 'react';
import { ChatListItem } from './ChatListItem';
import { searchUsersByEmail, startIndividualChat, subscribeToChats, updateUserProfile } from '../services/chatService';
import { Chat, User } from '../types';
import { auth, db } from '../lib/firebase';
import { signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { CreateGroupModal } from './CreateGroupModal';

interface SidebarProps {
  onSelectChat: (id: string) => void;
  activeChatId: string | null;
  onOpenThemeSettings: (tab?: 'app' | 'chat') => void;
  isCreateGroupOpen: boolean;
  setIsCreateGroupOpen: (open: boolean) => void;
}

export function Sidebar({ onSelectChat, activeChatId, onOpenThemeSettings, isCreateGroupOpen, setIsCreateGroupOpen }: SidebarProps) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [searchEmail, setSearchEmail] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<User | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = subscribeToChats((data) => {
      setChats(data);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      if (snapshot.exists()) {
        setCurrentUserProfile({ id: snapshot.id, ...snapshot.data() } as User);
      }
    });

    return unsubscribe;
  }, []);

  const handleLogout = () => {
    signOut(auth);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && currentUserProfile) {
      if (file.size > 1 * 1024 * 1024) {
        alert("File size too large. Please select an image under 1MB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        await updateUserProfile(currentUserProfile.id, { photoURL: base64data });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchEmail.trim()) return;
    setSearchError(null);

    try {
      setIsSearching(true);
      const userToChat = await searchUsersByEmail(searchEmail);
      if (userToChat) {
        if (userToChat.id === auth.currentUser?.uid) {
          setSearchError("You cannot chat with yourself.");
          return;
        }
        const chatId = await startIndividualChat(userToChat.id);
        if (chatId) {
          onSelectChat(chatId);
          setSearchEmail('');
        }
      } else {
        setSearchError("User not found with that email.");
      }
    } catch (err) {
      console.error(err);
      setSearchError("An error occurred during search.");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="flex flex-col h-full frosted-sidebar w-full md:w-[350px] shrink-0">
      {/* Profile Header */}
      <div className="p-5 flex items-center gap-4 border-b border-white/10 shrink-0">
        <div 
          className="relative group cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="w-12 h-12 rounded-full overflow-hidden bg-white/20 flex items-center justify-center border border-white/40 group-hover:opacity-80 transition-opacity">
            {currentUserProfile?.photoURL ? (
              <img src={currentUserProfile.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <UserIcon size={24} className="text-white/60" />
            )}
          </div>
          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/20 rounded-full transition-opacity">
            <Camera size={16} className="text-white" />
          </div>
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept="image/*" 
            className="hidden" 
          />
        </div>
        <div className="flex-1 overflow-hidden">
          <h2 className="text-sm font-semibold text-slate-800 truncate">{currentUserProfile?.name || 'User'}</h2>
          <p className="text-[10px] text-wa-green font-medium">Online</p>
        </div>
        <button 
          onClick={handleLogout}
          className="p-2 hover:bg-white/30 rounded-full transition-colors text-slate-700"
          title="Log Out"
        >
          <LogOut size={20} />
        </button>
      </div>

      {/* Sidebar Header */}
      <div className="flex items-center justify-between px-5 py-3 shrink-0">
        <h1 className="text-xl font-bold text-slate-800 tracking-tight">Chats</h1>
        <div className="flex items-center space-x-1 text-slate-700">
          <button
            type="button"
            onClick={() => onOpenThemeSettings('app')}
            className="p-2 hover:bg-white/30 rounded-full transition-colors"
            title="Change App & Chat Colors"
          >
            <Palette size={18} />
          </button>
          <button
            type="button"
            onClick={() => setIsCreateGroupOpen(true)}
            className="p-2 hover:bg-white/30 rounded-full transition-colors"
            title="New Group"
          >
            <Users size={18} />
          </button>
        </div>
      </div>

      {/* User Search Bar */}
      <form onSubmit={handleSearch} className="px-4 pb-4 shrink-0">
        <div className="relative flex items-center">
          <input 
            type="text" 
            value={searchEmail}
            onChange={(e) => setSearchEmail(e.target.value)}
            placeholder="Search email to add friend" 
            className="w-full bg-white/30 border border-white/40 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-wa-green transition-all placeholder:text-slate-500"
          />
          <Plus size={18} className={`absolute left-3 text-slate-500 ${isSearching ? 'animate-spin' : ''}`} />
          {searchEmail && (
            <button type="submit" className="absolute right-3 text-wa-teal font-bold text-xs uppercase">
              Add
            </button>
          )}
        </div>
        {searchError && (
          <p className="mt-2 text-[10px] text-red-500 font-medium px-2">{searchError}</p>
        )}
      </form>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto space-y-1">
        {chats.length === 0 && (
          <div className="p-10 text-center text-gray-400 text-sm italic">
            No chats available. Search an email to start.
          </div>
        )}
        {chats.map(chat => {
          const isAi = chat.type === 'ai';
          const isGroup = chat.type === 'group';
          const otherParticipantId = chat.participants.find(id => id !== auth.currentUser?.uid);
          const name = isGroup ? (chat.name || 'Group Chat') : isAi ? 'Gemini AI Assistant' : 'Individual Chat';
          
          return (
            <ChatListItem 
              key={chat.id}
              name={name}
              message={chat.lastMessage?.text || 'No messages yet'}
              time={chat.updatedAt ? chat.updatedAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '...'}
              unread={0}
              isAi={isAi}
              isGroup={isGroup}
              groupPhotoURL={chat.photoURL}
              isActive={activeChatId === chat.id}
              participantId={otherParticipantId}
              onClick={() => onSelectChat(chat.id)}
            />
          );
        })}
      </div>

      {/* New Group Button (FAB) */}
      <motion.button 
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsCreateGroupOpen(true)}
        title="New Group"
        className="absolute bottom-6 right-6 md:right-[calc(100%-380px)] w-12 h-12 bg-wa-green text-white rounded-full shadow-lg flex items-center justify-center z-10"
      >
        <Plus size={24} />
      </motion.button>

      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        existingChats={chats}
        onGroupCreated={(chatId) => onSelectChat(chatId)}
      />
    </div>
  );
}
