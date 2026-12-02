import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  User,
  Video,
  X,
} from 'lucide-react';

interface GlobalCalendarDrawerProps {
  isOpen: boolean;
  appointments: any[];
  readAppointmentIds: string[];
  onMarkAppointmentRead: (apptId: string) => void;
  onClose: () => void;
}

export default function GlobalCalendarDrawer({
  isOpen,
  appointments,
  readAppointmentIds,
  onMarkAppointmentRead,
  onClose,
}: GlobalCalendarDrawerProps) {
  const navigate = useNavigate();
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const tomorrow = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return d;
  }, [today]);

  const [viewDate, setViewDate] = useState<Date>(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date(today));

  const monthTitleRaw = viewDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const monthTitle = monthTitleRaw.charAt(0).toUpperCase() + monthTitleRaw.slice(1);

  const monthAppointments = useMemo(() => {
    return (appointments || [])
      .filter((a: any) => {
        if (!a?.datetime) return false;
        const d = new Date(a.datetime);
        return d.getFullYear() === viewDate.getFullYear() && d.getMonth() === viewDate.getMonth();
      })
      .sort((a: any, b: any) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
  }, [appointments, viewDate]);

  const eventDayKeys = useMemo(() => {
    const set = new Set<string>();
    (appointments || []).forEach((a: any) => {
      if (!a?.datetime) return;
      const d = new Date(a.datetime);
      if (!isNaN(d.getTime())) set.add(d.toDateString());
    });
    return set;
  }, [appointments]);

  const calendarGridDays = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = firstDayOfMonth.getDay();
    const startDate = new Date(year, month, 1 - startOffset);

    const days: Array<{
      date: Date;
      dayNumber: number;
      currentMonth: boolean;
      isToday: boolean;
      isTomorrow: boolean;
      isSelected: boolean;
      hasEvents: boolean;
    }> = [];

    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      const key = d.toDateString();
      days.push({
        date: d,
        dayNumber: d.getDate(),
        currentMonth: d.getMonth() === month,
        isToday: key === today.toDateString(),
        isTomorrow: key === tomorrow.toDateString(),
        isSelected: key === selectedDate.toDateString(),
        hasEvents: eventDayKeys.has(key),
      });
    }
    return days;
  }, [viewDate, selectedDate, today, tomorrow, eventDayKeys]);

  const selectedDayAppointments = useMemo(() => {
    const targetKey = selectedDate.toDateString();
    return (appointments || [])
      .filter((a: any) => a?.datetime && new Date(a.datetime).toDateString() === targetKey)
      .sort((a: any, b: any) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
  }, [appointments, selectedDate]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isSelectedToday = selectedDate.toDateString() === today.toDateString();
  const isSelectedTomorrow = selectedDate.toDateString() === tomorrow.toDateString();
  const selectedWeekdayRaw = selectedDate.toLocaleDateString('fr-FR', { weekday: 'long' });
  const selectedWeekday = selectedWeekdayRaw.charAt(0).toUpperCase() + selectedWeekdayRaw.slice(1);
  const selectedFullDate = selectedDate.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const handleSelectToday = () => {
    setSelectedDate(new Date(today));
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
  };

  const handleSelectTomorrow = () => {
    setSelectedDate(new Date(tomorrow));
    setViewDate(new Date(tomorrow.getFullYear(), tomorrow.getMonth(), 1));
  };

  const renderAppointmentCard = (appt: any) => {
    const d = new Date(appt.datetime);
    const dateLabel = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const timeLabel = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const benName = `${appt.beneficiary?.firstName || ''} ${appt.beneficiary?.lastName || ''}`.trim() || 'Bénéficiaire';
    const companyName = appt.beneficiary?.projects?.[0]?.name;
    const coachName = `${appt.user?.firstName || ''} ${appt.user?.lastName || ''}`.trim() || 'Coach IML';
    const isVideo = /visio|meet|zoom|teams|http/i.test(appt.location || '');
    const isUnread = !readAppointmentIds.includes(appt.id);

    return (
      <button
        key={appt.id}
        type="button"
        onClick={() => {
          onMarkAppointmentRead(appt.id);
          onClose();
          if (appt.beneficiary?.id) {
            navigate(`/beneficiaires/${appt.beneficiary.id}`);
          } else {
            navigate('/agendas');
          }
        }}
        className={`w-full text-left p-3 rounded-xl border transition-all space-y-1.5 cursor-pointer shadow-2xs ${
          isUnread
            ? 'border-[#23c3b1]/60 bg-teal-50/15 hover:bg-teal-50/35'
            : 'border-slate-200 bg-white hover:border-[#23c3b1] hover:bg-teal-50/20'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#178578]">
            {isUnread && <span className="size-1.5 rounded-full bg-[#f06553] shrink-0" />}
            <Clock className="size-3" />
            {dateLabel} • {timeLabel} ({appt.duration || 60} min)
          </span>
          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${isVideo ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {isVideo ? 'Visio' : 'Présentiel'}
          </span>
        </div>
        <div className="text-xs font-bold text-slate-900 truncate">
          {benName}
          {companyName ? <span className="font-normal text-slate-500"> ({companyName})</span> : null}
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 truncate">
            <User className="size-3 text-slate-400 shrink-0" />
            Coach : {coachName}
          </span>
          <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
            {isVideo ? <Video className="size-3 text-indigo-500 shrink-0" /> : <MapPin className="size-3 text-emerald-600 shrink-0" />}
            {appt.location || 'IML Digit'}
          </span>
        </div>
      </button>
    );
  };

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
            <div className="size-8 rounded-lg bg-[#23c3b1] text-white flex items-center justify-center shadow-xs">
              <Calendar className="size-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">Mon calendrier</h3>
              <p className="text-[10px] text-slate-300">Programmes &amp; rendez-vous planifiés</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectToday}
              className="px-2 py-1 rounded text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-teal-300 transition-colors cursor-pointer"
            >
              Aujourd&apos;hui
            </button>
            <button
              type="button"
              onClick={onClose}
              className="size-7 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Fermer le calendrier"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Corps défilable */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-slate-50 border border-slate-200/80 rounded-lg py-2 px-3 text-center text-xs text-slate-700 font-semibold">
            {monthAppointments.length === 0
              ? `Aucun rendez-vous en ${monthTitle}`
              : `${monthAppointments.length} programme${monthAppointments.length > 1 ? 's' : ''} planifié${monthAppointments.length > 1 ? 's' : ''} en ${monthTitle}`}
          </div>

          {/* Raccourcis Aujourd'hui / Demain */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleSelectToday}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
                isSelectedToday
                  ? 'bg-[#23c3b1] text-white border-[#23c3b1] shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <span className={`size-1.5 rounded-full ${isSelectedToday ? 'bg-white' : 'bg-[#23c3b1]'}`} />
              <span>Aujourd&apos;hui</span>
            </button>

            <button
              type="button"
              onClick={handleSelectTomorrow}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
                isSelectedTomorrow
                  ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <span className={`size-1.5 rounded-full ${isSelectedTomorrow ? 'bg-white' : 'bg-amber-500'}`} />
              <span>Demain</span>
            </button>
          </div>

          {/* Navigation des mois */}
          <div className="flex items-center justify-between pt-1 px-1">
            <button
              type="button"
              onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))}
              title="Mois précédent"
              className="size-7 rounded-full border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-sm font-bold text-slate-800 tracking-wide">{monthTitle}</span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))}
              title="Mois suivant"
              className="size-7 rounded-full border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Jours de la semaine */}
          <div className="grid grid-cols-7 text-center text-[10px] text-slate-400 font-semibold select-none">
            <span>dim.</span>
            <span>lun.</span>
            <span>mar.</span>
            <span>mer.</span>
            <span>jeu.</span>
            <span>ven.</span>
            <span>sam.</span>
          </div>

          {/* Grille calendrier */}
          <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
            {calendarGridDays.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedDate(item.date);
                  if (!item.currentMonth) {
                    setViewDate(new Date(item.date.getFullYear(), item.date.getMonth(), 1));
                  }
                }}
                className={`size-7 mx-auto rounded-full flex flex-col items-center justify-center text-xs transition-all relative cursor-pointer ${
                  item.isSelected
                    ? 'bg-[#23c3b1] text-white font-bold shadow-xs'
                    : item.isToday
                    ? 'border-2 border-[#23c3b1] text-[#1b9a8c] font-bold bg-[#23c3b1]/10 hover:bg-[#23c3b1]/20'
                    : item.isTomorrow
                    ? 'border-2 border-amber-400 text-amber-800 font-bold bg-amber-50 hover:bg-amber-100'
                    : item.currentMonth
                    ? 'text-slate-700 hover:bg-slate-100'
                    : 'text-slate-300 hover:text-slate-500'
                }`}
              >
                <span>{item.dayNumber}</span>
                {item.hasEvents && (
                  <span
                    className={`size-1 rounded-full absolute bottom-0.5 ${
                      item.isSelected ? 'bg-white' : 'bg-[#f06553]'
                    }`}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Rendez-vous du jour sélectionné */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              {isSelectedToday && (
                <span className="px-1.5 py-0.5 text-[9px] font-semibold rounded bg-[#23c3b1]/15 text-[#1b9a8c] uppercase tracking-wider">
                  Aujourd&apos;hui
                </span>
              )}
              {isSelectedTomorrow && (
                <span className="px-1.5 py-0.5 text-[9px] font-semibold rounded bg-amber-100 text-amber-800 uppercase tracking-wider">
                  Demain
                </span>
              )}
              <span>{selectedWeekday} {selectedDate.getDate()}</span>
            </div>

            {selectedDayAppointments.length === 0 ? (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-600 flex items-start gap-2">
                <Info className="size-4 text-slate-400 shrink-0 mt-0.5" />
                <span>Aucun rendez-vous le {selectedFullDate}.</span>
              </div>
            ) : (
              <div className="space-y-2">{selectedDayAppointments.map(renderAppointmentCard)}</div>
            )}
          </div>

          {/* Tous les rendez-vous planifiés du mois */}
          {monthAppointments.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Planifiés en {monthTitle} ({monthAppointments.length})
              </div>
              <div className="space-y-2">{monthAppointments.map(renderAppointmentCard)}</div>
            </div>
          )}
        </div>

        {/* Pied de tiroir */}
        <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/agendas');
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#23c3b1] hover:bg-[#1ba898] text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
          >
            Ouvrir la page Planification &amp; RDV →
          </button>
        </div>
      </aside>
    </div>,
    document.body
  );
}
