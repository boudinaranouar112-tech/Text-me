# WhatsApp Clone Security Specification

## Data Invariants
- A user can only read/write their own profile.
- A user can only access chats they are participants of.
- A message must belong to a valid chat.
- A user can only send messages to chats they are participating in.
- Timestamps must be server-validated.

## The Dirty Dozen Payloads

1. **Identity Theft (Profile)**: Attempt to update another user's profile.
2. **Ghost Participant**: Creating a chat with another user's ID as the only participant.
3. **Shadow Message**: Sending a message to a chat where the sender is not a participant.
4. **Time Travel**: Setting a `timestamp` in the past or future manually.
5. **ID Poisoning**: Using a 2KB string as a `chatId`.
6. **Immutable Tampering**: Attempting to change `chatId` or `senderId` on an existing message.
7. **System Spoofing**: Sending a message with `type: 'system'` as a regular user.
8. **PII Leak**: Querying the `users` collection without being authenticated.
9. **Status Manipulation**: Changing another user's `status` or `lastSeen`.
10. **Chat Hijack**: Adding yourself to a private group chat you weren't invited to.
11. **Resource Exhaustion**: Sending a message with a 1MB text body.
12. **Orphaned Message**: Creating a message for a non-existent `chatId`.

## Test Runner
Testing is conducted via the logic defined in `firestore.rules`.
