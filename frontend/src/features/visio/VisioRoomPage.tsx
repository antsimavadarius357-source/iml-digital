import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  SwitchCamera,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';

interface RemoteParticipant {
  peerId: string;
  name: string;
  stream: MediaStream | null;
  connectionState: string;
  audioMuted?: boolean;
  videoOff?: boolean;
}

interface SignalMsg {
  from: string;
  type: 'peer-joined' | 'peer-left' | 'offer' | 'answer' | 'ice' | 'media-state';
  payload: any;
  ts: number;
}

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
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
  },
];

const VOICE_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: { ideal: true },
  noiseSuppression: { ideal: true },
  autoGainControl: { ideal: true },
  channelCount: { ideal: 1 },
  sampleRate: { ideal: 48000 },
};

const MOBILE_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: 'user',
  width: { ideal: 640, max: 960 },
  height: { ideal: 480, max: 540 },
  frameRate: { ideal: 24, max: 30 },
};

function optimizeOpusSdp(sdp?: string): string | undefined {
  if (!sdp) return sdp;
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(/\r?\n/);
  const rtpmapIdx = lines.findIndex((l) => /^a=rtpmap:(\d+)\s+opus\/48000/i.test(l));
  if (rtpmapIdx === -1) return sdp;

  const ptMatch = lines[rtpmapIdx].match(/^a=rtpmap:(\d+)\s+opus\/48000/i);
  if (!ptMatch) return sdp;
  const pt = ptMatch[1];

  const desiredParams: Record<string, string> = {
    useinbandfec: '1',
    usedtx: '1',
    stereo: '0',
    'sprop-stereo': '0',
    maxaveragebitrate: '32000',
  };

  const fmtpPrefix = `a=fmtp:${pt} `;
  const fmtpIdx = lines.findIndex((l) => l.startsWith(fmtpPrefix));
  if (fmtpIdx !== -1) {
    const existingRaw = lines[fmtpIdx].slice(fmtpPrefix.length).trim();
    const parts = existingRaw ? existingRaw.split(';').map((p) => p.trim()).filter(Boolean) : [];
    const kv = new Map<string, string>();
    for (const part of parts) {
      const eq = part.indexOf('=');
      if (eq !== -1) {
        kv.set(part.slice(0, eq).trim().toLowerCase(), part.slice(eq + 1).trim());
      } else {
        kv.set(part.toLowerCase(), '');
      }
    }
    for (const [k, v] of Object.entries(desiredParams)) {
      kv.set(k, v);
    }
    const serialized = Array.from(kv.entries())
      .map(([k, v]) => (v === '' ? k : `${k}=${v}`))
      .join(';');
    lines[fmtpIdx] = `${fmtpPrefix}${serialized}`;
  } else {
    const serialized = Object.entries(desiredParams)
      .map(([k, v]) => `${k}=${v}`)
      .join(';');
    lines.splice(rtpmapIdx + 1, 0, `${fmtpPrefix}${serialized}`);
  }

  return lines.join(eol);
}

async function applyVideoBitrateCap(pc: RTCPeerConnection) {
  try {
    const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
    if (!videoSender || typeof videoSender.getParameters !== 'function') return;
    const params = videoSender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = 550_000;
    await videoSender.setParameters(params);
  } catch {
    // Certains navigateurs mobiles ne supportent pas setParameters avant négociation
  }
}

function createPeerId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-5);
  return `p_${ts}_${rand}`;
}

function RemoteVideoTile({
  participant,
  speakerMuted,
}: {
  participant: RemoteParticipant;
  speakerMuted: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = speakerMuted;
    el.volume = 0.85;
  }, [speakerMuted]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !participant.stream) return;

    if (el.srcObject !== participant.stream) {
      el.srcObject = participant.stream;
    }
    el.muted = speakerMuted;
    el.volume = 0.85;

    const playAttempt = el.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        setNeedsAudioTap(true);
      });
    }
  }, [participant.stream, speakerMuted]);

  const handleEnableAudio = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = speakerMuted;
    el.volume = 0.85;
    el.play()
      .then(() => setNeedsAudioTap(false))
      .catch(() => {});
  };

  const hasLiveVideo = Boolean(
    participant.stream &&
      participant.stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) &&
      !participant.videoOff
  );

  const initials = participant.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'IM';

  return (
    <div className="relative w-full h-full min-h-[260px] bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center shadow-2xl">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`w-full h-full object-cover ${hasLiveVideo ? 'opacity-100' : 'opacity-0 absolute inset-0 pointer-events-none'}`}
      />

      {!hasLiveVideo && (
        <div className="flex flex-col items-center justify-center gap-3 p-6 text-center z-10">
          <div className="size-20 rounded-full bg-gradient-to-tr from-[#23c3b1] to-teal-700 text-white font-extrabold text-2xl flex items-center justify-center shadow-lg">
            {initials}
          </div>
          <div>
            <div className="text-white font-bold text-base">{participant.name}</div>
            <div className="text-slate-400 text-xs mt-1">
              {participant.connectionState === 'connected' || participant.connectionState === 'completed'
                ? 'Caméra désactivée'
                : 'Connexion vidéo en cours...'}
            </div>
          </div>
        </div>
      )}

      {/* Badge nom & état micro */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md text-white text-xs font-semibold border border-white/10">
        <span>{participant.name}</span>
        {participant.audioMuted && <MicOff className="size-3.5 text-rose-400" />}
      </div>

      {/* Bouton de déblocage audio si iOS/navigateur bloque l'autoplay non muet */}
      {needsAudioTap && (
        <button
          type="button"
          onClick={handleEnableAudio}
          className="absolute top-3 right-3 z-30 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-lg cursor-pointer animate-pulse"
        >
          <Volume2 className="size-4" />
          <span>Activer le son</span>
        </button>
      )}
    </div>
  );
}

export default function VisioRoomPage() {
  const { roomId: rawRoomId } = useParams<{ roomId: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const roomId = useMemo(() => {
    const cleaned = (rawRoomId || 'iml-session').replace(/[^a-zA-Z0-9_-]/g, '');
    return cleaned.length >= 3 ? cleaned : `iml-${cleaned || 'session'}`;
  }, [rawRoomId]);

  const initialName = useMemo(() => {
    const fromQuery = searchParams.get('name')?.trim();
    if (fromQuery) return fromQuery;
    if (user) {
      const full = `${user.firstName || ''} ${user.lastName || ''}`.trim();
      if (full) return full;
    }
    return '';
  }, [searchParams, user]);

  const [displayName, setDisplayName] = useState(initialName);
  const [joined, setJoined] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [copied, setCopied] = useState(false);
  const [statusLabel, setStatusLabel] = useState("Prêt à rejoindre l'entretien");
  const [remotes, setRemotes] = useState<RemoteParticipant[]>([]);

  const myPeerIdRef = useRef<string>(createPeerId());
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const isMicMutedRef = useRef(false);
  const isCamOffRef = useRef(false);
  const iceServersRef = useRef<RTCIceServer[]>(FALLBACK_ICE_SERVERS);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const peerNamesRef = useRef<Map<string, string>>(new Map());
  const peerMetaRef = useRef<Map<string, { audioMuted?: boolean; videoOff?: boolean }>>(new Map());
  const pollTimerRef = useRef<number | null>(null);
  const joinedRef = useRef(false);
  const displayNameRef = useRef(displayName);

  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  useEffect(() => {
    isCamOffRef.current = isCamOff;
  }, [isCamOff]);

  useEffect(() => {
    if (initialName && !displayName) {
      setDisplayName(initialName);
    }
  }, [initialName, displayName]);

  // Détection iOS et navigateur intégré (ex: ouverture dans l'app Gmail / Instagram sur iPhone)
  const iosWarning = useMemo(() => {
    if (typeof navigator === 'undefined') return null;
    const ua = navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isInAppWebView = /(GSA\/|FBAN|FBAV|Instagram|Line\/|Twitter|CriOS\/.*Mobile.*Safari)/i.test(ua) && isIos;
    const missingMedia = !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function';
    if (isIos && (missingMedia || /GSA\/|FBAN|FBAV|Instagram|Line\/|Twitter/i.test(ua))) {
      return "Sur iPhone, ouvrez ce lien directement dans Safari (icône boussole ou « Ouvrir dans Safari ») pour autoriser la caméra et le micro.";
    }
    if (missingMedia && !isInAppWebView) {
      return "Votre navigateur actuel bloque l'accès à la caméra ou au micro. Ouvrez ce lien dans Safari (iPhone) ou Google Chrome (Android / ordinateur).";
    }
    return null;
  }, []);

  const syncRemotesState = useCallback(() => {
    const list: RemoteParticipant[] = [];
    for (const [peerId, pc] of pcsRef.current.entries()) {
      const meta = peerMetaRef.current.get(peerId) || {};
      list.push({
        peerId,
        name: peerNamesRef.current.get(peerId) || 'Participant',
        stream: remoteStreamsRef.current.get(peerId) || null,
        connectionState: pc.iceConnectionState || pc.connectionState || 'new',
        audioMuted: meta.audioMuted,
        videoOff: meta.videoOff,
      });
    }
    setRemotes(list);
  }, []);

  // Attacher uniquement les pistes vidéo sur l'aperçu local (jamais l'audio micro local)
  const attachLocalVideoPreview = useCallback(() => {
    const el = localVideoRef.current;
    const stream = localStreamRef.current;
    if (!el || !stream) return;
    const videoOnly = new MediaStream(stream.getVideoTracks());
    el.srcObject = videoOnly;
    el.muted = true;
    el.volume = 0;
    el.play().catch(() => {});
  }, []);

  useEffect(() => {
    if (joined) {
      attachLocalVideoPreview();
    }
  }, [joined, isCamOff, facingMode, attachLocalVideoPreview]);

  const sendSignal = useCallback(
    async (to: string, type: 'offer' | 'answer' | 'ice' | 'media-state', payload: unknown) => {
      try {
        await api(`/visio/${roomId}/signal`, {
          method: 'POST',
          body: {
            from: myPeerIdRef.current,
            to,
            type,
            payload,
          },
        });
      } catch {
        // Ignorer les échecs ponctuels
      }
    },
    [roomId]
  );

  const closePeerConnection = useCallback(
    (remotePeerId: string) => {
      const pc = pcsRef.current.get(remotePeerId);
      if (pc) {
        try {
          pc.onicecandidate = null;
          pc.ontrack = null;
          pc.oniceconnectionstatechange = null;
          pc.close();
        } catch {}
        pcsRef.current.delete(remotePeerId);
      }
      remoteStreamsRef.current.delete(remotePeerId);
      pendingIceRef.current.delete(remotePeerId);
      peerNamesRef.current.delete(remotePeerId);
      peerMetaRef.current.delete(remotePeerId);
      syncRemotesState();
    },
    [syncRemotesState]
  );

  const flushIceCandidates = useCallback(async (remotePeerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(remotePeerId);
    if (!queued || queued.length === 0 || !pc.remoteDescription) return;
    pendingIceRef.current.delete(remotePeerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    }
  }, []);

  const ensurePeerConnection = useCallback(
    (remotePeerId: string, remoteName?: string): RTCPeerConnection => {
      if (remoteName) {
        peerNamesRef.current.set(remotePeerId, remoteName);
      }
      const existing = pcsRef.current.get(remotePeerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: iceServersRef.current,
        iceCandidatePoolSize: 6,
      });

      const localStream = localStreamRef.current;
      if (localStream) {
        for (const track of localStream.getTracks()) {
          pc.addTrack(track, localStream);
        }
        applyVideoBitrateCap(pc);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(remotePeerId, 'ice', event.candidate.toJSON ? event.candidate.toJSON() : event.candidate);
        }
      };

      pc.ontrack = (event) => {
        let stream = remoteStreamsRef.current.get(remotePeerId);
        if (!stream) {
          stream = new MediaStream();
          remoteStreamsRef.current.set(remotePeerId, stream);
        }
        for (const t of stream.getTracks()) {
          if (t.readyState === 'ended') {
            stream.removeTrack(t);
          }
        }
        if (event.track && !stream.getTracks().some((t) => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }
        syncRemotesState();
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          setStatusLabel('Connecté');
          applyVideoBitrateCap(pc);
        } else if (state === 'checking') {
          setStatusLabel('Connexion en cours...');
        } else if (state === 'failed') {
          setStatusLabel('Reconnexion réseau...');
          if (myPeerIdRef.current.localeCompare(remotePeerId) < 0 && typeof pc.restartIce === 'function') {
            try {
              pc.restartIce();
              pc.createOffer({ iceRestart: true, offerToReceiveAudio: true, offerToReceiveVideo: true })
                .then(async (offer) => {
                  const tuned = { type: offer.type, sdp: optimizeOpusSdp(offer.sdp) };
                  await pc.setLocalDescription(tuned);
                  await sendSignal(remotePeerId, 'offer', pc.localDescription);
                })
                .catch(() => {});
            } catch {}
          }
        }
        syncRemotesState();
      };

      pcsRef.current.set(remotePeerId, pc);
      syncRemotesState();
      return pc;
    },
    [sendSignal, syncRemotesState]
  );

  const connectToPeer = useCallback(
    async (remotePeerId: string, remoteName?: string) => {
      const pc = ensurePeerConnection(remotePeerId, remoteName);
      // Règle déterministe sans collision : seul le peerId le plus petit crée l'offre
      if (myPeerIdRef.current.localeCompare(remotePeerId) < 0 && pc.signalingState === 'stable') {
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          const tuned = { type: offer.type, sdp: optimizeOpusSdp(offer.sdp) };
          await pc.setLocalDescription(tuned);
          await sendSignal(remotePeerId, 'offer', pc.localDescription);
        } catch (err) {
          console.error('[VISIO] Erreur création offre:', err);
        }
      }
    },
    [ensurePeerConnection, sendSignal]
  );

  const handleIncomingMessages = useCallback(
    async (messages: SignalMsg[]) => {
      for (const msg of messages) {
        if (!msg || !msg.from || msg.from === myPeerIdRef.current) continue;

        if (msg.type === 'peer-joined') {
          const name = msg.payload?.name || 'Participant';
          await connectToPeer(msg.from, name);
          await sendSignal(msg.from, 'media-state', {
            audioMuted: isMicMutedRef.current,
            videoOff: isCamOffRef.current,
          });
        } else if (msg.type === 'peer-left') {
          closePeerConnection(msg.from);
        } else if (msg.type === 'media-state') {
          peerMetaRef.current.set(msg.from, {
            audioMuted: Boolean(msg.payload?.audioMuted),
            videoOff: Boolean(msg.payload?.videoOff),
          });
          syncRemotesState();
        } else if (msg.type === 'offer') {
          const pc = ensurePeerConnection(msg.from);
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
            await flushIceCandidates(msg.from, pc);
            const answer = await pc.createAnswer();
            const tuned = { type: answer.type, sdp: optimizeOpusSdp(answer.sdp) };
            await pc.setLocalDescription(tuned);
            await sendSignal(msg.from, 'answer', pc.localDescription);
          } catch (err) {
            console.error('[VISIO] Erreur traitement offre:', err);
          }
        } else if (msg.type === 'answer') {
          const pc = pcsRef.current.get(msg.from);
          if (pc && pc.signalingState === 'have-local-offer') {
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              await flushIceCandidates(msg.from, pc);
            } catch (err) {
              console.error('[VISIO] Erreur traitement réponse:', err);
            }
          }
        } else if (msg.type === 'ice') {
          const pc = ensurePeerConnection(msg.from);
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
            } catch {}
          } else {
            const arr = pendingIceRef.current.get(msg.from) || [];
            arr.push(msg.payload);
            pendingIceRef.current.set(msg.from, arr);
          }
        }
      }
    },
    [closePeerConnection, connectToPeer, ensurePeerConnection, flushIceCandidates, sendSignal, syncRemotesState]
  );

  const leaveCall = useCallback(async () => {
    joinedRef.current = false;
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    for (const peerId of Array.from(pcsRef.current.keys())) {
      closePeerConnection(peerId);
    }

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }

    try {
      await api(`/visio/${roomId}/leave`, {
        method: 'POST',
        body: { peerId: myPeerIdRef.current },
      });
    } catch {}

    setJoined(false);
    setStatusLabel('Appel terminé');
  }, [closePeerConnection, roomId]);

  useEffect(() => {
    const handlePageHide = () => {
      if (!joinedRef.current) return;
      try {
        fetch(`/api/v1/visio/${roomId}/leave`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'iml-digital',
          },
          body: JSON.stringify({ peerId: myPeerIdRef.current }),
          keepalive: true,
        }).catch(() => {});
      } catch {}
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      if (joinedRef.current) {
        leaveCall();
      }
    };
  }, [leaveCall, roomId]);

  const handleJoin = async (audioOnly = false) => {
    setMediaError(null);
    setIsJoining(true);

    try {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        throw new Error(
          iosWarning ||
            "Impossible d'accéder à la caméra/micro dans ce navigateur. Ouvrez ce lien dans Safari (iPhone) ou Chrome."
        );
      }

      // 1. Demander caméra + micro directement dans le clic utilisateur (obligatoire sur iPhone Safari)
      let stream: MediaStream | null = null;
      let camDisabled = audioOnly;

      if (!audioOnly) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: MOBILE_VIDEO_CONSTRAINTS,
            audio: VOICE_AUDIO_CONSTRAINTS,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: VOICE_AUDIO_CONSTRAINTS,
            });
          } catch {
            // Repli audio uniquement si caméra bloquée/absente
            stream = await navigator.mediaDevices.getUserMedia({
              audio: VOICE_AUDIO_CONSTRAINTS,
            });
            camDisabled = true;
          }
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: VOICE_AUDIO_CONSTRAINTS,
        });
      }

      localStreamRef.current = stream;
      isMicMutedRef.current = false;
      isCamOffRef.current = camDisabled;
      setIsCamOff(camDisabled);
      setIsMicMuted(false);

      // 2. Récupérer les serveurs ICE / TURN (Cloudflare / OpenRelay)
      try {
        const iceRes = await api<{ iceServers: RTCIceServer[] }>('/visio/ice-servers');
        if (Array.isArray(iceRes?.iceServers) && iceRes.iceServers.length > 0) {
          iceServersRef.current = iceRes.iceServers;
        }
      } catch {
        iceServersRef.current = FALLBACK_ICE_SERVERS;
      }

      // 3. Rejoindre le salon de signalisation
      const cleanName = (displayNameRef.current || '').trim() || 'Participant IML';
      setDisplayName(cleanName);
      displayNameRef.current = cleanName;

      const joinRes = await api<{ ok: boolean; peers: Array<{ peerId: string; name: string }> }>(
        `/visio/${roomId}/join`,
        {
          method: 'POST',
          body: { peerId: myPeerIdRef.current, name: cleanName },
        }
      );

      joinedRef.current = true;
      setJoined(true);
      setStatusLabel(
        joinRes.peers && joinRes.peers.length > 0
          ? 'Connexion à votre interlocuteur...'
          : 'En attente de votre interlocuteur...'
      );

      for (const peer of joinRes.peers || []) {
        await connectToPeer(peer.peerId, peer.name);
      }

      // 4. Lancer la boucle de polling signalisation (1s)
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
      }
      pollTimerRef.current = window.setInterval(async () => {
        if (!joinedRef.current) return;
        try {
          const pollRes = await api<{
            peers: Array<{ peerId: string; name: string }>;
            messages: SignalMsg[];
          }>(
            `/visio/${roomId}/poll?peerId=${encodeURIComponent(myPeerIdRef.current)}&name=${encodeURIComponent(
              displayNameRef.current || 'Participant IML'
            )}`
          );

          if (Array.isArray(pollRes?.messages) && pollRes.messages.length > 0) {
            await handleIncomingMessages(pollRes.messages);
          }

          const activeIds = new Set((pollRes?.peers || []).map((p) => p.peerId));
          for (const existingPeerId of Array.from(pcsRef.current.keys())) {
            if (!activeIds.has(existingPeerId)) {
              closePeerConnection(existingPeerId);
            }
          }
          for (const p of pollRes?.peers || []) {
            if (!pcsRef.current.has(p.peerId)) {
              await connectToPeer(p.peerId, p.name);
            }
          }
        } catch {
          // Tolérance aux micro-coupures réseau mobile
        }
      }, 1000);
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? "Autorisation caméra/micro refusée. Sur iPhone : vérifiez Réglages > Safari > Appareil photo et Microphone, puis rechargez la page."
          : err?.name === 'NotFoundError'
          ? "Aucune caméra ni microphone détecté sur cet appareil."
          : err?.message || "Impossible de démarrer l'appel vidéo.";
      setMediaError(msg);
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) t.stop();
        localStreamRef.current = null;
      }
    } finally {
      setIsJoining(false);
    }
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMicMuted;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    isMicMutedRef.current = nextMuted;
    setIsMicMuted(nextMuted);
    for (const peerId of pcsRef.current.keys()) {
      sendSignal(peerId, 'media-state', { audioMuted: nextMuted, videoOff: isCamOffRef.current });
    }
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) return;
    const nextOff = !isCamOff;
    for (const track of videoTracks) {
      track.enabled = !nextOff;
    }
    isCamOffRef.current = nextOff;
    setIsCamOff(nextOff);
    for (const peerId of pcsRef.current.keys()) {
      sendSignal(peerId, 'media-state', { audioMuted: isMicMutedRef.current, videoOff: nextOff });
    }
  };

  const switchCamera = async () => {
    const stream = localStreamRef.current;
    if (!stream || !navigator.mediaDevices?.getUserMedia) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: 640, max: 960 },
          height: { ideal: 480, max: 540 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      for (const oldTrack of stream.getVideoTracks()) {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      }
      stream.addTrack(newTrack);
      newTrack.enabled = !isCamOffRef.current;

      for (const pc of pcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
        applyVideoBitrateCap(pc);
      }

      attachLocalVideoPreview();
      setFacingMode(nextFacing);
    } catch {
      // Ignore si appareil mono-caméra
    }
  };

  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReconnect = () => {
    for (const [peerId, pc] of pcsRef.current.entries()) {
      if (typeof pc.restartIce === 'function') {
        try {
          pc.restartIce();
          if (myPeerIdRef.current.localeCompare(peerId) < 0) {
            pc.createOffer({ iceRestart: true, offerToReceiveAudio: true, offerToReceiveVideo: true })
              .then(async (offer) => {
                const tuned = { type: offer.type, sdp: optimizeOpusSdp(offer.sdp) };
                await pc.setLocalDescription(tuned);
                await sendSignal(peerId, 'offer', pc.localDescription);
              })
              .catch(() => {});
          }
        } catch {}
      }
    }
    setStatusLabel('Relance de la connexion...');
  };

  // =========================================================
  // ÉCRAN D'ACCUEIL PRÉ-APPEL (INDISPENSABLE POUR IPHONE SAFARI)
  // =========================================================
  if (!joined) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div className="text-2xl font-black tracking-tight">
              iml digit<span className="text-[#f06553]">.</span>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[#23c3b1]/15 text-[#23c3b1] border border-[#23c3b1]/30">
              Salon Visio Sécurisé
            </span>
          </div>

          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              Rejoindre votre entretien vidéo
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Salle <span className="font-mono text-slate-200">{roomId}</span> • Aucun compte ni application à installer (compatible iPhone Safari, Android et ordinateur).
            </p>
          </div>

          {iosWarning && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3.5 text-xs text-amber-200 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="size-4 text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{iosWarning}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                <span>{copied ? 'Lien copié ! Collez-le dans Safari' : 'Copier le lien pour Safari'}</span>
              </button>
            </div>
          )}

          {mediaError && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3.5 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="size-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{mediaError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-300">
              Votre nom affiché pendant l&apos;entretien
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex: Grace Stephyle ou Nom du coach"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#23c3b1]"
            />
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={isJoining}
              onClick={() => handleJoin(false)}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#23c3b1] hover:bg-[#1fb3a2] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-60"
            >
              {isJoining ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Connexion caméra et micro...</span>
                </>
              ) : (
                <>
                  <Video className="size-4" />
                  <span>Rejoindre l&apos;entretien vidéo</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isJoining}
              onClick={() => handleJoin(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Mic className="size-3.5" />
              <span>Rejoindre en audio uniquement</span>
            </button>

            <p className="text-[11px] text-slate-400 text-center pt-1">
              Conseil audio : utilisez des écouteurs ou éloignez les deux appareils pour éviter l&apos;écho.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // SALON D'APPEL VIDÉO ACTIF
  // =========================================================
  return (
    <div className="h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden">
      {/* Barre supérieure */}
      <header className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-lg font-black tracking-tight shrink-0">
            iml digit<span className="text-[#f06553]">.</span>
          </span>
          <span className="hidden sm:inline text-slate-600">•</span>
          <span className="text-xs text-slate-300 truncate">{statusLabel}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
            <Users className="size-3.5 text-[#23c3b1]" />
            <span>{remotes.length + 1}</span>
          </div>

          <button
            type="button"
            onClick={handleReconnect}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Relancer la connexion vidéo"
          >
            <RefreshCw className="size-4" />
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copié' : 'Copier le lien'}</span>
          </button>
        </div>
      </header>

      {/* Zone vidéo principale */}
      <main className="relative flex-1 p-3 sm:p-4 overflow-hidden">
        {remotes.length === 0 ? (
          <div className="w-full h-full rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-4">
            <div className="size-16 rounded-full bg-[#23c3b1]/15 border border-[#23c3b1]/30 flex items-center justify-center">
              <Loader2 className="size-7 text-[#23c3b1] animate-spin" />
            </div>
            <div className="max-w-sm space-y-1.5">
              <h2 className="text-base sm:text-lg font-bold text-white">
                En attente de votre interlocuteur...
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Dès que l&apos;autre participant ouvrira ce même lien et cliquera sur « Rejoindre », vous vous verrez et vous entendrez instantanément.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
              <span>{copied ? 'Lien copié !' : "Copier le lien d'invitation"}</span>
            </button>
          </div>
        ) : (
          <div
            className={`w-full h-full grid gap-3 ${
              remotes.length === 1
                ? 'grid-cols-1'
                : remotes.length === 2
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {remotes.map((p) => (
              <RemoteVideoTile key={p.peerId} participant={p} speakerMuted={isSpeakerMuted} />
            ))}
          </div>
        )}

        {/* Aperçu caméra locale (Picture-in-Picture) */}
        <div className="absolute bottom-5 right-5 z-30 w-28 sm:w-40 aspect-[3/4] sm:aspect-video rounded-2xl overflow-hidden bg-slate-900 border-2 border-white/20 shadow-2xl flex items-center justify-center">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''} ${
              isCamOff ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {isCamOff && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-800 text-slate-300 text-[11px] font-semibold gap-1">
              <VideoOff className="size-5 text-slate-400" />
              <span>Vous</span>
            </div>
          )}
          <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/65 text-[10px] font-semibold text-white">
            Vous
          </div>
        </div>
      </main>

      {/* Barre de contrôles inférieure */}
      <footer className="px-4 py-3.5 bg-slate-900/95 border-t border-slate-800 flex items-center justify-center gap-3 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={toggleMic}
          className={`size-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
            isMicMuted
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isMicMuted ? 'Activer le micro' : 'Couper le micro'}
        >
          {isMicMuted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </button>

        <button
          type="button"
          onClick={() => setIsSpeakerMuted((prev) => !prev)}
          className={`size-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
            isSpeakerMuted
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isSpeakerMuted ? 'Réactiver le haut-parleur' : 'Couper le haut-parleur'}
        >
          {isSpeakerMuted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`size-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
            isCamOff
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-slate-800 hover:bg-slate-700 text-white'
          }`}
          title={isCamOff ? 'Activer la caméra' : 'Couper la caméra'}
        >
          {isCamOff ? <VideoOff className="size-5" /> : <Video className="size-5" />}
        </button>

        <button
          type="button"
          onClick={switchCamera}
          className="size-12 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center transition-colors cursor-pointer"
          title="Changer de caméra (avant / arrière)"
        >
          <SwitchCamera className="size-5" />
        </button>

        <button
          type="button"
          onClick={leaveCall}
          className="px-5 h-12 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer shadow-lg"
          title="Quitter l'entretien"
        >
          <PhoneOff className="size-5" />
          <span className="hidden sm:inline">Quitter</span>
        </button>
      </footer>
    </div>
  );
}
