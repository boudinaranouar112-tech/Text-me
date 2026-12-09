import React, { useState, useRef, useEffect } from 'react';
import { X, Users, Camera, UserPlus, LogOut, Check, User as UserIcon, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Chat, User } from '../types';
import { auth } from '../lib/firebase';
import { addGroupMember, leaveGroupChat, searchUsersByEmail, updateGroupInfo } from '../services/chatService';

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  chat: Chat;
  members: Record<string, User>;
  onMembersChanged: () => void;
  onLeftGroup: () => void;
}

export function GroupInfoModal({
  isOpen,
  onClose,
  chat,
  members,
  onMembersChanged,
  onLeftGroup,
}: GroupInfoModalProps) {
  const [nameInput, setNameInput] = useState(chat.name || '');
  const [isSavingName, setIsSavingName] = useState(false);
  const [emailQuery, setEmailQuery] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setNameInput(chat.name || '');
      setEmailQuery('');
      setConfirmLeave(false);
      setErrorMsg(null);
    }
  }, [isOpen, chat.name]);

  if (!isOpen) return null;

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === chat.name) return;
    setIsSavingName(true);
    setErrorMsg(null);
    try {
      await updateGroupInfo(chat.id, { name: trimmed });
    } catch {
      setErrorMsg('Could not update group name.');
    } finally {
      setIsSavingName(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const size = 200;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        try {
          await updateGroupInfo(chat.id, { photoURL: canvas.toDataURL('image/jpeg', 0.8) });
        } catch {
          setErrorMsg('Could not update group picture.');
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailQuery.trim()) return;
    setErrorMsg(null);
    setIsAdding(true);
    try {
      const found = (await searchUsersByEmail(emailQuery.trim())) as User | null;
      if (!found) {
        setErrorMsg('No user found with that email.');
        return;
      }
      if (chat.participants.includes(found.id)) {
        setErrorMsg('This user is already in the group.');
        return;
      }
      await addGroupMember(chat.id, found.id, found.name || 'New Member');
      setEmailQuery('');
      onMembersChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add member.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleLeave = async () => {
    setIsLeaving(true);
    try {
      await leaveGroupChat(chat.id);
      onClose();
      onLeftGroup();
    } catch {
      setErrorMsg('Could not leave group.');
    } finally {
      setIsLeaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[1000] flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 md:p-4">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-wa-green text-white flex items-center justify-center">
                <Users size={18} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 leading-tight">Group Info</h2>
                <p className="text-xs text-slate-500 tabular-nums">{chat.participants.length} members</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
              aria-label="Close group info"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Group Avatar + Editable Name */}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative w-16 h-16 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center group"
                title="Change group photo"
              >
                {chat.photoURL ? (
                  <img src={chat.photoURL} alt={chat.name || 'Group'} className="w-full h-full object-cover" />
                ) : (
                  <Users size={24} className="text-slate-400" />
                )}
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Camera size={16} className="text-white" />
                </div>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <div className="flex-1 min-w-0 flex gap-2">
                <input
                  type="text"
                  maxLength={80}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 outline-none focus:border-wa-green focus:bg-white transition-colors"
                />
                {nameInput.trim() && nameInput.trim() !== chat.name && (
                  <button
                    type="button"
                    disabled={isSavingName}
                    onClick={handleSaveName}
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-wa-green text-white flex items-center justify-center hover:bg-wa-teal transition-colors"
                    title="Save name"
                  >
                    <Check size={18} />
                  </button>
                )}
              </div>
            </div>

            {/* Add Member */}
            <form onSubmit={handleAddMember} className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Add Member by Email</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={emailQuery}
                    onChange={(e) => setEmailQuery(e.target.value)}
                    placeholder="friend@email.com"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 outline-none focus:border-wa-green focus:bg-white transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAdding || !emailQuery.trim()}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserPlus size={15} />
                  <span>{isAdding ? '...' : 'Add'}</span>
                </button>
              </div>
            </form>

            {/* Member List */}
            <div>
              <h3 className="text-xs font-medium text-slate-700 mb-2">Members</h3>
              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {chat.participants.map((uid) => {
                  const member = members[uid];
                  const isMe = uid === auth.currentUser?.uid;
                  const isCreator = uid === chat.createdBy;
                  return (
                    <div
                      key={uid}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        {member?.photoURL ? (
                          <img
                            src={member.photoURL}
                            alt={member.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <UserIcon size={16} className="text-slate-500" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">
                          {member?.name || 'Member'} {isMe ? '(You)' : ''}
                        </p>
                        {member?.email && (
                          <p className="text-xs text-slate-500 truncate">{member.email}</p>
                        )}
                      </div>
                      {isCreator && (
                        <span className="text-[11px] font-medium text-emerald-700">Creator</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Footer: Leave Group */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 shrink-0">
            {!confirmLeave ? (
              <button
                type="button"
                onClick={() => setConfirmLeave(true)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut size={16} />
                <span>Leave Group</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isLeaving}
                  onClick={handleLeave}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
                >
                  {isLeaving ? 'Leaving...' : 'Confirm Leave'}
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
