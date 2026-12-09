import { Smile, Paperclip, Mic, Plus, Square, Image as ImageIcon, Video, Sticker as StickerIcon, Trash2 } from 'lucide-react';
import { useState, FormEvent, useRef, useEffect } from 'react';
import EmojiPicker from 'emoji-picker-react';
import { Sticker } from '../types';

interface ChatInputProps {
  onSendMessage: (text: string) => void;
  onSendAudio: (audioData: string) => void;
  onSendImage: (imageData: string) => void;
  onSendFile: (fileData: string, fileName: string, fileSize: number) => void;
  onSendVideo: (videoData: string) => void;
  onSendSticker: (stickerData: string) => void;
  onOpenStickerMaker: () => void;
  onDeleteSticker: (stickerId: string) => void;
  stickers: Sticker[];
}

export function ChatInput({
  onSendMessage,
  onSendAudio,
  onSendImage,
  onSendFile,
  onSendVideo,
  onSendSticker,
  onOpenStickerMaker,
  onDeleteSticker,
  stickers,
}: ChatInputProps) {
  const [text, setText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showStickerTray, setShowStickerTray] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const emojiPickerRef = useRef<HTMLDivElement>(null);
  const stickerTrayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target as Node)) {
        setShowEmojiPicker(false);
      }
      if (stickerTrayRef.current && !stickerTrayRef.current.contains(event.target as Node)) {
        setShowStickerTray(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        if (chunksRef.current.length > 0) {
          const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = () => {
            const base64data = reader.result as string;
            onSendAudio(base64data);
          };
        }
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err: any) {
      console.error("Error accessing microphone:", err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert("Microphone access was denied. Please click the camera/mic icon in the browser address bar to allow access for this site.");
      } else {
        alert("Could not access microphone. Please ensure no other app is using it and try again.");
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const onEmojiClick = (emojiData: any) => {
    setText(prev => prev + emojiData.emoji);
    setShowEmojiPicker(false);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500 * 1024) {
        alert("Image size too large. Please select an image under 500KB (Firestore limit for direct base64 storage).");
        if (imageInputRef.current) imageInputRef.current.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        onSendImage(reader.result as string);
        if (imageInputRef.current) imageInputRef.current.value = '';
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500 * 1024) {
        alert("File size too large. Please select a file under 500KB.");
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        onSendFile(reader.result as string, file.name, file.size);
        if (fileInputRef.current) fileInputRef.current.value = '';
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500 * 1024) {
        alert("Video size too large. Please select a video under 500KB.");
        if (videoInputRef.current) videoInputRef.current.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        onSendVideo(reader.result as string);
        if (videoInputRef.current) videoInputRef.current.value = '';
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) {
      onSendMessage(text);
      setText('');
      setShowEmojiPicker(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-3 md:p-4 frosted-footer flex items-center gap-2 md:gap-3 relative">
      {showEmojiPicker && (
        <div ref={emojiPickerRef} className="absolute bottom-20 left-3 z-50">
          <EmojiPicker onEmojiClick={onEmojiClick} />
        </div>
      )}

      {showStickerTray && (
        <div
          ref={stickerTrayRef}
          className="absolute bottom-20 left-3 right-3 sm:right-auto sm:w-80 bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="text-sm font-semibold text-slate-800">My Stickers</span>
            <button
              type="button"
              onClick={() => {
                setShowStickerTray(false);
                onOpenStickerMaker();
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-wa-green hover:bg-wa-teal text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus size={14} />
              <span>Make Sticker</span>
            </button>
          </div>

          <div className="p-3 max-h-64 overflow-y-auto">
            {stickers.length === 0 ? (
              <div className="py-6 px-3 text-center flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <StickerIcon size={24} />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-800">No stickers yet</p>
                  <p className="text-xs text-slate-500 mt-0.5">Turn any picture or selfie into a sticker</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowStickerTray(false);
                    onOpenStickerMaker();
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  Create from Picture
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {stickers.map((sticker) => (
                  <div
                    key={sticker.id}
                    className="relative group rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-100 p-1.5 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSendSticker(sticker.stickerURL);
                        setShowStickerTray(false);
                      }}
                      className="w-full aspect-square flex items-center justify-center overflow-hidden rounded-lg"
                      title={sticker.label || 'Send sticker'}
                    >
                      <img
                        src={sticker.stickerURL}
                        alt={sticker.label || 'Custom sticker'}
                        className="w-full h-full object-contain drop-shadow-sm"
                        referrerPolicy="no-referrer"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSticker(sticker.id);
                      }}
                      className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-red-600 shadow-sm opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex items-center justify-center"
                      title="Remove sticker"
                      aria-label="Remove sticker"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      
      <input 
        type="file" 
        ref={imageInputRef} 
        onChange={handleImageChange} 
        accept="image/*" 
        className="hidden" 
      />

      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
        accept=".pdf,.apk,application/pdf,application/vnd.android.package-archive" 
        className="hidden" 
      />

      <input 
        type="file" 
        ref={videoInputRef} 
        onChange={handleVideoChange} 
        accept="video/*" 
        className="hidden" 
      />

      {!isRecording ? (
        <>
          <button 
            type="button" 
            onClick={() => {
              setShowStickerTray(false);
              setShowEmojiPicker(!showEmojiPicker);
            }}
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-800 transition-colors ${showEmojiPicker ? 'text-wa-green' : ''}`}
            title="Emojis"
          >
            <Smile size={22} />
          </button>
          <button 
            type="button" 
            onClick={() => {
              setShowEmojiPicker(false);
              setShowStickerTray(!showStickerTray);
            }}
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-800 transition-colors ${showStickerTray ? 'text-wa-green' : ''}`}
            title="Stickers"
          >
            <StickerIcon size={22} />
          </button>
          <button 
            type="button" 
            onClick={() => fileInputRef.current?.click()}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-800 transition-colors"
            title="Attach file"
          >
            <Paperclip size={22} />
          </button>
          <button 
            type="button" 
            onClick={() => imageInputRef.current?.click()}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-800 transition-colors"
            title="Send photo"
          >
            <ImageIcon size={22} />
          </button>
          <button 
            type="button" 
            onClick={() => videoInputRef.current?.click()}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-800 transition-colors"
            title="Send video"
          >
            <Video size={22} />
          </button>
          <div className="flex-1 bg-white/40 backdrop-blur-sm border border-white/50 rounded-2xl px-4 py-2.5 shadow-inner min-w-0">
            <input 
              type="text" 
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Type a message" 
              className="w-full bg-transparent outline-none text-slate-800 placeholder:text-slate-500 text-sm"
              onFocus={() => {
                setShowEmojiPicker(false);
                setShowStickerTray(false);
              }}
            />
          </div>
          <button 
            type={text.trim() ? "submit" : "button"}
            onClick={text.trim() ? undefined : startRecording}
            className="w-10 h-10 rounded-full bg-wa-green text-white flex items-center justify-center shadow-lg transition-all active:scale-95"
          >
            {text.trim() ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
            ) : (
              <Mic size={20} />
            )}
          </button>
        </>
      ) : (
        <div className="flex-1 flex items-center justify-between bg-red-50/80 backdrop-blur-sm border border-red-200 rounded-2xl px-4 py-2.5 shadow-inner animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-2.5 bg-red-500 rounded-full animate-ping"></div>
            <span className="text-sm font-semibold text-red-600">Recording...</span>
          </div>
          <button 
            type="button"
            onClick={stopRecording}
            className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors shadow-md"
          >
            <Square size={14} fill="currentColor" />
          </button>
        </div>
      )}
    </form>
  );
}
