import { Trash2, Edit2, X, Check as CheckIcon, Paperclip, Clock, BookmarkPlus, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';

interface MessageBubbleProps {
  id: string;
  text: string;
  time: string;
  isMine?: boolean;
  isAi?: boolean;
  type?: 'text' | 'image' | 'system' | 'audio' | 'file' | 'video' | 'sticker';
  audioURL?: string;
  imageURL?: string;
  stickerURL?: string;
  videoURL?: string;
  fileURL?: string;
  fileName?: string;
  fileSize?: number;
  isEdited?: boolean;
  isPending?: boolean;
  senderName?: string;
  onDelete?: (id: string) => void;
  onEdit?: (id: string, newText: string) => void;
  onSaveSticker?: (stickerURL: string) => Promise<void>;
}

export function MessageBubble({ id, text, time, isMine, isAi, type, audioURL, imageURL, stickerURL, videoURL, fileURL, fileName, fileSize, isEdited, isPending, senderName, onDelete, onEdit, onSaveSticker }: MessageBubbleProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(text);
  const [savedSticker, setSavedSticker] = useState(false);

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete(id);
    }
    setShowConfirm(false);
  };

  const handleSaveEdit = () => {
    if (onEdit && editText.trim() !== '' && editText !== text) {
      onEdit(id, editText);
    }
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setEditText(text);
    setIsEditing(false);
  };

  if (type === 'system') {
    return (
      <div className="self-center my-1 px-3 py-1 rounded-full bg-white/65 backdrop-blur-sm border border-white/40 text-[11px] font-medium text-slate-700 shadow-sm text-center max-w-[85%]">
        {text}
      </div>
    );
  }

  const isSticker = type === 'sticker' && Boolean(stickerURL);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className={`max-w-[70%] mb-1.5 flex flex-col group ${isMine ? 'self-end' : 'self-start'}`}
    >
      <div 
        className={`relative transition-all ${
          isSticker && !showConfirm
            ? 'p-1 bg-transparent'
            : `px-4 py-2.5 rounded-2xl shadow-sm ${isMine ? 'frosted-message-out rounded-br-none' : 'frosted-message-in rounded-bl-none'}`
        }`}
      >
        {senderName && !isMine && !isSticker && (
          <p className="text-[11px] font-bold text-wa-teal mb-0.5 truncate">{senderName}</p>
        )}
        {senderName && !isMine && isSticker && (
          <p className="text-[11px] font-semibold text-white bg-black/35 backdrop-blur-sm px-2 py-0.5 rounded-md mb-1 self-start inline-block">{senderName}</p>
        )}
        {isMine && onDelete && !showConfirm && !isEditing && (
          <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {type === 'text' && onEdit && (
              <button 
                onClick={() => setIsEditing(true)}
                className="p-1 text-slate-400 hover:text-wa-green"
                title="Edit message"
              >
                <Edit2 size={12} />
              </button>
            )}
            <button 
              onClick={() => setShowConfirm(true)}
              className="p-1 text-slate-400 hover:text-red-500"
              title="Delete message"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}

        {isEditing ? (
          <div className="flex flex-col gap-2 py-1 min-w-[200px]">
            <textarea 
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full bg-white/50 border border-wa-green rounded p-2 text-sm outline-none resize-none text-slate-800"
              rows={2}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button 
                onClick={handleCancelEdit}
                className="p-1.5 bg-slate-100 rounded-full text-slate-600 hover:bg-slate-200"
                title="Cancel"
              >
                <X size={14} />
              </button>
              <button 
                onClick={handleSaveEdit}
                className="p-1.5 bg-wa-green rounded-full text-white hover:opacity-90"
                title="Save changes"
              >
                <CheckIcon size={14} />
              </button>
            </div>
          </div>
        ) : showConfirm ? (
          <div className="flex flex-col gap-2 py-1">
            <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Delete message?</p>
            <div className="flex gap-2">
              <button 
                onClick={handleDelete}
                className="text-[10px] px-2 py-1 bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
              >
                Delete
              </button>
              <button 
                onClick={() => setShowConfirm(false)}
                className="text-[10px] px-2 py-1 bg-slate-200 text-slate-700 rounded hover:bg-slate-300 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            {type === 'audio' && audioURL ? (
              <div className="flex flex-col gap-2 min-w-[200px]">
                <audio controls className="w-full h-8 opacity-70">
                  <source src={audioURL} type="audio/webm" />
                  Your browser does not support the audio element.
                </audio>
                <p className="text-[10px] text-slate-500 italic">Voice message</p>
              </div>
            ) : type === 'image' && imageURL ? (
              <div className="flex flex-col gap-1 max-w-[300px]">
                 <img 
                   src={imageURL} 
                   alt="Sent photo" 
                   className="rounded-lg max-h-[400px] w-full object-cover cursor-pointer hover:opacity-90 transition-opacity" 
                   referrerPolicy="no-referrer"
                   onClick={() => window.open(imageURL, '_blank')}
                 />
                 {text && text !== 'Photo' && <p className="text-sm text-slate-800 mt-1">{text}</p>}
              </div>
            ) : type === 'file' && fileURL ? (
              <div className="flex items-center gap-3 py-1 min-w-[180px]">
                <div className="w-10 h-10 rounded bg-white/30 flex items-center justify-center text-slate-600">
                  <Paperclip size={20} />
                </div>
                <div className="flex-1 overflow-hidden">
                  <p className="text-sm font-medium text-slate-800 truncate" title={fileName}>{fileName || 'File'}</p>
                  <p className="text-[10px] text-slate-500 uppercase">{formatFileSize(fileSize)}</p>
                </div>
                <a 
                  href={fileURL} 
                  download={fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 hover:bg-white/40 rounded-full transition-colors text-wa-green"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                </a>
              </div>
            ) : type === 'video' && videoURL ? (
              <div className="flex flex-col gap-1 max-w-[300px]">
                <video 
                  src={videoURL} 
                  controls 
                  className="rounded-lg max-h-[400px] w-full"
                />
              </div>
            ) : type === 'sticker' && stickerURL ? (
              <div className="relative flex flex-col items-end">
                <img
                  src={stickerURL}
                  alt="Sticker"
                  className="w-36 h-36 sm:w-40 sm:h-40 object-contain drop-shadow-md select-none"
                  referrerPolicy="no-referrer"
                />
                {!isMine && onSaveSticker && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (savedSticker) return;
                      await onSaveSticker(stickerURL);
                      setSavedSticker(true);
                    }}
                    className="mt-1 px-2.5 py-1 rounded-lg bg-white/85 hover:bg-white text-slate-700 text-[11px] font-medium shadow-sm border border-white/60 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center gap-1"
                    title="Save to My Stickers"
                  >
                    {savedSticker ? <Check size={12} className="text-emerald-600" /> : <BookmarkPlus size={12} />}
                    <span>{savedSticker ? 'Saved' : 'Save Sticker'}</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="whitespace-pre-wrap break-words pr-12 text-sm text-slate-800">{text}</p>
            )}
            
            <div className={`flex items-center justify-end gap-1 mt-1 ${isSticker ? 'px-2 py-0.5 rounded-md bg-black/30 backdrop-blur-sm self-end' : ''}`}>
              {isEdited && <span className={`text-[9px] italic mr-1 ${isSticker ? 'text-white/80' : 'text-slate-400'}`}>edited</span>}
              <span className={`text-[9px] ${isSticker ? 'text-white' : 'text-slate-500'}`}>{time}</span>
              {isMine && (
                isPending ? (
                  <Clock size={10} className={isSticker ? 'text-white/80' : 'text-slate-400'} />
                ) : (
                  <svg className={`w-3 h-3 ${isSticker ? 'text-sky-300' : 'text-blue-500'}`} fill="currentColor" viewBox="0 0 24 24"><path d="M20.285 2l-11.285 11.567-5.286-5.011-3.714 3.716 9 8.728 15-15.285z"/></svg>
                )
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
