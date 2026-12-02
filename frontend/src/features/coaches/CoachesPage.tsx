import { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  Plus, 
  ChevronDown, 
  ChevronLeft, 
  ChevronRight, 
  ArrowDown, 
  ArrowUp,
  Crown,
  User as UserIcon,
  X,
  Users,
  CheckCircle2,
  Edit3,
  Trash2,
  AlertTriangle,
  KeyRound,
  RefreshCw,
  Mail,
  Loader2,
  Copy
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { api } from '../../lib/api';

function generateTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits)];
  for (let i = 0; i < 5; i++) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return `Iml-${chars.join('')}`;
}

interface CoachItem {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'COACH';
  roleLabel: string;
  language: string;
  createdAt: string;
  activeBeneficiariesCount: number;
  groupsCount: number;
  lastLogin: string;
  isOwner?: boolean;
}

export default function CoachesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // 1. Utilisateurs réels et bénéficiaires synchronisés depuis le serveur
  const { data: usersRes, refetch: refetchUsers } = useQuery({
    queryKey: ['team-users-list'],
    queryFn: () => api<{ items: any[] }>('/users?pageSize=100').catch(() => null),
  });

  const { data: beneficiariesRes } = useQuery({
    queryKey: ['coach-beneficiaries-counts'],
    queryFn: () => api<{ items: any[] }>('/beneficiaries?pageSize=100').catch(() => ({ items: [] })),
  });

  const [coaches, setCoaches] = useState<CoachItem[]>(() => {
    try {
      localStorage.removeItem('iml_coaches_list_v4');
      localStorage.removeItem('iml_coaches_only_v2');
    } catch {
      // ignore
    }
    return [];
  });

  // Synchronisation avec les utilisateurs renvoyés par l'API (strictement rôles COACH)
  useEffect(() => {
    if (usersRes?.items) {
      const benItems = beneficiariesRes?.items || [];
      const serverCoaches = usersRes.items
        .filter((u: any) => {
          const code = u.role?.code || u.role;
          return code === 'COACH';
        })
        .map((u: any) => {
          const assignedCount = benItems.filter(
            (b: any) =>
              Array.isArray(b.assignments) &&
              b.assignments.some((a: any) => a.user?.id === u.id || a.user?.email === u.email)
          ).length;

          return {
            id: u.id,
            name: `${u.firstName || ''} ${u.lastName || ''}`.trim().toUpperCase() || u.email.toUpperCase(),
            email: u.email,
            phone: u.phone || '',
            role: 'COACH' as const,
            roleLabel: "Coach Référent & Mentor",
            language: 'Français',
            createdAt: u.createdAt ? new Date(u.createdAt).toLocaleDateString('fr-FR') : '—',
            activeBeneficiariesCount: assignedCount,
            groupsCount: 0,
            lastLogin: u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('fr-FR') : 'Récemment',
            isOwner: u.email === user?.email
          };
        });
      setCoaches(serverCoaches);
    }
  }, [usersRes, beneficiariesRes, user]);

  // Recherche textuelle
  const [searchTerm, setSearchTerm] = useState('');

  // Tri
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Colonnes visibles
  const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({
    name: true,
    language: true,
    email: true,
    phone: true,
    createdAt: true,
    activeBeneficiaries: true,
    groups: true,
    lastLogin: true,
  });

  // Modal d'ajout de coach
  const [isAddCoachOpen, setIsAddCoachOpen] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLanguage, setNewLanguage] = useState('Français');
  const [newTempPassword, setNewTempPassword] = useState(() => generateTempPassword());
  const [sendAccessEmail, setSendAccessEmail] = useState(true);
  const [isCreatingCoach, setIsCreatingCoach] = useState(false);

  // Modal de modification d'un coach depuis la liste
  const [isEditCoachOpen, setIsEditCoachOpen] = useState(false);
  const [coachToEdit, setCoachToEdit] = useState<CoachItem | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLanguage, setEditLanguage] = useState('Français');

  // Modal de suppression d'un coach depuis la liste
  const [isDeleteCoachOpen, setIsDeleteCoachOpen] = useState(false);
  const [coachToDelete, setCoachToDelete] = useState<CoachItem | null>(null);

  // Modal de renvoi des accès par e-mail (mot de passe temporaire)
  const [coachToSendAccess, setCoachToSendAccess] = useState<CoachItem | null>(null);
  const [isSendingAccess, setIsSendingAccess] = useState(false);
  const [accessFallbackPassword, setAccessFallbackPassword] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (toastMessage) {
      const t = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(t);
    }
  }, [toastMessage]);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Filtrage et tri
  const filteredCoaches = useMemo(() => {
    let result = coaches.filter(c => c.role === 'COACH');

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(c => 
        c.name.toLowerCase().includes(q) || 
        c.email.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q))
      );
    }

    result.sort((a, b) => {
      return sortOrder === 'desc' 
        ? b.createdAt.localeCompare(a.createdAt) 
        : a.createdAt.localeCompare(b.createdAt);
    });

    return result;
  }, [coaches, searchTerm, sortOrder]);

  const total = filteredCoaches.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const displayedCoaches = filteredCoaches.slice((page - 1) * pageSize, page * pageSize);

  // Création d'un nouveau coach
  const handleCreateCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirstName.trim() || !newLastName.trim() || !newEmail.trim()) return;

    const fullName = `${newFirstName.trim()} ${newLastName.trim()}`.toUpperCase();
    const today = new Date();
    const formattedDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
    const emailNormalized = newEmail.trim().toLowerCase();
    const tempPwd = newTempPassword.trim() || generateTempPassword();

    setIsCreatingCoach(true);
    try {
      const res = await api<{ user: any; emailSent?: boolean; emailMessage?: string }>('/users', {
        method: 'POST',
        body: {
          firstName: newFirstName.trim(),
          lastName: newLastName.trim(),
          email: emailNormalized,
          phone: newPhone.trim() || undefined,
          role: 'COACH',
          temporaryPassword: tempPwd,
          sendWelcomeEmail: sendAccessEmail
        }
      });

      const createdCoach: CoachItem = {
        id: res.user?.id || `coach-${Date.now()}`,
        name: fullName,
        email: emailNormalized,
        phone: newPhone.trim(),
        role: 'COACH',
        roleLabel: "Coach Référent & Mentor",
        language: newLanguage,
        createdAt: formattedDate,
        activeBeneficiariesCount: 0,
        groupsCount: 0,
        lastLogin: 'Jamais',
        isOwner: false
      };

      setCoaches(prev => [createdCoach, ...prev]);
      queryClient.invalidateQueries({ queryKey: ['team-users-list'] });
      queryClient.invalidateQueries({ queryKey: ['beneficiary-options'] });

      if (sendAccessEmail && res.emailSent) {
        setToastMessage(`✓ Coach enregistré et identifiants envoyés par e-mail à ${emailNormalized}`);
      } else if (sendAccessEmail && !res.emailSent) {
        setToastMessage(`✓ Coach ${fullName} créé (e-mail non envoyé : transmettez-lui le mot de passe ${tempPwd})`);
      } else {
        setToastMessage(`✓ Coach enregistré avec succès : ${fullName}`);
      }

      setNewFirstName('');
      setNewLastName('');
      setNewEmail('');
      setNewPhone('');
      setNewTempPassword(generateTempPassword());
      setSendAccessEmail(true);
      setIsAddCoachOpen(false);
    } catch (err: any) {
      alert(err?.message || "Erreur lors de l'enregistrement du coach sur le serveur.");
    } finally {
      setIsCreatingCoach(false);
    }
  };

  // Ouverture modale modification
  const handleOpenEdit = (c: CoachItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setCoachToEdit(c);
    const parts = c.name.split(' ');
    setEditFirstName(parts[0] || '');
    setEditLastName(parts.slice(1).join(' ') || '');
    setEditEmail(c.email);
    setEditPhone(c.phone || '');
    setEditLanguage(c.language || 'Français');
    setIsEditCoachOpen(true);
  };

  // Enregistrement modification
  const handleSaveEditCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coachToEdit || !editFirstName.trim() || !editLastName.trim() || !editEmail.trim()) return;
    const updatedName = `${editFirstName.trim()} ${editLastName.trim()}`.toUpperCase();
    const updatedEmail = editEmail.trim().toLowerCase();
    const updatedPhone = editPhone.trim();

    setCoaches(prev => prev.map(c => c.id === coachToEdit.id ? {
      ...c,
      name: updatedName,
      email: updatedEmail,
      phone: updatedPhone,
      language: editLanguage
    } : c));

    try {
      if (coachToEdit.id && !coachToEdit.id.startsWith('coach-')) {
        await api(`/users/${coachToEdit.id}`, {
          method: 'PATCH',
          body: {
            firstName: editFirstName.trim(),
            lastName: editLastName.trim(),
            email: updatedEmail,
            phone: updatedPhone || null,
          }
        });
        queryClient.invalidateQueries({ queryKey: ['team-users-list'] });
        queryClient.invalidateQueries({ queryKey: ['beneficiary-options'] });
      }
    } catch (err: any) {
      console.error('Erreur modification coach:', err);
    }

    setToastMessage(`✓ Informations du coach ${updatedName} modifiées avec succès`);
    setIsEditCoachOpen(false);
    setCoachToEdit(null);
  };

  // Ouverture modale suppression
  const handleOpenDelete = (c: CoachItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setCoachToDelete(c);
    setIsDeleteCoachOpen(true);
  };

  // Confirmation suppression
  const handleConfirmDelete = async () => {
    if (!coachToDelete) return;
    try {
      if (coachToDelete.id && !coachToDelete.id.startsWith('coach-')) {
        await api(`/users/${coachToDelete.id}`, { method: 'DELETE' });
      }
      setCoaches(prev => prev.filter(c => c.id !== coachToDelete.id));
      queryClient.invalidateQueries({ queryKey: ['team-users-list'] });
      queryClient.invalidateQueries({ queryKey: ['beneficiary-options'] });
      await refetchUsers();
      setToastMessage(`✓ Le coach ${coachToDelete.name} a été définitivement supprimé`);
      setIsDeleteCoachOpen(false);
      setCoachToDelete(null);
    } catch (err: any) {
      alert(err?.message || "Erreur lors de la suppression du coach.");
    }
  };

  // Ouverture et confirmation du renvoi d'accès par e-mail
  const handleOpenSendAccess = (c: CoachItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setAccessFallbackPassword(null);
    setCoachToSendAccess(c);
  };

  const handleConfirmSendAccess = async () => {
    if (!coachToSendAccess) return;
    setIsSendingAccess(true);
    try {
      const res = await api<{ success: boolean; emailSent: boolean; emailMessage?: string; temporaryPassword: string }>(
        `/users/${coachToSendAccess.id}/reset-password`,
        {
          method: 'POST',
          body: { sendEmail: true }
        }
      );
      if (res.emailSent) {
        setToastMessage(`✓ Nouveaux identifiants générés et envoyés par e-mail à ${coachToSendAccess.email}`);
        setCoachToSendAccess(null);
      } else {
        setAccessFallbackPassword(res.temporaryPassword);
      }
    } catch (err: any) {
      alert(err?.message || "Erreur lors de la génération ou de l'envoi des accès.");
    } finally {
      setIsSendingAccess(false);
    }
  };

  return (
    <div className="w-full space-y-3 font-sans text-slate-800">
      
      {/* Toast de confirmation */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
          <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* =========================================================================
          1. TITRE PRINCIPAL
         ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-[23px] font-normal text-slate-800 tracking-tight">
            Coachs
          </h1>
        </div>
      </div>

      {/* =========================================================================
          2. BARRE SUPÉRIEURE DE CONTRÔLE (Colonnes en corail à gauche | Recherche, + Ajouter un coach, Pagination à droite)
         ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        
        {/* Gauche : Bouton sélecteur Colonnes (texte corail comme sur la capture) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsColumnsDropdownOpen(!isColumnsDropdownOpen)}
            className="w-40 px-3 py-1.5 rounded border border-slate-200 bg-white text-xs text-[#f06553] font-normal hover:bg-slate-50 flex items-center justify-between shadow-2xs transition-colors cursor-pointer"
          >
            <span>Colonnes</span>
            <ChevronDown className="size-3 text-[#f06553]" />
          </button>

          {/* Menu déroulant des colonnes */}
          {isColumnsDropdownOpen && (
            <div 
              className="absolute left-0 top-full mt-1 w-52 bg-white border border-slate-200 rounded-md shadow-lg p-2 z-30 text-xs text-slate-700 space-y-1 animate-in fade-in zoom-in-95 duration-100"
              onMouseLeave={() => setIsColumnsDropdownOpen(false)}
            >
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.name}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, name: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Nom</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.language}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, language: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Langue</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.email}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, email: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Email</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.phone}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, phone: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Téléphone</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.createdAt}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, createdAt: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Date de création</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.activeBeneficiaries}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, activeBeneficiaries: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Bénéficiaire actif</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.groups}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, groups: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Groupes</span>
              </label>
              <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={visibleColumns.lastLogin}
                  onChange={(e) => setVisibleColumns(c => ({ ...c, lastLogin: e.target.checked }))}
                  className="rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span>Dernière connexion</span>
              </label>
            </div>
          )}
        </div>

        {/* Droite : Champ de recherche + Bouton corail + Ajouter un coach + Pagination compacte */}
        <div className="flex items-center gap-2.5">
          
          {/* Recherche */}
          <div className="relative">
            <Search className="size-3.5 text-[#23c3b1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher"
              className="w-48 sm:w-56 pl-8 pr-3 py-1.5 rounded border border-slate-200 bg-white text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:border-[#23c3b1]"
            />
          </div>

          {/* Bouton corail Ajouter un coach */}
          <button
            type="button"
            onClick={() => {
              setNewTempPassword(generateTempPassword());
              setSendAccessEmail(true);
              setIsAddCoachOpen(true);
            }}
            className="px-3.5 py-1.5 rounded-md bg-[#f06553] hover:bg-[#e05341] text-white text-xs font-normal flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="size-3.5" />
            <span>Ajouter un coach</span>
          </button>

          {/* Pagination compacte 1 / 1 < > */}
          <div className="flex items-center gap-1.5 pl-2 text-xs text-slate-600">
            <span>{page} / {totalPages}</span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(p => p - 1)}
              className="size-6 rounded bg-slate-200/80 hover:bg-slate-300 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer text-slate-700"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(p => p + 1)}
              className="size-6 rounded bg-slate-200/80 hover:bg-slate-300 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer text-slate-700"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>

        </div>

      </div>

      {/* =========================================================================
          3. TABLE DES COACHS (Identique à la capture d'écran fournie avec actions directes)
         ========================================================================= */}
      <div className="bg-white rounded border border-slate-200 overflow-x-auto min-h-[160px] flex flex-col justify-between">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-normal text-slate-600 bg-slate-50/70">
              {visibleColumns.name && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[150px]">
                  Nom
                </th>
              )}
              {visibleColumns.language && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[75px]">
                  Langue
                </th>
              )}
              {visibleColumns.email && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[150px]">
                  Email
                </th>
              )}
              {visibleColumns.phone && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[115px]">
                  Téléphone
                </th>
              )}
              {visibleColumns.createdAt && (
                <th 
                  onClick={() => setSortOrder(o => o === 'desc' ? 'asc' : 'desc')}
                  className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[100px] cursor-pointer select-none hover:text-slate-900"
                >
                  <div className="flex items-center gap-1">
                    <span>Date de création</span>
                    {sortOrder === 'desc' ? (
                      <ArrowDown className="size-3 text-slate-700 stroke-[2]" />
                    ) : (
                      <ArrowUp className="size-3 text-slate-700 stroke-[2]" />
                    )}
                  </div>
                </th>
              )}
              {visibleColumns.activeBeneficiaries && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[90px]">
                  Bénéficiaire actif
                </th>
              )}
              {visibleColumns.groups && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[65px]">
                  Groupes
                </th>
              )}
              {visibleColumns.lastLogin && (
                <th className="py-2.5 px-3 font-normal text-slate-700 border-r border-slate-200 min-w-[105px]">
                  Dernière connexion
                </th>
              )}
              <th className="py-2.5 px-3 font-normal text-slate-700 min-w-[110px] text-center">
                Actions
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-xs">
            {displayedCoaches.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  <div className="max-w-md mx-auto space-y-1.5">
                    <p className="text-sm font-medium text-slate-600">Aucun coach enregistré</p>
                    <p className="text-xs text-slate-400">
                      L'équipe de coaching est actuellement vide. Cliquez sur « + Ajouter un coach » pour enregistrer un nouveau membre.
                    </p>
                  </div>
                </td>
              </tr>
            )}
            {displayedCoaches.map((c) => (
              <tr 
                key={c.id} 
                onClick={() => navigate(`/coachs/${c.id}`)}
                className="transition-colors hover:bg-slate-50 cursor-pointer group"
              >
                {visibleColumns.name && (
                  <td className="py-2.5 px-3 font-normal text-slate-800 border-r border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {/* Couronne dorée pour le compte propriétaire */}
                        {c.isOwner && (
                          <Crown className="size-3.5 text-amber-500 fill-amber-400 shrink-0" />
                        )}
                        {/* Avatar avec contour de silhouette */}
                        <div className="size-6 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                          <UserIcon className="size-3.5 text-slate-400" />
                        </div>
                        <div className="flex flex-col py-0.5">
                          <span className="font-medium text-slate-800 tracking-tight leading-snug group-hover:text-[#f06553] transition-colors">
                            {c.name}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="size-3 text-slate-400 shrink-0" />
                    </div>
                  </td>
                )}

                {visibleColumns.language && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100">
                    {c.language}
                  </td>
                )}

                {visibleColumns.email && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100 font-normal">
                    {c.email}
                  </td>
                )}

                {visibleColumns.phone && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100 font-mono text-xs">
                    {c.phone ? (
                      <a 
                        href={`https://wa.me/${c.phone.replace(/[^0-9]/g, '')}`} 
                        target="_blank" 
                        rel="noreferrer" 
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-emerald-600 hover:underline inline-flex items-center gap-1 font-medium text-slate-700"
                        title="Échanger sur WhatsApp"
                      >
                        <span>{c.phone}</span>
                      </a>
                    ) : (
                      <span className="text-slate-300 font-sans">—</span>
                    )}
                  </td>
                )}

                {visibleColumns.createdAt && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100">
                    {c.createdAt}
                  </td>
                )}

                {visibleColumns.activeBeneficiaries && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100 text-center font-normal">
                    {c.activeBeneficiariesCount}
                  </td>
                )}

                {visibleColumns.groups && (
                  <td className="py-2.5 px-3 text-slate-600 border-r border-slate-100 text-center font-normal">
                    {c.groupsCount}
                  </td>
                )}

                {visibleColumns.lastLogin && (
                  <td className="py-2.5 px-3 text-slate-600 font-normal border-r border-slate-100">
                    {c.lastLogin}
                  </td>
                )}

                {/* Boutons d'actions rapides : Renvoyer accès, Modifier & Supprimer */}
                <td className="py-2 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-center gap-1.5">
                    {/* Renvoyer les accès par e-mail */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenSendAccess(c, e)}
                      title="Générer et envoyer ses accès par e-mail"
                      aria-label="Renvoyer les accès"
                      className="p-1.5 rounded bg-teal-50 hover:bg-teal-100 text-[#0f766e] border border-teal-200/70 transition-colors cursor-pointer shadow-2xs"
                    >
                      <KeyRound className="size-3.5 text-[#0f766e]" />
                    </button>

                    {/* Modifier */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenEdit(c, e)}
                      title="Modifier les informations"
                      aria-label="Modifier"
                      className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/70 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Edit3 className="size-3.5 text-slate-600" />
                    </button>

                    {/* Supprimer */}
                    <button
                      type="button"
                      onClick={(e) => handleOpenDelete(c, e)}
                      title="Supprimer ce coach"
                      aria-label="Supprimer"
                      className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Trash2 className="size-3.5 text-rose-600" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {displayedCoaches.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400 text-xs">
                  Aucun coach trouvé.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* =========================================================================
          4. PIED DE PAGE : SÉLECTEUR DE TAILLE + PAGINATION
         ========================================================================= */}
      <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
        
        {/* Afficher 20 ⌄ */}
        <div className="flex items-center gap-2">
          <span>Afficher</span>
          <div className="relative">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 rounded px-2.5 py-1 pr-6 text-xs text-slate-700 hover:bg-slate-50 focus:outline-none focus:border-[#23c3b1] cursor-pointer"
            >
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
              <option value="100">100</option>
            </select>
            <ChevronDown className="size-3 text-[#f06553] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Pagination compacte 1 / 1 < > */}
        <div className="flex items-center gap-2">
          <span>{page} / {totalPages}</span>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(p => p - 1)}
            className="size-6 rounded bg-slate-200/80 hover:bg-slate-300 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer text-slate-700"
          >
            <ChevronLeft className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage(p => p + 1)}
            className="size-6 rounded bg-slate-200/80 hover:bg-slate-300 disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer text-slate-700"
          >
            <ChevronRight className="size-3.5" />
          </button>
        </div>

      </div>

      {/* =========================================================================
          5. MODALE AJOUTER UN COACH
         ========================================================================= */}
      {isAddCoachOpen && createPortal(
        <div 
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] p-4 flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setIsAddCoachOpen(false)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 duration-200 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* En-tête */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-full bg-[#f06553]/15 text-[#f06553] flex items-center justify-center">
                  <Users className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-800">Ajouter un coach</h3>
                  <p className="text-xs text-slate-500">Créer un profil coach d'accompagnement</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddCoachOpen(false)}
                className="size-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Formulaire */}
            <form onSubmit={handleCreateCoach} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prénom <span className="text-[#f06553]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    placeholder="Prénom"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nom <span className="text-[#f06553]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newLastName}
                    onChange={(e) => setNewLastName(e.target.value)}
                    placeholder="Nom"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adresse e-mail <span className="text-[#f06553]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="coach@imldigit.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Numéro de téléphone <span className="text-slate-400 font-normal">(WhatsApp / Appel)</span>
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Ex: +241 07 00 00 00"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Langue
                </label>
                <select
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#23c3b1] cursor-pointer"
                >
                  <option value="Français">Français</option>
                  <option value="Anglais">Anglais</option>
                  <option value="Espagnol">Espagnol</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mot de passe temporaire <span className="text-[#f06553]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewTempPassword(generateTempPassword())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] hover:text-teal-800 cursor-pointer"
                  >
                    <RefreshCw className="size-3" />
                    <span>Générer</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={newTempPassword}
                  onChange={(e) => setNewTempPassword(e.target.value)}
                  placeholder="Ex: Iml-K9mP4xR2"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono bg-slate-50 focus:outline-none focus:border-[#23c3b1]"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Minimum 12 caractères (majuscule, minuscule, chiffre). Le coach devra choisir son mot de passe personnel à sa 1ère connexion.
                </p>
              </div>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-teal-50/70 border border-teal-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendAccessEmail}
                  onChange={(e) => setSendAccessEmail(e.target.checked)}
                  className="mt-0.5 rounded text-[#23c3b1] focus:ring-[#23c3b1]"
                />
                <span className="text-[11px] text-slate-700 leading-snug">
                  <strong className="text-slate-900">Envoyer automatiquement les identifiants d&apos;accès par e-mail</strong> à l&apos;adresse du coach (avec lien direct vers son espace).
                </span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddCoachOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCoach}
                  className="px-5 py-2 rounded-lg bg-[#f06553] hover:bg-[#e05341] text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  {isCreatingCoach && <Loader2 className="size-3.5 animate-spin" />}
                  <span>Ajouter le coach</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          6. MODALE MODIFIER UN COACH (Depuis la liste)
         ========================================================================= */}
      {isEditCoachOpen && coachToEdit && createPortal(
        <div 
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] p-4 flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setIsEditCoachOpen(false)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 duration-200 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* En-tête */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-full bg-[#f06553]/15 text-[#f06553] flex items-center justify-center">
                  <Edit3 className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-800">Modifier le coach</h3>
                  <p className="text-xs text-slate-500">Mettre à jour les informations du profil</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditCoachOpen(false)}
                className="size-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Formulaire de modification */}
            <form onSubmit={handleSaveEditCoach} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prénom <span className="text-[#f06553]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nom <span className="text-[#f06553]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editLastName}
                    onChange={(e) => setEditLastName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adresse e-mail <span className="text-[#f06553]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Numéro de téléphone <span className="text-slate-400 font-normal">(WhatsApp / Appel)</span>
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Ex: +241 07 00 00 00"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#23c3b1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Langue
                </label>
                <select
                  value={editLanguage}
                  onChange={(e) => setEditLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#23c3b1] cursor-pointer"
                >
                  <option value="Français">Français</option>
                  <option value="Anglais">Anglais</option>
                  <option value="Espagnol">Espagnol</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditCoachOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#f06553] hover:bg-[#e05341] text-white text-xs font-bold shadow-md cursor-pointer"
                >
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          7. MODALE SUPPRIMER UN COACH (Depuis la liste)
         ========================================================================= */}
      {isDeleteCoachOpen && coachToDelete && createPortal(
        <div 
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] p-4 flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => setIsDeleteCoachOpen(false)}
        >
          <div 
            className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 duration-200 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="size-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="size-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900">Supprimer ce coach</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Êtes-vous sûr de vouloir supprimer le profil de <strong className="text-slate-800">{coachToDelete.name}</strong> ? Cette action est irréversible.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsDeleteCoachOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          8. MODALE RENVOYER LES ACCÈS PAR E-MAIL (Mot de passe temporaire)
         ========================================================================= */}
      {coachToSendAccess && createPortal(
        <div 
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] p-4 flex items-center justify-center animate-in fade-in duration-200"
          onClick={() => !isSendingAccess && setCoachToSendAccess(null)}
        >
          <div 
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 duration-200 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-full bg-teal-50 text-[#0f766e] flex items-center justify-center shrink-0">
                  <KeyRound className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">Envoyer les accès Coach</h3>
                  <p className="text-xs text-slate-500">{coachToSendAccess.name}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSendingAccess}
                onClick={() => setCoachToSendAccess(null)}
                className="size-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {accessFallbackPassword ? (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  Le mot de passe temporaire a bien été réinitialisé, mais l&apos;e-mail automatique n&apos;a pas pu être expédié (SMTP non configuré ou bloqué). Transmettez ces accès directement au coach :
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div>
                    <span className="text-slate-500">E-mail :</span>{' '}
                    <strong className="text-slate-900">{coachToSendAccess.email}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-500">Mot de passe temporaire :</span>{' '}
                      <code className="px-2 py-0.5 rounded bg-white border border-slate-300 font-mono font-bold text-slate-900">
                        {accessFallbackPassword}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          `Bonjour,\nVoici votre lien d'accès à votre espace Coach IML Digit :\n${window.location.origin}/connexion-coach?email=${encodeURIComponent(coachToSendAccess.email)}\n\nConnectez-vous simplement avec votre adresse e-mail (${coachToSendAccess.email}) et le code à 6 chiffres envoyé dans votre boîte de réception.`
                        );
                        setToastMessage('✓ Identifiants copiés dans le presse-papier');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="size-3" />
                      <span>Copier</span>
                    </button>
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setCoachToSendAccess(null)}
                    className="px-5 py-2 rounded-lg bg-[#23c3b1] hover:bg-[#1db09f] text-white text-xs font-bold cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Un nouveau <strong className="text-slate-800">mot de passe temporaire unique</strong> sera généré et envoyé automatiquement par e-mail à{' '}
                  <strong className="text-[#0f766e]">{coachToSendAccess.email}</strong>.
                  <br />
                  À sa prochaine connexion, le coach devra obligatoirement choisir son propre mot de passe personnel.
                </p>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isSendingAccess}
                    onClick={() => setCoachToSendAccess(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={isSendingAccess}
                    onClick={handleConfirmSendAccess}
                    className="px-4 py-2 rounded-lg bg-[#23c3b1] hover:bg-[#1db09f] text-white text-xs font-bold shadow-md cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {isSendingAccess ? <Loader2 className="size-3.5 animate-spin" /> : <Mail className="size-3.5" />}
                    <span>Envoyer les accès</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
