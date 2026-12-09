import { useState, useEffect, useRef, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { 
  startCall as startCallSignaling, 
  updateCall, 
  endCall, 
  subscribeToIncomingCalls, 
  addIceCandidate, 
  subscribeToIceCandidates 
} from '../services/callService';
import { auth, db } from '../lib/firebase';
import { Call, User } from '../types';
import { doc, onSnapshot } from 'firebase/firestore';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, Maximize, Minimize, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CallContextType {
  initiateCall: (calleeId: string, type: 'audio' | 'video') => Promise<void>;
}

const CallContext = createContext<CallContextType | null>(null);

export const useCall = () => {
  const context = useContext(CallContext);
  if (!context) throw new Error('useCall must be used within CallProvider');
  return context;
};

const servers = {
  iceServers: [
    {
      urls: ['stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'],
    },
  ],
  iceCandidatePoolSize: 10,
};

export function CallProvider({ children }: { children: React.ReactNode }) {
  const [activeCall, setActiveCall] = useState<Call | null>(null);
  const [incomingCall, setIncomingCall] = useState<Call | null>(null);
  const [otherUser, setOtherUser] = useState<User | null>(null);
  
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  // Sync remote stream with video element
  useEffect(() => {
    const syncStream = () => {
      if (remoteVideoRef.current && remoteStream) {
        if (remoteVideoRef.current.srcObject !== remoteStream) {
          console.log("Syncing remote stream to video element");
          remoteVideoRef.current.srcObject = remoteStream;
        }
      }
    };
    
    syncStream();
    // Also check when activeCall changes as it might mean the modal just rendered
  }, [remoteStream, activeCall]);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  
  const ringtoneRef = useRef<HTMLAudioElement | null>(null);
  const playPromiseRef = useRef<Promise<void> | null>(null);
  const notificationRef = useRef<Notification | null>(null);

  // Listen for incoming calls
  useEffect(() => {
    const unsub = subscribeToIncomingCalls((call) => {
      if (!activeCall && !incomingCall) {
        setIncomingCall(call);
        // Play ringtone
        if (!ringtoneRef.current) {
          ringtoneRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/1356/1356-preview.mp3');
          ringtoneRef.current.loop = true;
        }
        
        playPromiseRef.current = ringtoneRef.current.play();
        playPromiseRef.current.catch(error => {
          console.warn("Ringtone play was prevented or interrupted:", error);
        });

        // Vibrate if supported
        if ('vibrate' in navigator) {
          navigator.vibrate([500, 200, 500, 200, 500, 200, 500, 200, 500, 200]);
        }

        // Fetch other user info
        onSnapshot(doc(db, 'users', call.callerId), (snap) => {
          if (snap.exists()) {
            const userData = snap.data() as User;
            setOtherUser({ id: snap.id, ...userData } as User);

            // Show system notification with name
            if ('Notification' in window) {
              if (Notification.permission === 'granted') {
                notificationRef.current = new Notification(`Incoming ${call.type} call`, {
                  body: `Incoming call from ${userData.name || 'someone'}`,
                  icon: userData.photoURL || '/vite.svg',
                  tag: 'incoming-call-' + call.id,
                  requireInteraction: true
                });
                notificationRef.current.onclick = () => {
                  window.focus();
                  notificationRef.current?.close();
                };
              } else if (Notification.permission === 'default') {
                Notification.requestPermission();
              }
            }
          }
        });
      } else if (call.status === 'ringing' && call.id !== incomingCall?.id && call.id !== activeCall?.id) {
        // Automatically reject if busy
        updateCall(call.id, { status: 'rejected' });
      }
    });

    const unsubIncoming = incomingCall ? onSnapshot(doc(db, 'calls', incomingCall.id), (snap) => {
      const data = snap.data() as Call;
      if (data && (data.status === 'ended' || data.status === 'rejected')) {
        setIncomingCall(null);
        setOtherUser(null);
        stopRingtone();
        notificationRef.current?.close();
      }
    }) : () => {};

    return () => {
      unsub();
      unsubIncoming();
      stopRingtone();
      notificationRef.current?.close();
    };
  }, [activeCall, incomingCall]);

  const stopRingtone = () => {
    if (ringtoneRef.current) {
      if (playPromiseRef.current) {
        playPromiseRef.current
          .then(() => {
            ringtoneRef.current?.pause();
            if (ringtoneRef.current) ringtoneRef.current.currentTime = 0;
            playPromiseRef.current = null;
          })
          .catch(() => {
            playPromiseRef.current = null;
          });
      } else {
        ringtoneRef.current.pause();
        ringtoneRef.current.currentTime = 0;
      }
    }
    if ('vibrate' in navigator) {
      navigator.vibrate(0);
    }
  };

  // Listen for active call updates (like when callee answers or caller ends)
  useEffect(() => {
    if (!activeCall) return;

    const unsub = onSnapshot(doc(db, 'calls', activeCall.id), async (snap) => {
      const data = snap.data() as Call;
      if (!data) return;

      if (data.status === 'ended' || data.status === 'rejected') {
        cleanup();
      } else if (data.status === 'active' && data.answer && pcRef.current && !pcRef.current.remoteDescription) {
        if (!data.answer.type || !data.answer.sdp) {
          console.warn("Received incomplete answer signaling data:", data.answer);
          return;
        }
        console.log("Setting remote description (answer):", data.answer.type);
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(data.answer));
        
        // Process buffered candidates
        console.log("Processing buffered candidates for caller:", pendingCandidatesRef.current.length);
        while (pendingCandidatesRef.current.length > 0) {
          const candidate = pendingCandidatesRef.current.shift();
          if (candidate) await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      }
    });

    return unsub;
  }, [activeCall]);

  const cleanup = () => {
    stopRingtone();
    pcRef.current?.close();
    pcRef.current = null;
    localStream?.getTracks().forEach(track => track.stop());
    setLocalStream(null);
    setRemoteStream(null);
    setActiveCall(null);
    setIncomingCall(null);
    setOtherUser(null);
    pendingCandidatesRef.current = [];
  };

  const setupPeerConnection = async (type: 'audio' | 'video') => {
    const pc = new RTCPeerConnection(servers);
    pcRef.current = pc;

    pc.onconnectionstatechange = () => {
      console.log("Connection state changed:", pc.connectionState);
      if (pc.connectionState === 'failed') {
        console.error("WebRTC Connection failed");
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log("ICE Connection state changed:", pc.iceConnectionState);
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: type === 'video',
        audio: true
      });
      
      setLocalStream(stream);
      stream.getTracks().forEach((track) => {
        console.log("Adding track to PC:", track.kind);
        pc.addTrack(track, stream);
      });

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (event) => {
        console.log("Remote track received:", event.track.kind, "Stream ID:", event.streams[0].id);
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
        setRemoteStream(event.streams[0]);
      };

      return { pc, stream };
    } catch (err: any) {
      console.error("Error accessing media devices:", err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        alert("Camera or Microphone access was denied. Please click the camera/mic icon in your browser's address bar to allow access for this site.");
      } else {
        alert("Could not access camera or microphone. Please ensure they are not being used by another application.");
      }
      throw err;
    }
  };

  const initiateCall = async (calleeId: string, type: 'audio' | 'video') => {
    try {
      const { pc, stream } = await setupPeerConnection(type);
      
      const localCandidates: RTCIceCandidate[] = [];
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          localCandidates.push(event.candidate);
        }
      };

      // Create offer BEFORE starting signaling to avoid race condition
      const offerDescription = await pc.createOffer();
      await pc.setLocalDescription(offerDescription);

      const offer = {
        sdp: offerDescription.sdp,
        type: offerDescription.type,
      };

      // Fetch other user info
      onSnapshot(doc(db, 'users', calleeId), (snap) => {
        if (snap.exists()) setOtherUser({ id: snap.id, ...snap.data() } as User);
      });

      const callId = await startCallSignaling(calleeId, type, offer);
      setActiveCall({ id: callId, callerId: auth.currentUser!.uid, calleeId, type, status: 'ringing', createdAt: new Date() });

      // After callId is ready, drain existing candidates and listen for more
      const drainCandidates = async () => {
        for (const cand of localCandidates) {
          await addIceCandidate(callId, 'caller', cand);
        }
        pc.onicecandidate = (event) => {
          if (event.candidate) {
            addIceCandidate(callId, 'caller', event.candidate).catch(err => console.error("Error adding ice candidate:", err));
          }
        };
      };
      drainCandidates();

      // IMPORTANT: Caller subscribes to 'caller' role so the service listens to 'callee'
      subscribeToIceCandidates(callId, 'caller', (candidate) => {
        if (pc.remoteDescription) {
          pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => console.warn("Error adding received ICE candidate:", err));
        } else {
          pendingCandidatesRef.current.push(candidate);
        }
      });
    } catch (error) {
      console.error("Failed to initiate call:", error);
      cleanup();
    }
  };

  const acceptCall = async () => {
    if (!incomingCall) return;
    stopRingtone();
    notificationRef.current?.close();

    if (!incomingCall.offer || !incomingCall.offer.type || !incomingCall.offer.sdp) {
      console.error("Cannot accept call: Incomplete offer data", incomingCall.offer);
      handleEndCall();
      return;
    }

    try {
      const { pc, stream } = await setupPeerConnection(incomingCall.type);
      
      setActiveCall({ ...incomingCall, status: 'active' });
      const callId = incomingCall.id;
      setIncomingCall(null);

      const localCandidates: RTCIceCandidate[] = [];
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          localCandidates.push(event.candidate);
        }
      };

      console.log("Setting remote description (offer):", incomingCall.offer.type);
      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));

      // Process buffered candidates
      console.log("Processing buffered candidates for callee:", pendingCandidatesRef.current.length);
      while (pendingCandidatesRef.current.length > 0) {
        const candidate = pendingCandidatesRef.current.shift();
        if (candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => console.warn("Error adding buffered candidate:", err));
      }

      const answerDescription = await pc.createAnswer();
      await pc.setLocalDescription(answerDescription);

      const answer = {
        type: answerDescription.type,
        sdp: answerDescription.sdp,
      };

      await updateCall(callId, { answer, status: 'active' });

      // Drain local candidates
      for (const cand of localCandidates) {
        await addIceCandidate(callId, 'callee', cand).catch(err => console.error("Error adding ice candidate:", err));
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          addIceCandidate(callId, 'callee', event.candidate).catch(err => console.error("Error adding ice candidate:", err));
        }
      };

      // Callee subscribes to 'callee' role so the service listens to 'caller'
      subscribeToIceCandidates(callId, 'callee', (candidate) => {
        if (pc.remoteDescription) {
          pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => console.warn("Error adding received ICE candidate:", err));
        } else {
          pendingCandidatesRef.current.push(candidate);
        }
      });
    } catch (error) {
      console.error("Failed to accept call:", error);
      handleEndCall();
    }
  };

  const rejectCall = async () => {
    if (!incomingCall) return;
    stopRingtone();
    notificationRef.current?.close();
    await updateCall(incomingCall.id, { status: 'rejected' });
    setIncomingCall(null);
    setOtherUser(null);
  };

  const handleEndCall = async () => {
    if (activeCall) {
      await endCall(activeCall.id);
    }
    cleanup();
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => track.enabled = !track.enabled);
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => track.enabled = !track.enabled);
      setIsVideoOff(!isVideoOff);
    }
  };

  // Assign streams to video elements
  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  return (
    <CallContext.Provider value={{ initiateCall }}>
      {children}

      {createPortal(
        <AnimatePresence>
          {incomingCall && (
            <motion.div 
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className="fixed bottom-6 right-6 z-[1000] w-80 p-4 bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col items-center"
            >
              <div className="w-20 h-20 rounded-full bg-slate-200 overflow-hidden mb-3">
                {otherUser?.photoURL ? (
                  <img src={otherUser.photoURL} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-wa-blue text-white text-2xl font-bold">
                    {otherUser?.name?.[0]}
                  </div>
                )}
              </div>
              <h3 className="font-bold text-lg">{otherUser?.name || 'Incoming Call'}</h3>
              <p className="text-slate-500 text-sm mb-6">
                Incoming {incomingCall.type} call...
              </p>
              <div className="flex gap-4 w-full">
                <button 
                  onClick={rejectCall}
                  className="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl flex items-center justify-center gap-2 transition-colors"
                >
                  <PhoneOff size={20} />
                  Reject
                </button>
                <button 
                  onClick={acceptCall}
                  className="flex-1 py-3 bg-wa-green hover:bg-wa-green-dark text-white rounded-xl flex items-center justify-center gap-2 transition-colors"
                >
                  {incomingCall.type === 'video' ? <Video size={20} /> : <Phone size={20} />}
                  Accept
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {createPortal(
        <AnimatePresence>
          {activeCall && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed inset-0 z-[1001] bg-slate-900 flex flex-col w-screen h-screen overflow-hidden"
            >
              {/* Header */}
              <div className="p-4 flex items-center justify-between text-white bg-gradient-to-b from-black/50 to-transparent absolute top-0 left-0 right-0 z-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-700">
                    {otherUser?.photoURL && <img src={otherUser.photoURL} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                  </div>
                  <div>
                    <h3 className="font-bold">{otherUser?.name}</h3>
                    <p className="text-xs text-slate-300">{activeCall.type === 'video' ? 'Video Call' : 'Voice Call'}</p>
                  </div>
                </div>
                <button onClick={handleEndCall} className="p-2 hover:bg-white/10 rounded-full">
                  <Minimize size={20} />
                </button>
              </div>

              {/* Video Streams */}
              <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden h-full w-full">
                {activeCall.type === 'video' ? (
                  <>
                    <video 
                      ref={remoteVideoRef} 
                      autoPlay 
                      playsInline 
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute bottom-32 right-4 w-32 md:w-56 aspect-[3/4] md:aspect-video bg-slate-800 rounded-xl overflow-hidden shadow-2xl border border-white/20 z-20">
                      <video 
                        ref={localVideoRef} 
                        autoPlay 
                        playsInline 
                        muted 
                        className="w-full h-full object-cover"
                      />
                      {isVideoOff && (
                        <div className="absolute inset-0 bg-slate-800 flex items-center justify-center">
                          <VideoOff className="text-white/40" />
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center">
                     <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-700 mb-6 border-4 border-wa-blue/50">
                      {otherUser?.photoURL ? (
                        <img src={otherUser.photoURL} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-wa-blue text-white text-4xl font-bold">
                          {otherUser?.name?.[0]}
                        </div>
                      )}
                    </div>
                    <h2 className="text-white text-2xl font-bold mb-2">{otherUser?.name}</h2>
                    <div className="flex items-center gap-2 text-wa-green">
                      <div className="w-2 h-2 rounded-full bg-wa-green animate-pulse"></div>
                      <span className="text-sm font-medium">On Call</span>
                    </div>
                    <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
                    <video ref={localVideoRef} autoPlay playsInline muted className="hidden" />
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="p-8 pb-12 flex items-center justify-center gap-6 bg-gradient-to-t from-black/50 to-transparent absolute bottom-0 left-0 right-0 z-50">
                <button 
                  onClick={toggleMute}
                  className={`p-4 rounded-full transition-colors ${isMuted ? 'bg-red-500' : 'bg-white/10 hover:bg-white/20'}`}
                >
                  {isMuted ? <MicOff className="text-white" /> : <Mic className="text-white" />}
                </button>
                
                {activeCall.type === 'video' && (
                  <button 
                    onClick={toggleVideo}
                    className={`p-4 rounded-full transition-colors ${isVideoOff ? 'bg-red-500' : 'bg-white/10 hover:bg-white/20'}`}
                  >
                    {isVideoOff ? <VideoOff className="text-white" /> : <Video className="text-white" />}
                  </button>
                )}

                <button 
                  onClick={handleEndCall}
                  className="p-5 bg-red-500 hover:bg-red-600 rounded-full transition-colors transform hover:scale-110 shadow-lg"
                >
                  <PhoneOff className="text-white" size={28} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </CallContext.Provider>
  );
}
