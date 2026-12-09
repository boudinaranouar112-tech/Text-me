import React, { useState, useEffect, useRef } from 'react';
import { X, Users, Camera, Search, Check, UserPlus, User as UserIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Chat, User } from '../types';
import { auth } from '../lib/firebase';
import { createGroupChat, getUsersByIds, searchUsersByEmail } from '../services/chatService';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingChats: Chat[];
  onGroupCreated: (chatId: string) => void;
}

export function CreateGroupModal({
  isOpen,
  onClose,
  existingChats,
  onGroupCreated,
}: CreateGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [groupPhoto, setGroupPhoto] = useState<string | undefined>(undefined);
  const [contacts, setContacts] = useState<User[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [emailQuery, setEmailQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setGroupName('');
    setGroupPhoto(undefined);
    setSelectedIds([]);
    setEmailQuery('');
    setErrorMsg(null);

    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const friendIds = existingChats
      .filter((c) => c.type === 'individual')
      .flatMap((c) => c.participants)
      .filter((id) => id !== uid);

    if (friendIds.length > 0) {
      getUsersByIds(friendIds).then((map) => {
        setContacts(Object.values(map));
      });
    } else {
      setContacts([]);
    }
  }, [isOpen, existingChats]);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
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
        setGroupPhoto(canvas.toDataURL('image/jpeg', 0.8));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleAddByEmail = async () => {
    const email = emailQuery.trim();
    if (!email) return;
    setErrorMsg(null);
    setIsSearching(true);
    try {
      const found = (await searchUsersByEmail(email)) as User | null;
      if (!found) {
        setErrorMsg('No user found with that email.');
        return;
      }
      if (found.id === auth.currentUser?.uid) {
        setErrorMsg('You are automatically included in the group.');
        return;
      }
      setContacts((prev) => (prev.some((c) => c.id === found.id) ? prev : [found, ...prev]));
      setSelectedIds((prev) => (prev.includes(found.id) ? prev : [...prev, found.id]));
      setEmailQuery('');
    } catch {
      setErrorMsg('Could not look up that email.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      setErrorMsg('Please enter a group name.');
      return;
    }
    setIsCreating(true);
    setErrorMsg(null);
    try {
      const chatId = await createGroupChat(groupName.trim(), selectedIds, groupPhoto);
      onGroupCreated(chatId);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create group.');
    } finally {
      setIsCreating(false);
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
                <h2 className="text-base font-semibold text-slate-900 leading-tight">New Group</h2>
                <p className="text-xs text-slate-500">Chat with multiple friends together</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
              aria-label="Close new group dialog"
            >
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-5 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            {/* Group Avatar + Name */}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="relative w-16 h-16 rounded-full bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center group"
                title="Set group photo"
              >
                {groupPhoto ? (
                  <img src={groupPhoto} alt="Group" className="w-full h-full object-cover" />
                ) : (
                  <Camera size={22} className="text-slate-400 group-hover:text-slate-700 transition-colors" />
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <div className="flex-1 min-w-0">
                <label htmlFor="group-name-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Group Name
                </label>
                <input
                  id="group-name-input"
                  type="text"
                  maxLength={80}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g. Family, Weekend Trip"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 outline-none focus:border-wa-green focus:bg-white transition-colors"
                  autoFocus
                />
              </div>
            </div>

            {/* Add by Email */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Add Friend by Email
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={emailQuery}
                    onChange={(e) => setEmailQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddByEmail();
                      }
                    }}
                    placeholder="friend@email.com"
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 outline-none focus:border-wa-green focus:bg-white transition-colors"
                  />
                </div>
                <button
                  type="button"
                  disabled={isSearching || !emailQuery.trim()}
                  onClick={handleAddByEmail}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <UserPlus size={15} />
                  <span>{isSearching ? '...' : 'Add'}</span>
                </button>
              </div>
            </div>

            {/* Contacts Selection */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-700">Members</span>
                <span className="text-xs text-slate-500 tabular-nums">{selectedIds.length} selected</span>
              </div>

              {contacts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center bg-slate-50 rounded-xl border border-slate-100">
                  Add friends by email above or start individual chats first.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {contacts.map((contact) => {
                    const selected = selectedIds.includes(contact.id);
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() => toggleMember(contact.id)}
                        className={`w-full min-h-[52px] px-3 py-2 rounded-xl border flex items-center gap-3 text-left transition-colors ${
                          selected
                            ? 'border-wa-green bg-emerald-50/50'
                            : 'border-slate-100 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {contact.photoURL ? (
                            <img
                              src={contact.photoURL}
                              alt={contact.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <UserIcon size={16} className="text-slate-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{contact.name}</p>
                          <p className="text-xs text-slate-500 truncate">{contact.email}</p>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                            selected ? 'bg-wa-green border-wa-green text-white' : 'border-slate-300'
                          }`}
                        >
                          {selected && <Check size={14} />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isCreating || !groupName.trim()}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-wa-green hover:bg-wa-teal disabled:opacity-40 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                {isCreating ? 'Creating Group...' : 'Create Group'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
