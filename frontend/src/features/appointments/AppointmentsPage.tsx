import { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  MapPin, 
  CheckCircle2, 
  XCircle, 
  Video, 
  FileText, 
  ExternalLink, 
  Pencil, 
  Trash2, 
  X,
  MoreVertical,
  ChevronDown,
  Plus,
  ArrowRight,
  Building2,
  Send
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../auth/AuthContext';
import CreateBeneficiaryModal from '../beneficiaries/CreateBeneficiaryModal';
import BeneficiaryRequiredModal from '../beneficiaries/BeneficiaryRequiredModal';
import CreateAppointmentWizardModal from './CreateAppointmentWizardModal';
import OfficialConvocationModal, { type ConvocationData } from './OfficialConvocationModal';

const STATUS_LABELS: Record<string, string> = {
  PLANIFIE: 'Planifié',
  REALISE: 'Réalisé',
  ANNULE: 'Annulé',
  ABSENT: 'Absent'
};

const STATUS_STYLE: Record<string, string> = {
  PLANIFIE: 'bg-blue-50 text-blue-700',
  REALISE: 'bg-emerald-50 text-emerald-700',
  ANNULE: 'bg-slate-100 text-slate-700',
  ABSENT: 'bg-red-50 text-red-700'
};

export default function AppointmentsPage() {
  const { user } = useAuth();
  const isCoach = !!(user && (
    user.role === 'COACH' || 
    user.roleLabel?.toLowerCase().includes('coach') || 
    user.email?.toLowerCase().includes('coach')
  ));
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState<string | null>(null);
  const [isCreateBeneficiaryOpen, setIsCreateBeneficiaryOpen] = useState(false);
  const [showRequiredModal, setShowRequiredModal] = useState(false);
  const [convocationData, setConvocationData] = useState<ConvocationData | null>(null);
  const [isConvocationOpen, setIsConvocationOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-appointment-menu]')) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const { data: appointments, isLoading } = useQuery({
    queryKey: ['appointments'],
    queryFn: () => api<{ items: any[] }>('/appointments').then(r => r.items)
  });

  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PLANIFIE' | 'PASSED'>('ALL');

  const counts = useMemo(() => {
    if (!appointments) return { total: 0, planifie: 0, passed: 0 };
    const planifie = appointments.filter(a => a.status === 'PLANIFIE').length;
    return {
      total: appointments.length,
      planifie,
      passed: appointments.length - planifie
    };
  }, [appointments]);

  const sortedAppointments = useMemo(() => {
    if (!appointments) return [];

    const filtered = appointments.filter(a => {
      if (filterStatus === 'PLANIFIE') return a.status === 'PLANIFIE';
      if (filterStatus === 'PASSED') return a.status !== 'PLANIFIE';
      return true;
    });

    return [...filtered].sort((a, b) => {
      // 1. Les planifications (statut 'PLANIFIE') en haut, les séances déjà réalisées / passées en bas
      const isAPlanned = a.status === 'PLANIFIE';
      const isBPlanned = b.status === 'PLANIFIE';
      if (isAPlanned && !isBPlanned) return -1;
      if (!isAPlanned && isBPlanned) return 1;

      // 2. Dates les plus récentes en haut (ordre antéchronologique : plus récentes en premier)
      const dateA = new Date(a.datetime).getTime();
      const dateB = new Date(b.datetime).getTime();
      return dateB - dateA;
    });
  }, [appointments, filterStatus]);

  const { data: bRes } = useQuery({ 
    queryKey: ['beneficiaries-list'], 
    queryFn: () => api<{ items: any[]; total: number }>('/beneficiaries?pageSize=100') 
  });
  const beneficiaries = bRes?.items || [];

  // Candidatures programmées en attente de planification (envoyées depuis la fiche candidature)
  const { data: applicationsList } = useQuery({
    queryKey: ['applications-to-schedule'],
    enabled: !isCoach,
    queryFn: () => api<{ items: any[] }>('/applications?pageSize=100').then(r => r.items).catch(() => []),
  });

  const [selectedAppToSchedule, setSelectedAppToSchedule] = useState<any | null>(null);

  const pendingToSchedule = useMemo(() => {
    if (isCoach || !applicationsList) return [];
    const plannedBeneficiaryIds = new Set(
      (appointments || []).filter(a => a.status === 'PLANIFIE').map(a => a.beneficiaryId || a.beneficiary?.id).filter(Boolean)
    );
    return applicationsList.filter((app: any) => {
      const prog = app?.projectData?.interviewProgramming;
      if (!prog || prog.status !== 'A_PLANIFIER') return false;
      if (app.status === 'REFUSEE') return false;
      if (app.beneficiaryId && plannedBeneficiaryIds.has(app.beneficiaryId)) return false;
      return true;
    });
  }, [isCoach, applicationsList, appointments]);

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string, status: string }) => api(`/appointments/${id}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] })
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api(`/appointments/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['appointments'] })
  });

  const [editingAppt, setEditingAppt] = useState<any | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editLocation, setEditLocation] = useState('');

  const editMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api(`/appointments/${id}`, { method: 'PATCH', body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      setEditingAppt(null);
    }
  });

  const handleOpenEditAppt = (app: any) => {
    setEditingAppt(app);
    const d = new Date(app.datetime);
    setEditDate(d.toISOString().split('T')[0]);
    setEditTime(d.toTimeString().slice(0, 5));
    setEditDuration(app.duration || 60);
    setEditLocation(app.location || '');
  };

  const handleSaveEditAppt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAppt) return;
    const combined = new Date(`${editDate}T${editTime}:00`).toISOString();
    editMut.mutate({
      id: editingAppt.id,
      data: {
        datetime: combined,
        duration: Number(editDuration),
        location: editLocation
      }
    });
  };

  const sessionMut = useMutation({
    mutationFn: ({ id, data }: { id: string, data: any }) => api(`/appointments/${id}/session`, { method: 'POST', body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      setShowSessionModal(null);
    }
  });

  const handleSession = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    sessionMut.mutate({
      id: showSessionModal!,
      data: {
        durationHours: parseFloat(fd.get('durationHours') as string),
        summary: fd.get('summary'),
        nextActions: fd.get('nextActions') || undefined
      }
    });
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            {user?.role === 'COACH' ? 'Mon Planning de séances' : 'Rendez-vous & Agenda'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.role === 'COACH' 
              ? "Vos séances d'accompagnement programmées par l'agent de planification." 
              : 'Calendrier des rendez-vous et séances d\'accompagnement.'}
          </p>
        </div>

        {!isCoach && (
          <button
            type="button"
            onClick={() => {
              setSelectedAppToSchedule(null);
              setShowModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#23c3b1] hover:bg-[#1db09f] text-white text-xs font-bold shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="size-4" />
            <span>Nouveau rendez-vous</span>
          </button>
        )}
      </div>

      {/* File de transfert : Entretiens programmés depuis les candidatures, en attente de planification */}
      {!isCoach && pendingToSchedule.length > 0 && (
        <div className="bg-gradient-to-br from-teal-50/90 via-white to-amber-50/40 rounded-2xl border border-teal-200/90 p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-xl bg-[#23c3b1] text-white flex items-center justify-center shadow-2xs">
                <Send className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>Entretiens programmés — En attente de planification</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#23c3b1] text-white">
                    {pendingToSchedule.length}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Dossiers validés en candidature prêts pour fixer la date, l&apos;heure, la salle ou visio et le coach.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingToSchedule.map((app: any) => {
              const c = app.applicantData || {};
              const p = app.projectData || {};
              const prog = p.interviewProgramming || {};
              const candidateName = `${c.firstName || ''} ${c.lastName || ''}`.trim() || c.companyName || 'Porteur de projet';
              const projectTitle = c.companyName || p.title || 'Projet entrepreneurial';
              const year = app.createdAt ? new Date(app.createdAt).getUTCFullYear() : 2026;
              const refCode = `IML-${year}-${String(app.seqNumber || 1).padStart(4, '0')}`;
              const isVideo = prog.mode === 'video';

              return (
                <div
                  key={app.id}
                  className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-2xs flex flex-col justify-between gap-3 hover:border-teal-300 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        {refCode}
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isVideo
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : 'bg-teal-50 text-[#0f766e] border-teal-200'
                      }`}>
                        {isVideo ? <Video className="size-3" /> : <Building2 className="size-3" />}
                        <span>{isVideo ? 'Visioconférence' : 'Présentiel'}</span>
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-tight">{candidateName}</h3>
                      <p className="text-xs font-semibold text-[#0f766e] mt-0.5">{projectTitle}</p>
                      {(c.email || c.phone) && (
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {c.email}{c.email && c.phone ? ' • ' : ''}{c.phone}
                        </p>
                      )}
                    </div>

                    {prog.instructions && (
                      <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5 leading-snug">
                        <strong className="font-bold">Consigne :</strong> {prog.instructions}
                      </div>
                    )}

                    {(prog.requestedBy || prog.requestedAt) && (
                      <p className="text-[10px] text-slate-400">
                        Programmé {prog.requestedBy ? `par ${prog.requestedBy}` : ''}
                        {prog.requestedAt ? ` le ${new Date(prog.requestedAt).toLocaleDateString('fr-FR')}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                    <Link
                      to={`/candidatures/${app.id}`}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline"
                    >
                      Voir candidature
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAppToSchedule(app);
                        setShowModal(true);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#f06553] hover:bg-[#e05341] text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <span>Établir le rendez-vous</span>
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Onglets rapides : Tous, Planifiés, Réalisés / Historique */}
      {appointments && appointments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFilterStatus('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                filterStatus === 'ALL'
                  ? 'bg-white text-slate-900 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tous ({counts.total})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('PLANIFIE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterStatus === 'PLANIFIE'
                  ? 'bg-white text-blue-700 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="size-1.5 rounded-full bg-blue-500" />
              <span>Planifiés en cours ({counts.planifie})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('PASSED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                filterStatus === 'PASSED'
                  ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span>Réalisés & Historique ({counts.passed})</span>
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        {isLoading ? (
          <div className="p-8 text-center text-slate-500">Chargement...</div>
        ) : (beneficiaries.length === 0 && user?.role !== 'COACH') ? (
          <div className="p-8 sm:p-12 flex flex-col items-center text-center max-w-lg mx-auto">
            <div className="size-16 rounded-full bg-slate-50 border border-slate-200/90 flex items-center justify-center mb-5 text-slate-700 shadow-2xs">
              <CalendarIcon className="size-7 stroke-[1.5]" />
            </div>
            <h2 className="text-xl sm:text-[22px] font-semibold text-slate-800 tracking-tight mb-2.5">
              Planifier un rendez-vous
            </h2>
            <p className="text-slate-600 text-sm sm:text-[14.5px] leading-relaxed mb-7 max-w-sm font-normal">
              Vous devez d'abord créer au moins un bénéficiaire avant de pouvoir planifier un rendez-vous.
            </p>
            <button
              type="button"
              onClick={() => setIsCreateBeneficiaryOpen(true)}
              className="px-7 py-2.5 rounded-md bg-[#f06553] hover:bg-[#e05341] text-white text-sm font-medium shadow-2xs hover:shadow-xs transition-all cursor-pointer"
            >
              Créer un bénéficiaire
            </button>
          </div>
        ) : sortedAppointments.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            {filterStatus === 'PLANIFIE'
              ? 'Aucun rendez-vous actuellement planifié à venir.'
              : filterStatus === 'PASSED'
              ? 'Aucune séance réalisée dans l\'historique.'
              : user?.role === 'COACH'
              ? 'Aucun rendez-vous planifié par le chargé de projet pour le moment. Vos séances programmées apparaîtront ici.'
              : 'Aucun rendez-vous trouvé.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sortedAppointments.map(app => (
              <div key={app.id} className="p-5 hover:bg-slate-50 transition-colors first:rounded-t-xl last:rounded-b-xl relative">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[app.status]}`}>
                        {STATUS_LABELS[app.status]}
                      </span>
                      <h3 className="font-semibold text-slate-800">
                        {app.beneficiary.firstName} {app.beneficiary.lastName}
                      </h3>
                    </div>
                    
                    <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <CalendarIcon className="size-4 text-slate-400" />
                        {new Date(app.datetime).toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="size-4 text-slate-400" />
                        {new Date(app.datetime).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} ({app.duration} min)
                      </div>
                      {app.location && (() => {
                        const lower = app.location.toLowerCase();
                        const isVisio = lower.includes('visio') || lower.includes('meet') || lower.includes('zoom') || lower.includes('teams') || app.location.includes('http');
                        
                        // Nettoyage visuel si balises structurées [EXPERT:...] ou URL brute
                        let cleanLocation = app.location;
                        if (app.location.includes('[EXPERT:') || app.location.includes('[MISSION:')) {
                          const missionMatch = app.location.match(/\[MISSION:(.*?)\]/);
                          const formatMatch = app.location.match(/\[FORMAT:(.*?)\]/);
                          const expertMatch = app.location.match(/\[EXPERT:(.*?)\]/);
                          const parts: string[] = [];
                          if (missionMatch) parts.push(missionMatch[1]);
                          if (formatMatch) parts.push(formatMatch[1]);
                          if (expertMatch) parts.push(`Expert : ${expertMatch[1]}`);
                          if (parts.length > 0) cleanLocation = parts.join(' • ');
                        } else if (isVisio) {
                          cleanLocation = cleanLocation
                            .replace(/\[https?:\/\/[^\s\]]+\]/g, '')
                            .replace(/https?:\/\/[^\s]+/g, '')
                            .replace(/\s*-\s*$/, '')
                            .trim();
                          if (!cleanLocation) cleanLocation = 'Visioconférence';
                        }

                        return (
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isVisio ? (
                              <Video className="size-4 text-[#f06553] shrink-0" />
                            ) : (
                              <MapPin className="size-4 text-slate-400 shrink-0" />
                            )}
                            <span className={`truncate ${isVisio ? "font-medium text-slate-700" : ""}`}>{cleanLocation}</span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {/* Bouton Rejoindre visio : affiché uniquement si la séance est planifiée */}
                    {app.status === 'PLANIFIE' && !app.session && app.location && (() => {
                      const lower = app.location.toLowerCase();
                      const isVisio = lower.includes('visio') || lower.includes('meet') || lower.includes('zoom') || lower.includes('teams') || app.location.includes('http');
                      if (!isVisio) return null;

                      const match = app.location.match(/https?:\/\/[^\s\]]+/);
                      const cleanId = app.id ? app.id.replace(/[^a-zA-Z0-9]/g, '').slice(-8) : 'seance';
                      const url = match ? match[0] : `https://iml-digital.vercel.app/visio/iml-${cleanId}`;

                      return (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#f06553] hover:bg-[#e05341] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap"
                          title="Rejoindre la salle de visioconférence en 1 clic"
                        >
                          <Video className="size-3.5 shrink-0" />
                          <span>Rejoindre</span>
                          <ExternalLink className="size-3 shrink-0 opacity-80" />
                        </a>
                      );
                    })()}

                    {/* Menu d'actions unique compact (Convocation, Modifier, Annuler, Supprimer) */}
                    {!isCoach && (
                      <div className="relative" data-appointment-menu>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(openMenuId === app.id ? null : app.id);
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer shadow-2xs ${
                            openMenuId === app.id 
                              ? 'bg-slate-100 border-slate-300 text-slate-900 ring-2 ring-[#FF5B37]/20' 
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                          title="Actions et options pour ce rendez-vous"
                        >
                          <MoreVertical className="size-3.5 text-slate-500" />
                          <span>Actions</span>
                          <ChevronDown className={`size-3 text-slate-400 transition-transform ${openMenuId === app.id ? 'rotate-180' : ''}`} />
                        </button>

                        {openMenuId === app.id && (
                          <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl shadow-2xl border border-slate-200/90 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                            {/* Action 1 : Convocation Officielle */}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                const isVideo = app.location && (app.location.includes('http') || app.location.toLowerCase().includes('visio'));
                                const coachFullName = app.user ? `${app.user.firstName} ${app.user.lastName}` : (user ? `${user.firstName} ${user.lastName}` : 'Coach IML');
                                setConvocationData({
                                  appointmentId: app.id,
                                  recipientName: `${app.beneficiary.firstName} ${app.beneficiary.lastName}`,
                                  recipientEmail: app.beneficiary.email,
                                  recipientPhone: app.beneficiary.phone,
                                  projectName: app.beneficiary?.projects?.[0]?.name,
                                  datetime: app.datetime,
                                  durationMinutes: app.duration || 60,
                                  sessionType: isVideo ? 'video' : 'in_person',
                                  locationOrUrl: app.location || 'Siège IML Digit, Libreville',
                                  coachName: coachFullName,
                                  coachEmail: app.user?.email,
                                  createdAt: app.createdAt,
                                  initialTab: 'convocation',
                                });
                                setIsConvocationOpen(true);
                              }}
                              className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                            >
                              <FileText className="size-4 text-slate-500 shrink-0" />
                              <span>Lettre de convocation</span>
                            </button>

                            {/* Action 2 : Modifier */}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                handleOpenEditAppt(app);
                              }}
                              className="w-full text-left px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                            >
                              <Pencil className="size-4 text-slate-500 shrink-0" />
                              <span>Modifier la date / heure</span>
                            </button>

                            {/* Séparateur pour actions critiques */}
                            <div className="my-1 border-t border-slate-100" />

                            {/* Action 3 : Annuler */}
                            {app.status === 'PLANIFIE' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  statusMut.mutate({ id: app.id, status: 'ANNULE' });
                                }}
                                className="w-full text-left px-3.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                              >
                                <XCircle className="size-4 text-amber-600 shrink-0" />
                                <span>Annuler le rendez-vous</span>
                              </button>
                            )}

                            {/* Action 4 : Supprimer */}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                if (window.confirm('Confirmez-vous la suppression définitive de ce rendez-vous ?')) {
                                  deleteMut.mutate(app.id);
                                }
                              }}
                              className="w-full text-left px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                            >
                              <Trash2 className="size-4 text-rose-500 shrink-0" />
                              <span>Supprimer définitivement</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Notification de séance terminée / réalisée (style alerte de notification, non un bouton) */}
                {(app.session || app.status === 'REALISE') && (
                  <div className="mt-3 border-l-4 border-l-emerald-500 bg-emerald-50/45 border border-emerald-200/70 rounded-r-xl px-3.5 py-2.5 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-emerald-900">
                        <span className="relative flex size-2">
                          <span className="inline-flex rounded-full size-2 bg-emerald-500" />
                        </span>
                        <span className="font-bold">
                          Notification de suivi : Séance réalisée (
                          {app.session?.durationHours
                            ? `${app.session.durationHours}h`
                            : app.duration
                            ? `${app.duration} min`
                            : '1h'}
                          )
                        </span>
                        <span className="text-emerald-700/80 font-normal hidden sm:inline">
                          — Entretien terminé et comptabilisé dans le parcours
                        </span>
                      </div>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        {new Date(app.datetime).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>

                    {app.session?.summary && (
                      <div className="pt-1.5 border-t border-emerald-200/60 text-slate-700 space-y-1.5">
                        <p className="whitespace-pre-wrap leading-relaxed">
                          <strong className="text-slate-800">Compte-rendu : </strong>
                          {app.session.summary}
                        </p>
                        {app.session.nextActions && (
                          <p className="whitespace-pre-wrap leading-relaxed text-teal-900">
                            <strong className="text-teal-950">Suite à donner : </strong>
                            {app.session.nextActions}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <CreateAppointmentWizardModal 
        key={selectedAppToSchedule?.id || 'manual-appt'}
        isOpen={showModal} 
        onClose={() => {
          setShowModal(false);
          setSelectedAppToSchedule(null);
        }}
        defaultBeneficiaryId={selectedAppToSchedule?.beneficiaryId || undefined}
        defaultApplicationId={selectedAppToSchedule?.id}
        defaultCandidate={selectedAppToSchedule ? {
          applicationId: selectedAppToSchedule.id,
          name: `${selectedAppToSchedule.applicantData?.firstName || ''} ${selectedAppToSchedule.applicantData?.lastName || ''}`.trim() || selectedAppToSchedule.applicantData?.companyName || 'Candidat',
          email: selectedAppToSchedule.applicantData?.email,
          phone: selectedAppToSchedule.applicantData?.phone,
          mode: selectedAppToSchedule.projectData?.interviewProgramming?.mode === 'video' ? 'video' : 'in_person',
        } : undefined}
        onSuccess={async () => {
          const targetApp = selectedAppToSchedule;
          setShowModal(false);
          setSelectedAppToSchedule(null);
          if (targetApp) {
            try {
              const p = targetApp.projectData || {};
              await api(`/applications/${targetApp.id}`, {
                method: 'PATCH',
                body: {
                  projectData: {
                    ...p,
                    interviewProgramming: {
                      ...(p.interviewProgramming || {}),
                      status: 'PLANIFIE',
                      scheduledAt: new Date().toISOString(),
                    },
                  },
                },
              });
              queryClient.invalidateQueries({ queryKey: ['application', targetApp.id] });
            } catch {
              // Le rendez-vous est déjà créé et filtrera automatiquement la file
            }
          }
          queryClient.invalidateQueries({ queryKey: ['applications-to-schedule'] });
          queryClient.invalidateQueries({ queryKey: ['appointments'] });
        }}
      />

      {showSessionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 animate-in fade-in">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            <div className="px-5 py-3.5 bg-[#101f2e] text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#23c3b1]" />
                <h2 className="text-sm font-bold">Clôturer la séance & Saisir le bilan</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSessionModal(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={handleSession} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Durée effective de la séance (en heures)</label>
                <input
                  type="number"
                  name="durationHours"
                  defaultValue={1.5}
                  min={0.25}
                  step={0.25}
                  required
                  className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-[#23c3b1] outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Synthèse des points abordés *</label>
                <textarea
                  name="summary"
                  rows={4}
                  required
                  placeholder="Résumez les avancées, diagnostics et points clés traités durant la séance..."
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-[#23c3b1] outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Prochaines actions & recommandations</label>
                <textarea
                  name="nextActions"
                  rows={3}
                  placeholder="Livrables attendus ou actions à réaliser par le bénéficiaire pour la prochaine étape..."
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-[#23c3b1] outline-none"
                />
              </div>
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSessionModal(null)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={sessionMut.isPending}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold disabled:opacity-50 shadow-2xs cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="size-3.5" />
                  <span>{sessionMut.isPending ? 'Validation...' : 'Valider la séance réalisée'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Avertissement bénéficiaire requis */}
      <BeneficiaryRequiredModal
        isOpen={showRequiredModal}
        onClose={() => setShowRequiredModal(false)}
        onOpenCreateBeneficiary={() => setIsCreateBeneficiaryOpen(true)}
        title="Planifier un rendez-vous"
        message="Vous devez d'abord créer au moins un bénéficiaire avant de pouvoir planifier un rendez-vous."
        icon={CalendarIcon}
      />

      {/* Création directe de bénéficiaire */}
      <CreateBeneficiaryModal
        isOpen={isCreateBeneficiaryOpen}
        onClose={() => setIsCreateBeneficiaryOpen(false)}
        onSuccess={() => {
          setIsCreateBeneficiaryOpen(false);
          setShowModal(true);
        }}
      />

      {/* Modale de visualisation et impression de la convocation officielle */}
      <OfficialConvocationModal
        isOpen={isConvocationOpen}
        onClose={() => setIsConvocationOpen(false)}
        data={convocationData}
      />

      {/* Modale de modification de rendez-vous */}
      {editingAppt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
            <div className="px-5 py-3.5 bg-[#101f2e] text-white flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold">Modifier le rendez-vous</h3>
                <p className="text-[11px] text-slate-300">
                  {editingAppt.beneficiary?.firstName} {editingAppt.beneficiary?.lastName}
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setEditingAppt(null)} 
                className="text-slate-300 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAppt} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Date *</label>
                  <input 
                    type="date" 
                    required 
                    value={editDate} 
                    onChange={(e) => setEditDate(e.target.value)} 
                    className="w-full rounded-md border border-slate-300 p-2 text-xs focus:border-[#23c3b1] outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Heure *</label>
                  <input 
                    type="time" 
                    required 
                    value={editTime} 
                    onChange={(e) => setEditTime(e.target.value)} 
                    className="w-full rounded-md border border-slate-300 p-2 text-xs focus:border-[#23c3b1] outline-none" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Durée (minutes)</label>
                <select 
                  value={editDuration} 
                  onChange={(e) => setEditDuration(Number(e.target.value))} 
                  className="w-full rounded-md border border-slate-300 p-2 text-xs focus:border-[#23c3b1] outline-none bg-white"
                >
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>1 heure (60 min)</option>
                  <option value={90}>1 heure 30 (90 min)</option>
                  <option value={120}>2 heures (120 min)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Lieu ou Lien Visioconférence</label>
                <input 
                  type="text" 
                  value={editLocation} 
                  onChange={(e) => setEditLocation(e.target.value)} 
                  placeholder="Ex : Visioconférence [https://iml-digital.vercel.app/visio/iml-...] ou Siège IML Digit" 
                  className="w-full rounded-md border border-slate-300 p-2 text-xs focus:border-[#23c3b1] outline-none" 
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
                <button 
                  type="button" 
                  onClick={() => setEditingAppt(null)} 
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-md text-xs font-medium"
                >
                  Annuler
                </button>
                <button 
                  type="submit" 
                  disabled={editMut.isPending} 
                  className="px-4 py-2 bg-[#23c3b1] hover:bg-[#1db09e] text-white rounded-md text-xs font-bold disabled:opacity-50 shadow-2xs"
                >
                  {editMut.isPending ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
