import { Phone, Video, User, Users, Palette, Info } from 'lucide-react';
import { useEffect, useState, useRef, useCallback } from 'react';
import { MessageBubble } from './MessageBubble';
import { ChatInput } from './ChatInput';
import { subscribeToMessages, sendMessage, deleteMessage, editMessage, subscribeToUserStickers, saveUserSticker, deleteUserSticker, getUsersByIds } from '../services/chatService';
import { getAIResponse } from '../services/geminiService';
import { Message, Chat, Sticker, User as UserProfile } from '../types';
import { auth, db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { useCall } from './CallManager';
import { StickerMakerModal } from './StickerMakerModal';
import { GroupInfoModal } from './GroupInfoModal';
import { useThemeSettings } from '../context/ThemeContext';

interface ChatWindowProps {
  chatId: string | null;
  onBack?: () => void;
  onOpenThemeSettings: (tab?: 'app' | 'chat') => void;
}

export function ChatWindow({ chatId, onBack, onOpenThemeSettings }: ChatWindowProps) {
  const { initiateCall } = useCall();
  const { getChatBackground } = useThemeSettings();
  const [messages, setMessages] = useState<Message[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [otherUserStatus, setOtherUserStatus] = useState<string | null>(null);
  const [otherUserName, setOtherUserName] = useState<string | null>(null);
  const [otherUserId, setOtherUserId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [isStickerMakerOpen, setIsStickerMakerOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [groupMembers, setGroupMembers] = useState<Record<string, UserProfile>>({});
  const [currentUserPhoto, setCurrentUserPhoto] = useState<string | null>(auth.currentUser?.photoURL || null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const unsubStickers = subscribeToUserStickers((data) => {
      setStickers(data);
    });
    const unsubSelf = onSnapshot(doc(db, 'users', uid), (snap) => {
      if (snap.exists()) {
        setCurrentUserPhoto(snap.data().photoURL || auth.currentUser?.photoURL || null);
      }
    }, (error) => {
      console.error('Error loading user photo:', error);
    });
    return () => {
      unsubStickers();
      unsubSelf();
    };
  }, []);

  useEffect(() => {
    setAiError(null);
    if (!chatId) {
      setChat(null);
      setMessages([]);
      setOtherUserStatus(null);
      setOtherUserName(null);
      return;
    }

    const unsubChat = onSnapshot(doc(db, 'chats', chatId), (docSnap) => {
      if (docSnap.exists()) {
        const chatData = docSnap.data() as Chat;
        setChat({ id: docSnap.id, ...chatData });

        // If it's an individual chat, we can find the other user's name/status
        // But let's avoid nested listeners here for clarity and performance
        // We'll use a separate effect for the user listener if needed
      }
    }, (error) => {
      console.error("Error listening to chat:", error);
    });

    const unsubMessages = subscribeToMessages(chatId, (data) => {
      setMessages(data);
    });

    return () => {
      unsubChat();
      unsubMessages();
    };
  }, [chatId]);

  const loadGroupMembers = useCallback(async (participants: string[]) => {
    const map = await getUsersByIds(participants);
    setGroupMembers(map);
  }, []);

  // Separate effect for other user's info or group members
  useEffect(() => {
    if (!chat) {
      setOtherUserStatus(null);
      setOtherUserName(null);
      setOtherUserId(null);
      setGroupMembers({});
      return;
    }

    if (chat.type === 'group') {
      setOtherUserStatus(null);
      setOtherUserName(null);
      setOtherUserId(null);
      loadGroupMembers(chat.participants || []);
      return;
    }

    if (chat.type !== 'individual') {
      setOtherUserStatus(null);
      setOtherUserName(null);
      setOtherUserId(null);
      return;
    }

    const otherId = chat.participants.find(id => id !== auth.currentUser?.uid);
    if (!otherId) return;
    setOtherUserId(otherId);

    const unsubUser = onSnapshot(doc(db, 'users', otherId), (userSnap) => {
      if (userSnap.exists()) {
        setOtherUserStatus(userSnap.data().status);
        setOtherUserName(userSnap.data().name);
      }
    }, (error) => {
      console.error("Error listening to user status:", error);
    });

    return () => unsubUser();
  }, [chat?.id, chat?.type, chat?.participants?.join(','), loadGroupMembers]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (text: string) => {
    if (!chatId || !chat) return;
    
    await sendMessage(chatId, text);

    // Only trigger AI if the chat type is 'ai'
    if (chat.type === 'ai') {
      setAiError(null);
      setIsTyping(true);

      const history = messages
        .filter((m) => m.type === 'text' && m.text)
        .map((m) => ({
          role: (m.senderId === auth.currentUser?.uid ? 'user' : 'model') as 'user' | 'model',
          parts: [{ text: m.text }],
        }));

      try {
        const aiResponse = await getAIResponse(text, history);
        await sendMessage(chatId, aiResponse, 'text', 'ai');
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unable to get a response from Gemini right now.';
        setAiError(msg);
      } finally {
        setIsTyping(false);
      }
    }
  };

  const handleSendAudio = async (audioData: string) => {
    if (!chatId || !chat) return;
    try {
      await sendMessage(chatId, 'Voice message', 'audio', undefined, audioData);
    } catch (error) {
      console.error(error);
      alert("Failed to send voice message.");
    }
  };

  const handleSendImage = async (imageData: string) => {
    if (!chatId || !chat) return;
    try {
      await sendMessage(chatId, 'Photo', 'image', undefined, undefined, imageData);
    } catch (error) {
      console.error(error);
      alert("Failed to send photo. Please try a smaller image.");
    }
  };

  const handleSendFile = async (fileData: string, fileName: string, fileSize: number) => {
    if (!chatId || !chat) return;
    try {
      await sendMessage(chatId, 'File', 'file', undefined, undefined, undefined, fileData, fileName, fileSize);
    } catch (error) {
      console.error(error);
      alert("Failed to send file.");
    }
  };

  const handleSendVideo = async (videoData: string) => {
    if (!chatId || !chat) return;
    try {
      await sendMessage(chatId, 'Video', 'video', undefined, undefined, undefined, undefined, undefined, undefined, videoData);
    } catch (error) {
      console.error(error);
      alert("Failed to send video. Please try a smaller file.");
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!chatId) return;
    await deleteMessage(chatId, messageId);
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    if (!chatId) return;
    await editMessage(chatId, messageId, newText);
  };

  const handleSendSticker = async (stickerData: string) => {
    if (!chatId || !chat) return;
    try {
      await sendMessage(chatId, 'Sticker', 'sticker', undefined, undefined, undefined, undefined, undefined, undefined, undefined, stickerData);
    } catch (error) {
      console.error(error);
    }
  };

  const handleSaveSticker = async (stickerData: string, label?: string) => {
    await saveUserSticker(stickerData, label);
  };

  const handleSaveAndSendSticker = async (stickerData: string, label?: string) => {
    await saveUserSticker(stickerData, label);
    await handleSendSticker(stickerData);
  };

  const handleDeleteSticker = async (stickerId: string) => {
    await deleteUserSticker(stickerId);
  };

  if (!chatId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-transparent border-l border-white/10 relative z-0">
        <div className="absolute inset-0 chat-bg opacity-[0.05] pointer-events-none"></div>
        <div className="text-center max-w-sm px-6 relative z-10">
          <div className="w-24 h-24 bg-white/20 backdrop-blur-md rounded-full mx-auto mb-6 flex items-center justify-center text-white border border-white/30 shadow-xl">
             <Video size={48} />
          </div>
          <h2 className="text-2xl font-bold text-white mb-4">Text Me</h2>
          <p className="text-sm text-white/70">Find friends by email to start chatting, or talk to Gemini AI Assistant.</p>
        </div>
      </div>
    );
  }

  const isAi = chat?.type === 'ai';
  const isGroup = chat?.type === 'group';
  const chatName = isGroup
    ? (chat?.name || 'Group Chat')
    : isAi
    ? 'Gemini AI Assistant'
    : (otherUserName || 'Individual Chat');
  const displayStatus = isGroup
    ? `${chat?.participants?.length || 1} members`
    : isTyping
    ? 'typing...'
    : isAi
    ? 'online'
    : (otherUserStatus || 'offline');

  const chatBg = getChatBackground(chatId);
  const bgStyle: React.CSSProperties =
    chatBg.mode === 'color' && chatBg.color
      ? { backgroundColor: chatBg.color }
      : chatBg.mode === 'image' && chatBg.image
      ? {
          backgroundImage: `url(${chatBg.image})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : {};

  return (
    <div
      className={`flex-1 flex flex-col h-full relative overflow-hidden ${
        chatBg.mode === 'default' ? 'frosted-main' : ''
      }`}
      style={bgStyle}
    >
      {/* Background Pattern or Dim Scrim */}
      {chatBg.mode === 'default' ? (
        <div className="absolute inset-0 chat-bg opacity-[0.08] pointer-events-none"></div>
      ) : (
        chatBg.dim && <div className="absolute inset-0 bg-black/25 pointer-events-none"></div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between h-16 p-3 frosted-header z-10 shrink-0">
        <div
          className={`flex items-center min-w-0 ${isGroup ? 'cursor-pointer' : ''}`}
          onClick={() => isGroup && setIsGroupInfoOpen(true)}
        >
          {onBack && (
            <button 
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onBack();
              }}
              className="md:hidden mr-2 p-1 hover:bg-white/20 rounded-full text-slate-700"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {isAi ? (
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-wa-green to-wa-blue flex items-center justify-center text-white overflow-hidden mr-3 shadow-md border border-white/50 font-bold shrink-0">
              G
            </div>
          ) : isGroup ? (
            <div className="w-10 h-10 rounded-full bg-wa-teal flex items-center justify-center text-white overflow-hidden mr-3 shadow-md border border-white/50 shrink-0">
              {chat?.photoURL ? (
                <img src={chat.photoURL} alt={chatName} className="w-full h-full object-cover" />
              ) : (
                <Users size={20} />
              )}
            </div>
          ) : (
            <div className="relative mr-3 shrink-0">
              <div className="w-10 h-10 rounded-full bg-slate-400 flex items-center justify-center text-white overflow-hidden shadow-md border border-white/50">
                <User size={20} />
              </div>
              {otherUserStatus === 'online' && (
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-wa-green border-2 border-white rounded-full"></div>
              )}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-bold text-slate-800 leading-none truncate">{chatName}</h3>
            <p className={`text-[11px] font-semibold mt-0.5 ${displayStatus === 'online' || displayStatus === 'typing...' ? 'text-emerald-700' : 'text-slate-600'}`}>
              {displayStatus}
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-3 md:space-x-5 text-slate-700 pr-1 shrink-0">
          {!isAi && !isGroup && (
            <>
              <button 
                type="button"
                onClick={() => otherUserId && initiateCall(otherUserId, 'video')} 
                className="hover:text-slate-900 transition-colors p-1.5"
                title="Video Call"
              >
                <Video size={20} />
              </button>
              <button 
                type="button"
                onClick={() => otherUserId && initiateCall(otherUserId, 'audio')} 
                className="hover:text-slate-900 transition-colors p-1.5"
                title="Voice Call"
              >
                <Phone size={20} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onOpenThemeSettings('chat')}
            className="hover:text-slate-900 transition-colors p-1.5"
            title="Change Chat Color or Picture"
          >
            <Palette size={20} />
          </button>
          {isGroup && (
            <button
              type="button"
              onClick={() => setIsGroupInfoOpen(true)}
              className="hover:text-slate-900 transition-colors p-1.5"
              title="Group Info & Members"
            >
              <Info size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 md:px-14 flex flex-col relative z-0 space-y-4">
        <div className="self-center bg-white/55 shadow-sm px-3 py-1 rounded-full text-[10px] uppercase font-bold text-slate-700 tracking-widest backdrop-blur-sm border border-white/30 mb-4">
          TODAY
        </div>
        
        {messages.map(msg => {
          const isMine = msg.senderId === auth.currentUser?.uid;
          const senderName =
            isGroup && !isMine && msg.type !== 'system'
              ? groupMembers[msg.senderId]?.name || 'Member'
              : undefined;
          return (
            <MessageBubble 
              key={msg.id}
              id={msg.id}
              text={msg.text} 
              time={msg.timestamp ? msg.timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '...'} 
              isMine={isMine}
              isAi={msg.senderId === 'ai'}
              type={msg.type}
              audioURL={msg.audioURL}
              imageURL={msg.imageURL}
              stickerURL={msg.stickerURL}
              videoURL={msg.videoURL}
              fileURL={msg.fileURL}
              fileName={msg.fileName}
              fileSize={msg.fileSize}
              isEdited={msg.isEdited}
              isPending={msg.isPending}
              senderName={senderName}
              onDelete={handleDeleteMessage}
              onEdit={handleEditMessage}
              onSaveSticker={handleSaveSticker}
            />
          );
        })}
        
        {isTyping && (
          <div className="self-start bg-white/40 backdrop-blur-sm rounded-full px-4 py-2 flex items-center gap-1 border border-white/20">
             <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></div>
             <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.2s]"></div>
             <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.4s]"></div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {aiError && (
        <div className="mx-4 mb-2 px-4 py-2.5 rounded-xl bg-red-50/95 border border-red-200 text-red-700 text-xs flex items-center justify-between gap-3 z-10 shadow-sm">
          <span>{aiError}</span>
          <button
            type="button"
            onClick={() => setAiError(null)}
            className="font-semibold text-red-800 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Input Area */}
      <ChatInput 
        onSendMessage={handleSendMessage} 
        onSendAudio={handleSendAudio} 
        onSendImage={handleSendImage} 
        onSendFile={handleSendFile}
        onSendVideo={handleSendVideo}
        onSendSticker={handleSendSticker}
        onOpenStickerMaker={() => setIsStickerMakerOpen(true)}
        onDeleteSticker={handleDeleteSticker}
        stickers={stickers}
      />

      <StickerMakerModal
        isOpen={isStickerMakerOpen}
        onClose={() => setIsStickerMakerOpen(false)}
        onSaveSticker={handleSaveSticker}
        onSaveAndSendSticker={handleSaveAndSendSticker}
        profilePhotoUrl={currentUserPhoto}
      />

      {isGroup && chat && (
        <GroupInfoModal
          isOpen={isGroupInfoOpen}
          onClose={() => setIsGroupInfoOpen(false)}
          chat={chat}
          members={groupMembers}
          onMembersChanged={() => loadGroupMembers(chat.participants)}
          onLeftGroup={() => onBack?.()}
        />
      )}
    </div>
  );
}

