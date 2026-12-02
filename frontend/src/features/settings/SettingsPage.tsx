import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Settings, Plus, Loader2, Tag, Briefcase, Mail, CheckCircle2, AlertCircle, Send, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';

interface SmtpStatusResponse {
  isConfigured: boolean;
  mode: string;
  host?: string;
  port?: number;
  user?: string | null;
  from?: string;
  relay?: string;
}

interface TestEmailResponse {
  success: boolean;
  simulated?: boolean;
  message?: string;
  messageId?: string;
  accepted?: string[];
  rejected?: string[];
  smtpResponse?: string;
  smtpHost?: string;
  from?: string;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'sectors' | 'programs' | 'email'>('sectors');
  const [newItemName, setNewItemName] = useState('');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testResult, setTestResult] = useState<TestEmailResponse | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const { data: sectors, isLoading: isLoadingSectors } = useQuery({
    queryKey: ['sectors'],
    queryFn: () => api<{ items: any[] }>('/settings/sectors').then(r => r.items)
  });

  const { data: programs, isLoading: isLoadingPrograms } = useQuery({
    queryKey: ['programs'],
    queryFn: () => api<{ items: any[] }>('/settings/programs').then(r => r.items)
  });

  const { data: smtpStatus, isLoading: isLoadingSmtp, refetch: refetchSmtp } = useQuery({
    queryKey: ['smtp-status'],
    queryFn: () => api<SmtpStatusResponse>('/settings/smtp-status'),
    enabled: activeTab === 'email',
  });

  const sendTestMut = useMutation({
    mutationFn: (to: string) =>
      api<TestEmailResponse>('/settings/test-email', {
        method: 'POST',
        body: { to },
      }),
    onSuccess: (res) => {
      setTestError(null);
      setTestResult(res);
    },
    onError: (err: any) => {
      setTestResult(null);
      setTestError(err?.message || "Erreur lors de l'envoi du test.");
    },
  });

  const handleSendTest = (e: React.FormEvent) => {
    e.preventDefault();
    const target = testEmail.trim();
    if (!target) return;
    setTestResult(null);
    setTestError(null);
    sendTestMut.mutate(target);
  };

  const createSectorMut = useMutation({
    mutationFn: (name: string) => api('/settings/sectors', { method: 'POST', body: { name } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sectors'] });
      setNewItemName('');
    }
  });

  const createProgramMut = useMutation({
    mutationFn: (data: any) => api('/settings/programs', { method: 'POST', body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['programs'] });
      setNewItemName('');
      setNewItemDesc('');
    }
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'sectors') createSectorMut.mutate(newItemName);
    else createProgramMut.mutate({ name: newItemName, description: newItemDesc });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in-up">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-iml-700 text-white rounded-xl shadow-lg shadow-iml-700/20">
          <Settings className="size-8" />
        </div>
        <div>
          <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Paramètres globaux</h1>
          <p className="text-slate-500 mt-1">Configurez les référentiels de la plateforme.</p>
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden shadow-sm border border-white/40 flex flex-col md:flex-row">
        {/* Sidebar settings */}
        <div className="w-full md:w-64 bg-slate-50/80 border-r border-slate-200 p-4 space-y-2 shrink-0">
          <button 
            onClick={() => setActiveTab('sectors')}
            className={`w-full text-left px-4 py-3 rounded-xl font-medium transition-colors flex items-center gap-3 ${activeTab === 'sectors' ? 'bg-iml-700 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200/50'}`}
          >
            <Tag className="size-4" /> Secteurs d'activité
          </button>
          <button 
            onClick={() => setActiveTab('programs')}
            className={`w-full text-left px-4 py-3 rounded-xl font-medium transition-colors flex items-center gap-3 ${activeTab === 'programs' ? 'bg-iml-700 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200/50'}`}
          >
            <Briefcase className="size-4" /> Programmes
          </button>
          <button 
            onClick={() => setActiveTab('email')}
            className={`w-full text-left px-4 py-3 rounded-xl font-medium transition-colors flex items-center gap-3 ${activeTab === 'email' ? 'bg-iml-700 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200/50'}`}
          >
            <Mail className="size-4" /> Messagerie &amp; E-mails
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 p-6 md:p-8 bg-white/60">
          {activeTab === 'email' ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-800">Diagnostic Messagerie &amp; E-mails (SMTP)</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Vérifiez la configuration réelle sur Render et testez la délivrance vers n&apos;importe quel bénéficiaire ou coach.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => refetchSmtp()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className={`size-3.5 ${isLoadingSmtp ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
              </div>

              {isLoadingSmtp ? (
                <div className="py-6 flex items-center gap-2 text-sm text-slate-500">
                  <Loader2 className="size-4 animate-spin text-iml-500" />
                  Vérification du serveur SMTP en cours...
                </div>
              ) : smtpStatus && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">État du serveur SMTP (Render)</span>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      smtpStatus.isConfigured
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {smtpStatus.isConfigured ? (
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                      ) : (
                        <AlertCircle className="size-3.5 text-amber-600" />
                      )}
                      {smtpStatus.isConfigured ? 'Envoi réel actif' : 'Mode simulation — SMTP non configuré'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="text-slate-500 block">Hôte &amp; Port SMTP</span>
                      <span className="font-semibold text-slate-800">{smtpStatus.host || 'smtp.gmail.com'} : {smtpStatus.port || 465}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="text-slate-500 block">Expéditeur configuré</span>
                      <span className="font-semibold text-slate-800 break-all">{smtpStatus.from || 'Non défini'}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 sm:col-span-2">
                      <span className="text-slate-500 block">Relais HTTPS Vercel</span>
                      <span className="font-mono text-[11px] text-slate-700 break-all">{smtpStatus.relay || 'https://iml-digital.vercel.app/api/send-email'}</span>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSendTest} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
                <label className="block text-sm font-bold text-slate-800">
                  Envoyer un e-mail de test vers un destinataire externe
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    required
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="ex: coach@gmail.com ou beneficiaire@gmail.com"
                    className="flex-1 rounded-xl border border-slate-300 shadow-xs focus:ring-iml-500 px-3 py-2 text-sm bg-slate-50"
                  />
                  <button
                    type="submit"
                    disabled={sendTestMut.isPending}
                    className="shrink-0 inline-flex items-center justify-center gap-2 bg-iml-700 hover:bg-iml-900 text-white font-semibold text-sm px-5 py-2.5 rounded-xl transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    {sendTestMut.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                    <span>Envoyer un e-mail de test</span>
                  </button>
                </div>
              </form>

              {testError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-medium break-words">{testError}</span>
                </div>
              )}

              {testResult && (
                <div className={`rounded-xl border p-4 space-y-2.5 text-xs ${
                  testResult.simulated
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}>
                  <div className="flex items-start gap-2 font-bold text-sm">
                    {testResult.success && !testResult.simulated ? (
                      <CheckCircle2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className={`size-4 shrink-0 mt-0.5 ${testResult.simulated ? 'text-amber-600' : 'text-rose-600'}`} />
                    )}
                    <span>{testResult.message || (testResult.success ? 'E-mail accepté par le serveur SMTP' : "Échec de l'envoi")}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                    {testResult.smtpHost && (
                      <div className="bg-white/70 rounded p-2 border border-black/5">Hôte SMTP : {testResult.smtpHost}</div>
                    )}
                    {testResult.from && (
                      <div className="bg-white/70 rounded p-2 border border-black/5">Expéditeur : {testResult.from}</div>
                    )}
                    {testResult.accepted && testResult.accepted.length > 0 && (
                      <div className="bg-white/70 rounded p-2 border border-black/5">Accepté (250) : {testResult.accepted.join(', ')}</div>
                    )}
                    {testResult.rejected && testResult.rejected.length > 0 && (
                      <div className="bg-white/70 rounded p-2 border border-rose-200 text-rose-700">Refusé : {testResult.rejected.join(', ')}</div>
                    )}
                    {testResult.smtpResponse && (
                      <div className="bg-white/70 rounded p-2 border border-black/5 sm:col-span-2">Réponse serveur : {testResult.smtpResponse}</div>
                    )}
                    {testResult.messageId && (
                      <div className="bg-white/70 rounded p-2 border border-black/5 sm:col-span-2 break-all">Message-ID : {testResult.messageId}</div>
                    )}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5 leading-relaxed">
                <p className="font-bold text-slate-800">Conseil de vérification si le test indique « 250 OK / Accepté » :</p>
                <p>
                  • Demandez au destinataire externe de vérifier ses dossiers <strong>Spam / Indésirables</strong> et l&apos;onglet <strong>Promotions</strong>.
                </p>
                <p>
                  • Vérifiez également le dossier <strong>Messages envoyés</strong> (et d&apos;éventuels retours <em>Mail Delivery Subsystem</em>) dans la boîte Gmail configurée comme expéditeur sur Render.
                </p>
              </div>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-slate-800 mb-6">
                {activeTab === 'sectors' ? "Secteurs d'activité" : "Programmes d'incubation"}
              </h2>
              
              <form onSubmit={handleCreate} className="flex gap-4 items-start mb-8 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex-1 space-y-4">
                  <input 
                    type="text" 
                    placeholder={activeTab === 'sectors' ? "Nouveau secteur..." : "Nom du programme..."} 
                    value={newItemName}
                    onChange={e => setNewItemName(e.target.value)}
                    required
                    className="w-full rounded-xl border-slate-300 shadow-sm focus:ring-iml-500 p-2.5 bg-slate-50"
                  />
                  {activeTab === 'programs' && (
                    <textarea 
                      placeholder="Description du programme..."
                      value={newItemDesc}
                      onChange={e => setNewItemDesc(e.target.value)}
                      className="w-full rounded-xl border-slate-300 shadow-sm focus:ring-iml-500 p-2.5 bg-slate-50"
                    />
                  )}
                </div>
                <button 
                  type="submit" 
                  disabled={createSectorMut.isPending || createProgramMut.isPending}
                  className="shrink-0 flex items-center gap-2 bg-iml-700 text-white px-5 py-2.5 rounded-xl hover:bg-iml-900 transition-colors shadow-md disabled:opacity-50"
                >
                  {(createSectorMut.isPending || createProgramMut.isPending) ? <Loader2 className="size-5 animate-spin" /> : <Plus className="size-5" />}
                  Ajouter
                </button>
              </form>

              <div className="space-y-3">
                {(activeTab === 'sectors' ? isLoadingSectors : isLoadingPrograms) && <div className="text-center py-10"><Loader2 className="size-8 animate-spin mx-auto text-iml-500" /></div>}
                
                {activeTab === 'sectors' && sectors?.map(s => (
                  <div key={s.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                    <Tag className="size-5 text-iml-500" />
                    <span className="font-medium text-slate-800">{s.name}</span>
                  </div>
                ))}
                
                {activeTab === 'programs' && programs?.map(p => (
                  <div key={p.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-center">
                    <div className="flex items-center gap-3 mb-1">
                      <Briefcase className="size-5 text-iml-500" />
                      <span className="font-bold text-slate-800 text-lg">{p.name}</span>
                    </div>
                    {p.description && <p className="text-slate-500 text-sm ml-8">{p.description}</p>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
