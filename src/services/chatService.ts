import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  doc, 
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocs,
  limit
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Message, Chat, Sticker, User } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const sendMessage = async (
  chatId: string, 
  text: string, 
  type: 'text' | 'image' | 'system' | 'audio' | 'file' | 'video' | 'sticker' = 'text', 
  senderId?: string,
  audioURL?: string,
  imageURL?: string,
  fileURL?: string,
  fileName?: string,
  fileSize?: number,
  videoURL?: string,
  stickerURL?: string
) => {
  const path = `chats/${chatId}/messages`;
  try {
    const user = auth.currentUser;
    if (!user && !senderId) throw new Error('Not authenticated');

    const finalSenderId = senderId || user?.uid || 'system';

    const messageData: any = {
      chatId,
      senderId: finalSenderId,
      text,
      timestamp: serverTimestamp(),
      type
    };

    if (audioURL) messageData.audioURL = audioURL;
    if (imageURL) messageData.imageURL = imageURL;
    if (fileURL) messageData.fileURL = fileURL;
    if (fileName) messageData.fileName = fileName;
    if (fileSize) messageData.fileSize = fileSize;
    if (videoURL) messageData.videoURL = videoURL;
    if (stickerURL) messageData.stickerURL = stickerURL;

    await addDoc(collection(db, path), messageData);

    // Update last message in chat
    const chatRef = doc(db, 'chats', chatId);
    let lastText = text;
    if (type === 'audio') lastText = '🎤 Voice message';
    if (type === 'image') lastText = '📷 Photo';
    if (type === 'file') lastText = `📄 ${fileName || 'File'}`;
    if (type === 'video') lastText = '🎥 Video';
    if (type === 'sticker') lastText = '🎨 Sticker';

    await setDoc(chatRef, {
      lastMessage: {
        text: lastText,
        timestamp: serverTimestamp(),
        senderId: finalSenderId
      },
      updatedAt: serverTimestamp()
    }, { merge: true });

  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const editMessage = async (chatId: string, messageId: string, newText: string) => {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    const messageRef = doc(db, 'chats', chatId, 'messages', messageId);
    await updateDoc(messageRef, {
      text: newText,
      updatedAt: serverTimestamp(),
      isEdited: true
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const deleteMessage = async (chatId: string, messageId: string) => {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    const messageRef = doc(db, 'chats', chatId, 'messages', messageId);
    await deleteDoc(messageRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const updateUserProfile = async (uid: string, data: { name?: string, photoURL?: string }) => {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      ...data,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
};

export const subscribeToMessages = (chatId: string, callback: (messages: Message[]) => void) => {
  const path = `chats/${chatId}/messages`;
  const q = query(
    collection(db, path)
  );

  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      isPending: doc.metadata.hasPendingWrites
    } as Message));
    
    // Sort in memory to avoid indexing issues
    messages.sort((a, b) => {
      const timeA = a.timestamp?.toMillis() || 0;
      const timeB = b.timestamp?.toMillis() || 0;
      return timeA - timeB;
    });
    
    callback(messages);
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, path);
  });
};

export const subscribeToChats = (callback: (chats: Chat[]) => void) => {
  const user = auth.currentUser;
  if (!user) return () => {};

  const path = 'chats';
  const q = query(
    collection(db, path),
    where('participants', 'array-contains', user.uid)
  );

  return onSnapshot(q, (snapshot) => {
    const chats = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Chat));
    // Sort in memory instead of Firestore to avoid composite index requirement
    chats.sort((a, b) => {
      const timeA = a.updatedAt?.toMillis() || 0;
      const timeB = b.updatedAt?.toMillis() || 0;
      return timeB - timeA;
    });
    callback(chats);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
  });
};

export const searchUsersByEmail = async (email: string) => {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      where('email', '==', email.trim().toLowerCase()),
      limit(1)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;
    return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
};

export const startIndividualChat = async (otherUserId: string) => {
  const user = auth.currentUser;
  if (!user || user.uid === otherUserId) return;

  const path = 'chats';
  try {
    // Check if chat already exists
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', user.uid),
      where('type', '==', 'individual')
    );
    const snapshot = await getDocs(q);
    const existing = snapshot.docs.find(d => d.data().participants.includes(otherUserId));
    
    if (existing) return existing.id;

    const newChatRef = await addDoc(collection(db, path), {
      participants: [user.uid, otherUserId],
      type: 'individual',
      updatedAt: serverTimestamp(),
      lastMessage: {
        text: 'New chat started',
        timestamp: serverTimestamp(),
        senderId: 'system'
      }
    });

    return newChatRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const updateUserStatus = async (status: 'online' | 'offline') => {
  const user = auth.currentUser;
  if (!user) return;

  const userRef = doc(db, 'users', user.uid);
  try {
    await updateDoc(userRef, {
      status,
      lastSeen: serverTimestamp()
    });
  } catch (error) {
    // Silently fail if user doc doesn't exist yet (handleJoin will create it)
    console.log("Status update skipped (user doc may not exist yet)");
  }
};

export const createAIChat = async () => {
  const user = auth.currentUser;
  if (!user) return;

  const path = 'chats';
  try {
    // Check if AI chat already exists
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', user.uid),
      where('type', '==', 'ai')
    );
    const existing = await getDocs(q);
    if (!existing.empty) return existing.docs[0].id;

    const newChatRef = await addDoc(collection(db, path), {
      participants: [user.uid, 'ai'],
      type: 'ai',
      updatedAt: serverTimestamp(),
      lastMessage: {
        text: 'Hello! I am Gemini, your AI assistant.',
        timestamp: serverTimestamp(),
        senderId: 'ai'
      }
    });

    // Send initial greeting
    await sendMessage(newChatRef.id, 'Hello! I am Gemini, your AI assistant.', 'system', 'ai');

    return newChatRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const saveUserSticker = async (stickerURL: string, label?: string): Promise<Sticker> => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  if (stickerURL.length > 400000) {
    throw new Error('Sticker image is too large. Please try a simpler crop.');
  }

  const stickersCol = collection(db, 'users', user.uid, 'stickers');
  const stickerRef = doc(stickersCol);
  const path = `users/${user.uid}/stickers/${stickerRef.id}`;
  const cleanLabel = (label || '').trim().slice(0, 50);

  const payload: any = {
    id: stickerRef.id,
    ownerId: user.uid,
    stickerURL,
    createdAt: serverTimestamp()
  };
  if (cleanLabel) {
    payload.label = cleanLabel;
  }

  try {
    await setDoc(stickerRef, payload);
    return {
      id: stickerRef.id,
      ownerId: user.uid,
      stickerURL,
      label: cleanLabel || undefined,
      createdAt: new Date(),
      isPending: false
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const deleteUserSticker = async (stickerId: string) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const path = `users/${user.uid}/stickers/${stickerId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'stickers', stickerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const subscribeToUserStickers = (callback: (stickers: Sticker[]) => void) => {
  const user = auth.currentUser;
  if (!user) return () => {};

  const path = `users/${user.uid}/stickers`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(q, (snapshot) => {
    const stickers = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data(),
      isPending: d.metadata.hasPendingWrites
    } as Sticker));
    callback(stickers);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, path);
  });
};

export const createGroupChat = async (name: string, memberIds: string[], photoURL?: string): Promise<string> => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const cleanName = name.trim().slice(0, 80);
  if (!cleanName) throw new Error('Group name is required');

  const participants = Array.from(new Set([user.uid, ...memberIds])).slice(0, 50);
  const chatRef = doc(collection(db, 'chats'));
  const path = `chats/${chatRef.id}`;

  const payload: any = {
    id: chatRef.id,
    participants,
    type: 'group',
    name: cleanName,
    createdBy: user.uid,
    updatedAt: serverTimestamp(),
    lastMessage: {
      text: `${user.displayName || 'Someone'} created "${cleanName}"`,
      timestamp: serverTimestamp(),
      senderId: user.uid
    }
  };
  if (photoURL) {
    payload.photoURL = photoURL;
  }

  try {
    await setDoc(chatRef, payload);
    await sendMessage(chatRef.id, `${user.displayName || 'Someone'} created group "${cleanName}"`, 'system', user.uid);
    return chatRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
};

export const updateGroupInfo = async (chatId: string, data: { name?: string; photoURL?: string }) => {
  const path = `chats/${chatId}`;
  const updates: any = {
    updatedAt: serverTimestamp()
  };
  if (data.name !== undefined) {
    const cleanName = data.name.trim().slice(0, 80);
    if (!cleanName) throw new Error('Group name cannot be empty');
    updates.name = cleanName;
  }
  if (data.photoURL !== undefined) {
    updates.photoURL = data.photoURL;
  }

  try {
    await updateDoc(doc(db, 'chats', chatId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const addGroupMember = async (chatId: string, newMemberId: string, newMemberName: string) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const path = `chats/${chatId}`;

  try {
    const chatRef = doc(db, 'chats', chatId);
    const snap = await getDoc(chatRef);
    if (!snap.exists()) throw new Error('Group not found');
    const data = snap.data() as Chat;
    if (data.participants.includes(newMemberId)) return;
    if (data.participants.length >= 50) throw new Error('Group member limit reached (50)');

    const nextParticipants = [...data.participants, newMemberId];
    await updateDoc(chatRef, {
      participants: nextParticipants,
      lastMessage: {
        text: `${newMemberName} joined the group`,
        timestamp: serverTimestamp(),
        senderId: user.uid
      },
      updatedAt: serverTimestamp()
    });
    await sendMessage(chatId, `${user.displayName || 'Someone'} added ${newMemberName}`, 'system', user.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const leaveGroupChat = async (chatId: string) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');
  const path = `chats/${chatId}`;

  try {
    const chatRef = doc(db, 'chats', chatId);
    const snap = await getDoc(chatRef);
    if (!snap.exists()) return;
    const data = snap.data() as Chat;
    const remaining = data.participants.filter(id => id !== user.uid);

    if (remaining.length === 0) {
      await deleteDoc(chatRef);
      return;
    }

    await sendMessage(chatId, `${user.displayName || 'A member'} left the group`, 'system', user.uid);
    await updateDoc(chatRef, {
      participants: remaining,
      lastMessage: {
        text: `${user.displayName || 'A member'} left the group`,
        timestamp: serverTimestamp(),
        senderId: user.uid
      },
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
};

export const getUsersByIds = async (userIds: string[]): Promise<Record<string, User>> => {
  const validIds = Array.from(new Set(userIds)).filter(id => id && id !== 'ai' && id !== 'system');
  const result: Record<string, User> = {};
  await Promise.all(
    validIds.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (snap.exists()) {
          result[uid] = { id: snap.id, ...snap.data() } as User;
        }
      } catch (err) {
        console.warn('Could not load user:', uid, err);
      }
    })
  );
  return result;
};
