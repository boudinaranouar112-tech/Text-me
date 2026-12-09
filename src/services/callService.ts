import { 
  collection, 
  addDoc, 
  updateDoc, 
  doc, 
  onSnapshot, 
  query, 
  where, 
  serverTimestamp,
  getDoc,
  deleteDoc,
  getDocs
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Call } from '../types';

export const startCall = async (calleeId: string, type: 'audio' | 'video', offer?: any) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Not authenticated');

  const callData = {
    callerId: user.uid,
    calleeId,
    type,
    status: 'ringing',
    offer: offer || null,
    createdAt: serverTimestamp()
  };

  const docRef = await addDoc(collection(db, 'calls'), callData);
  return docRef.id;
};

export const updateCall = async (callId: string, data: Partial<Call>) => {
  await updateDoc(doc(db, 'calls', callId), data);
};

export const endCall = async (callId: string) => {
  await updateDoc(doc(db, 'calls', callId), { 
    status: 'ended',
    endedAt: serverTimestamp() 
  });
};

export const subscribeToIncomingCalls = (callback: (call: Call) => void) => {
  const user = auth.currentUser;
  if (!user) return () => {};

  const q = query(
    collection(db, 'calls'),
    where('calleeId', '==', user.uid),
    where('status', '==', 'ringing')
  );

  return onSnapshot(q, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        callback({ id: change.doc.id, ...change.doc.data() } as Call);
      }
    });
  });
};

export const addIceCandidate = async (callId: string, role: 'caller' | 'callee', candidate: any) => {
  const path = `calls/${callId}/${role}Candidates`;
  await addDoc(collection(db, path), candidate.toJSON());
};

export const subscribeToIceCandidates = (callId: string, role: 'caller' | 'callee', callback: (candidate: any) => void) => {
  const path = `calls/${callId}/${role === 'caller' ? 'callee' : 'caller'}Candidates`; // Listen to the OTHER side's candidates
  return onSnapshot(collection(db, path), (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        callback(change.doc.data());
      }
    });
  });
};
