import { auth } from '../lib/firebase';

export interface GeminiHistoryEntry {
  role: 'user' | 'model';
  parts: { text: string }[];
}

export const getAIResponse = async (
  prompt: string,
  history: GeminiHistoryEntry[]
): Promise<string> => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to chat with Gemini.');
  }

  const idToken = await user.getIdToken();
  const response = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ prompt, history }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error || `AI request failed (${response.status})`);
  }

  return payload.text || "I'm sorry, I couldn't generate a response.";
};
