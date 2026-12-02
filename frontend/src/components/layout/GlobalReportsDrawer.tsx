import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquare,
  User,
  Video,
  X,
} from 'lucide-react';

interface GlobalReportsDrawerProps {
  isOpen: boolean;
  notes: any[];
  unreadNoteIds: string[];
  appointments: any[];
  readAppointmentIds?: string[];
  onMarkAppointmentRead?: (apptId: string) => void;
  onMarkNoteRead: (noteId: string) => void;
  onClose: () => void;
}

export default function GlobalReportsDrawer({
  isOpen,
  notes,
  unreadNoteIds,
  appointments,
  readAppointmentIds = [],
  onMarkAppointmentRead,
  onMarkNoteRead,
  onClose,
}: GlobalReportsDrawerProps) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'reports' | 'appointments'>('reports');

  if (!isOpen || typeof document === 'undefined') return null;

  const sortedAppointments = [...(appointments || [])].sort(
    (a, b) => new Date(b.datetime || 0).getTime() - new Date(a.datetime || 0).getTime()
  );

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end">
      {/* Fond semi-transparent : fermeture au clic extérieur */}
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px] transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Tiroir coulissant de droite vers la gauche */}
      <aside className="relative w-full max-w-sm bg-white h-screen shadow-2xl z-10 flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
        {/* En-tête */}
        <div className="p-4 bg-gradient-to-r from-[#14233c] to-[#1a3348] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-[#f06553] text-white flex items-center justify-center shadow-xs">
              <MessageSquare className="size-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">Comptes-rendus &amp; RDV</h3>
              <p className="text-[10px] text-slate-300">Messages de rendez-vous &amp; comptes-rendus envoyés</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-7 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Fermer les comptes-rendus"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Onglets Comptes-rendus / Messages RDV */}
        <div className="grid grid-cols-2 gap-1 p-2 bg-slate-100 border-b border-slate-200 shrink-0 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="size-3.5 text-[#23c3b1]" />
            <span>Comptes-rendus</span>
            <span className="px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[10px] font-black leading-none">
              {notes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('appointments')}
            className={`py-2 px-2 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'appointments'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="size-3.5 text-[#f06553]" />
            <span>Messages RDV</span>
            <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-[#f06553] text-[10px] font-black leading-none">
              {sortedAppointments.length}
            </span>
          </button>
        </div>

        {/* Corps défilable */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/40">
          {activeTab === 'reports' ? (
            notes.length === 0 ? (
              <div className="py-12 px-4 text-center text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl bg-white">
                <BookOpen className="size-8 mx-auto text-slate-300" />
                <p className="text-xs font-bold text-slate-700">Aucun compte-rendu envoyé</p>
                <p className="text-[11px] text-slate-400">
                  Les comptes-rendus rédigés par les coachs apparaîtront ici en temps réel.
                </p>
              </div>
            ) : (
              notes.map((n: any) => {
                const isUnread = unreadNoteIds.includes(n.id);
                const authorName = `${n.author?.firstName || 'Coach'} ${n.author?.lastName || ''}`.trim();
                const benName = `${n.beneficiary?.firstName || ''} ${n.beneficiary?.lastName || ''}`.trim() || 'Bénéficiaire';
                const compName = n.beneficiary?.projects?.[0]?.name || n.beneficiary?.companyName;
                const d = new Date(n.createdAt || n.sessionDate);
                const dateLabel = isNaN(d.getTime())
                  ? 'Récent'
                  : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

                return (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 bg-white shadow-2xs transition-colors ${
                      isUnread ? 'border-[#23c3b1] ring-1 ring-[#23c3b1]/20' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">
                        {n.topic || 'Compte-rendu'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] text-slate-400 font-medium">{dateLabel}</span>
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => onMarkNoteRead(n.id)}
                            title="Marquer comme lu"
                            className="text-[#23c3b1] hover:text-[#178578] cursor-pointer"
                          >
                            <CheckCircle2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-slate-900">
                        {benName}
                        {compName ? <span className="font-normal text-slate-500"> ({compName})</span> : null}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Envoyé par : <strong className="text-slate-700">{authorName}</strong>
                      </div>
                    </div>

                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 whitespace-pre-line leading-relaxed">
                      {n.content}
                    </div>

                    {n.nextSteps && (
                      <div className="text-[11px] bg-teal-50/70 border border-teal-100 rounded-lg p-2.5 text-teal-950">
                        <span className="font-bold block text-teal-900 mb-0.5">Suites &amp; engagements :</span>
                        <span>{n.nextSteps}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (isUnread) onMarkNoteRead(n.id);
                          onClose();
                          if (n.beneficiary?.id) {
                            navigate(`/beneficiaires/${n.beneficiary.id}?tab=suivi`);
                          } else {
                            navigate('/notes-suivi');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#102a43] hover:bg-[#193a5c] text-white text-[11px] font-bold cursor-pointer transition-colors"
                      >
                        <span>Ouvrir le dossier</span>
                        <ExternalLink className="size-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : sortedAppointments.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl bg-white">
              <Calendar className="size-8 mx-auto text-slate-300" />
              <p className="text-xs font-bold text-slate-700">Aucun rendez-vous planifié</p>
              <p className="text-[11px] text-slate-400">
                Les convocations et messages de rendez-vous s&apos;afficheront ici.
              </p>
            </div>
          ) : (
            sortedAppointments.map((appt: any) => {
              const d = new Date(appt.datetime);
              const dateLabel = isNaN(d.getTime())
                ? 'Date à confirmer'
                : d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
              const timeLabel = isNaN(d.getTime())
                ? ''
                : d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
              const benName = `${appt.beneficiary?.firstName || ''} ${appt.beneficiary?.lastName || ''}`.trim() || 'Bénéficiaire';
              const companyName = appt.beneficiary?.projects?.[0]?.name;
              const coachName = `${appt.user?.firstName || ''} ${appt.user?.lastName || ''}`.trim() || 'Coach IML';
              const isVideo = /visio|meet|zoom|teams|http/i.test(appt.location || '');
              const isApptUnread = !readAppointmentIds.includes(appt.id);

              return (
                <div
                  key={appt.id}
                  className={`rounded-xl border bg-white p-3.5 space-y-2 shadow-2xs ${
                    isApptUnread ? 'border-[#23c3b1]/60 ring-1 ring-[#23c3b1]/15' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#178578]">
                      {isApptUnread && <span className="size-1.5 rounded-full bg-[#f06553] shrink-0" />}
                      <Clock className="size-3" />
                      {dateLabel} {timeLabel ? `• ${timeLabel}` : ''} ({appt.duration || 60} min)
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${isVideo ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {isVideo ? 'Visio' : 'Présentiel'}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-slate-900">
                    {benName}
                    {companyName ? <span className="font-normal text-slate-500"> ({companyName})</span> : null}
                  </div>

                  <div className="text-[11px] text-slate-600 flex items-center gap-1">
                    <User className="size-3 text-slate-400 shrink-0" />
                    <span>Coach référent : <strong>{coachName}</strong></span>
                  </div>

                  <div className="text-[11px] text-slate-600 flex items-start gap-1.5 bg-slate-50 border border-slate-200/70 rounded-lg p-2">
                    {isVideo ? (
                      <Video className="size-3.5 text-indigo-500 shrink-0 mt-0.5" />
                    ) : (
                      <MapPin className="size-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <span className="break-all">{appt.location || 'Siège IML Digit - Libreville'}</span>
                  </div>

                  {appt.session?.notes && (
                    <div className="text-[11px] text-slate-700 bg-teal-50/50 border border-teal-100 rounded-lg p-2 whitespace-pre-line">
                      {appt.session.notes}
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onMarkAppointmentRead?.(appt.id);
                        onClose();
                        if (appt.beneficiary?.id) {
                          navigate(`/beneficiaires/${appt.beneficiary.id}`);
                        } else {
                          navigate('/agendas');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      <span>Voir la fiche</span>
                      <ExternalLink className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pied de tiroir */}
        <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/notes-suivi');
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#f06553] hover:bg-[#e05341] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            Voir tous les comptes-rendus →
          </button>
        </div>
      </aside>
    </div>,
    document.body
  );
}
