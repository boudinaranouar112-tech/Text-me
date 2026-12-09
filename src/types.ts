export interface User {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
  status?: string;
  lastSeen?: any;
}

export interface Chat {
  id: string;
  participants: string[];
  name?: string;
  photoURL?: string;
  createdBy?: string;
  lastMessage?: {
    text: string;
    timestamp: any;
    senderId: string;
  };
  updatedAt: any;
  type: 'individual' | 'group' | 'ai';
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  timestamp: any;
  type: 'text' | 'image' | 'system' | 'audio' | 'file' | 'video' | 'sticker';
  audioURL?: string;
  imageURL?: string;
  stickerURL?: string;
  videoURL?: string;
  fileURL?: string;
  fileName?: string;
  fileSize?: number;
  isEdited?: boolean;
  isPending?: boolean;
}

export interface Sticker {
  id: string;
  ownerId: string;
  stickerURL: string;
  label?: string;
  createdAt: any;
  isPending?: boolean;
}

export interface Call {
  id: string;
  callerId: string;
  calleeId: string;
  type: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';
  offer?: any;
  answer?: any;
  createdAt: any;
}
