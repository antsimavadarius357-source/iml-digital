import { Router } from 'express';
import rateLimit from 'express-rate-limit';

export const visioRouter = Router();

// Limiteur généreux dédié au signaling WebRTC (plusieurs appareils possibles derrière un même NAT)
visioRouter.use(
  rateLimit({
    windowMs: 60_000,
    limit: 1200,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

interface SignalMessage {
  from: string;
  type: 'peer-joined' | 'peer-left' | 'offer' | 'answer' | 'ice' | 'media-state';
  payload: unknown;
  ts: number;
}

interface PeerState {
  peerId: string;
  name: string;
  joinedAt: number;
  lastSeen: number;
  queue: SignalMessage[];
}

interface RoomState {
  peers: Map<string, PeerState>;
  updatedAt: number;
}

const rooms = new Map<string, RoomState>();
const PEER_TTL_MS = 25_000;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60_000;

function isValidRoomId(roomId: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test(roomId);
}

function isValidPeerId(peerId: unknown): peerId is string {
  return typeof peerId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(peerId);
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = { peers: new Map(), updatedAt: Date.now() };
    rooms.set(roomId, room);
  }
  return room;
}

function enqueueMessage(peer: PeerState, msg: SignalMessage) {
  peer.queue.push(msg);
  if (peer.queue.length > 200) {
    peer.queue.splice(0, peer.queue.length - 200);
  }
}

function pruneRoom(roomId: string, room: RoomState) {
  const now = Date.now();
  const expired: string[] = [];

  for (const [peerId, peer] of room.peers.entries()) {
    if (now - peer.lastSeen > PEER_TTL_MS) {
      expired.push(peerId);
    }
  }

  for (const expiredId of expired) {
    room.peers.delete(expiredId);
    for (const remaining of room.peers.values()) {
      enqueueMessage(remaining, {
        from: expiredId,
        type: 'peer-left',
        payload: null,
        ts: now,
      });
    }
  }

  if (room.peers.size === 0 && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
    rooms.delete(roomId);
  }
}

function defaultIceServers(): Array<{ urls: string | string[]; username?: string; credential?: string }> {
  const servers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [];

  const customUrl = (process.env.TURN_URL || '').trim();
  const customUser = (process.env.TURN_USERNAME || '').trim();
  const customCred = (process.env.TURN_CREDENTIAL || '').trim();
  if (customUrl) {
    servers.push(
      customUser && customCred
        ? { urls: customUrl, username: customUser, credential: customCred }
        : { urls: customUrl }
    );
  }

  servers.push(
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    {
      urls: [
        'turn:openrelay.metered.ca:80',
        'turn:openrelay.metered.ca:443',
        'turn:openrelay.metered.ca:443?transport=tcp',
        'turns:openrelay.metered.ca:443',
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject',
    }
  );

  return servers;
}

visioRouter.get('/ice-servers', async (_req, res) => {
  const baseServers = defaultIceServers();
  const cfTokenId = (process.env.CLOUDFLARE_TURN_TOKEN_ID || '').trim();
  const cfApiToken = (process.env.CLOUDFLARE_TURN_API_TOKEN || '').trim();

  if (cfTokenId && cfApiToken) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const cfRes = await fetch(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${cfTokenId}/credentials/generate-ice-servers`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfApiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ ttl: 86400 }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);

      if (cfRes.ok) {
        const cfJson: any = await cfRes.json().catch(() => null);
        if (cfJson?.iceServers) {
          const cfList = Array.isArray(cfJson.iceServers) ? cfJson.iceServers : [cfJson.iceServers];
          return res.json({ iceServers: [...cfList, ...baseServers] });
        }
      }
    } catch {
      // Repli automatique sur STUN + OpenRelay
    }
  }

  res.json({ iceServers: baseServers });
});

visioRouter.post('/:roomId/join', (req, res) => {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: { message: 'Identifiant de salle invalide.' } });
  }

  const { peerId, name } = req.body || {};
  if (!isValidPeerId(peerId)) {
    return res.status(400).json({ error: { message: 'Identifiant de participant invalide.' } });
  }

  const displayName = String(name || 'Participant').trim().slice(0, 60) || 'Participant';
  const room = getOrCreateRoom(roomId);
  pruneRoom(roomId, room);

  const now = Date.now();
  room.updatedAt = now;

  // Notifier les autres participants déjà présents
  for (const [otherId, otherPeer] of room.peers.entries()) {
    if (otherId !== peerId) {
      enqueueMessage(otherPeer, {
        from: peerId,
        type: 'peer-joined',
        payload: { peerId, name: displayName },
        ts: now,
      });
    }
  }

  const existing = room.peers.get(peerId);
  room.peers.set(peerId, {
    peerId,
    name: displayName,
    joinedAt: existing?.joinedAt ?? now,
    lastSeen: now,
    queue: existing?.queue ?? [],
  });

  const otherPeers = Array.from(room.peers.values())
    .filter((p) => p.peerId !== peerId)
    .map((p) => ({ peerId: p.peerId, name: p.name }));

  res.json({ ok: true, peers: otherPeers });
});

visioRouter.post('/:roomId/signal', (req, res) => {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: { message: 'Identifiant de salle invalide.' } });
  }

  const { from, to, type, payload } = req.body || {};
  if (!isValidPeerId(from) || !isValidPeerId(to)) {
    return res.status(400).json({ error: { message: 'Paramètres de signalisation invalides.' } });
  }
  if (!['offer', 'answer', 'ice', 'media-state'].includes(type)) {
    return res.status(400).json({ error: { message: 'Type de signal non pris en charge.' } });
  }

  const room = rooms.get(roomId);
  if (!room) {
    return res.json({ ok: false, reason: 'room_not_found' });
  }

  const now = Date.now();
  room.updatedAt = now;
  const sender = room.peers.get(from);
  if (sender) {
    sender.lastSeen = now;
  }

  const target = room.peers.get(to);
  if (!target) {
    return res.json({ ok: false, reason: 'peer_not_found' });
  }

  enqueueMessage(target, { from, type, payload, ts: now });
  res.json({ ok: true });
});

visioRouter.get('/:roomId/poll', (req, res) => {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: { message: 'Identifiant de salle invalide.' } });
  }

  const peerId = typeof req.query.peerId === 'string' ? req.query.peerId : '';
  if (!isValidPeerId(peerId)) {
    return res.status(400).json({ error: { message: 'Identifiant de participant invalide.' } });
  }

  const nameParam = typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 60) : '';
  const room = getOrCreateRoom(roomId);
  pruneRoom(roomId, room);

  const now = Date.now();
  room.updatedAt = now;

  let self = room.peers.get(peerId);
  if (!self && nameParam) {
    // Ré-enregistrement silencieux (ex: retour d'arrière-plan sur iOS Safari)
    for (const [otherId, otherPeer] of room.peers.entries()) {
      if (otherId !== peerId) {
        enqueueMessage(otherPeer, {
          from: peerId,
          type: 'peer-joined',
          payload: { peerId, name: nameParam },
          ts: now,
        });
      }
    }
    self = { peerId, name: nameParam, joinedAt: now, lastSeen: now, queue: [] };
    room.peers.set(peerId, self);
  } else if (self) {
    self.lastSeen = now;
    if (nameParam) self.name = nameParam;
  }

  const messages = self ? self.queue.splice(0, self.queue.length) : [];
  const otherPeers = Array.from(room.peers.values())
    .filter((p) => p.peerId !== peerId)
    .map((p) => ({ peerId: p.peerId, name: p.name }));

  res.json({ peers: otherPeers, messages });
});

visioRouter.post('/:roomId/leave', (req, res) => {
  const { roomId } = req.params;
  if (!isValidRoomId(roomId)) {
    return res.status(400).json({ error: { message: 'Identifiant de salle invalide.' } });
  }

  const { peerId } = req.body || {};
  if (!isValidPeerId(peerId)) {
    return res.status(400).json({ error: { message: 'Identifiant de participant invalide.' } });
  }

  const room = rooms.get(roomId);
  if (room) {
    const now = Date.now();
    room.peers.delete(peerId);
    for (const remaining of room.peers.values()) {
      enqueueMessage(remaining, {
        from: peerId,
        type: 'peer-left',
        payload: null,
        ts: now,
      });
    }
    if (room.peers.size === 0) {
      room.updatedAt = now;
    }
  }

  res.json({ ok: true });
});
