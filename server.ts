import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

interface JwkKey {
  kid?: string;
  kty: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

interface JwksCache {
  keys: JwkKey[];
  fetchedAt: number;
  expiresAt: number;
}

let jwksCache: JwksCache | null = null;

async function getFirebasePublicKeys(forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && now < jwksCache.expiresAt) {
    return jwksCache.keys;
  }

  const res = await fetch(FIREBASE_JWKS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache = {
    keys,
    fetchedAt: now,
    expiresAt: now + maxAgeMs,
  };
  return keys;
}

async function verifyFirebaseIdToken(token: string): Promise<{ uid: string; email?: string }> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('Firebase project configuration is missing');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
  };

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token header');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    typeof payload.auth_time !== 'number' ||
    payload.auth_time > nowSec + 300
  ) {
    throw new Error('Invalid or expired token claims');
  }

  let keys = await getFirebasePublicKeys(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getFirebasePublicKeys(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Token signing key not found');
  }

  const publicKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    Buffer.from(signatureB64, 'base64url')
  );

  if (!verified) {
    throw new Error('Invalid token signature');
  }

  return { uid: payload.sub, email: payload.email };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface IncomingHistoryItem {
  role?: unknown;
  parts?: unknown;
}

function sanitizeHistory(rawHistory: unknown): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  if (!Array.isArray(rawHistory)) return [];

  const sanitized: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of rawHistory.slice(-40) as IncomingHistoryItem[]) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'user' ? 'user' : item.role === 'model' ? 'model' : null;
    if (!role || !Array.isArray(item.parts)) continue;

    const textParts: Array<{ text: string }> = [];
    for (const part of item.parts) {
      if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
        const text = (part as { text: string }).text.slice(0, 16000);
        if (text.length > 0) {
          textParts.push({ text });
        }
      }
    }

    if (textParts.length > 0) {
      sanitized.push({ role, parts: textParts });
    }
  }
  return sanitized;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sign in required to chat with AI.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    try {
      await verifyFirebaseIdToken(idToken);
    } catch {
      res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
      return;
    }

    const body = req.body as { prompt?: unknown; history?: unknown } | undefined;
    if (!body || typeof body.prompt !== 'string') {
      res.status(400).json({ error: 'A text prompt is required.' });
      return;
    }

    const prompt = body.prompt.trim();
    if (!prompt || prompt.length > 16000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 16,000 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(500).json({
        error: 'Gemini API key is not configured on the server. Please set GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const history = sanitizeHistory(body.history);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [...history, { role: 'user', parts: [{ text: prompt }] }],
      });

      res.json({
        text: response.text || "I'm sorry, I couldn't generate a response.",
      });
    } catch (error: unknown) {
      console.error('Gemini API error:', error);
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
        ? errObj.status
        : 502;
      const message = errObj?.message || 'Unable to reach Gemini right now. Please try again.';
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Text Me server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
