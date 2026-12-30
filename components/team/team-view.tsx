'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { User, Mail, Plus, Shield, UserCircle, CheckCircle2, Clock, Calendar, Trash2, KeyRound } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { WorkModelModal } from './work-model-modal';
import { VacationEditor, useVacationYear } from '@/components/absence/vacation-account';
import { workTimeApi, formatHours } from '@/lib/work-time-api';

const MENU_ITEMS = [
  { id: 'dashboard', name: 'Dashboard' },
  { id: 'clients', name: 'Kunden' },
  { id: 'projects', name: 'Aufträge' },
  { id: 'schedule', name: 'Einsatzplan' },
  { id: 'time', name: 'Zeiterfassung' },
  { id: 'absence', name: 'Abwesenheiten' },
  { id: 'team', name: 'Team' },
  { id: 'reports', name: 'Berichte' },
];

export function TeamView() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [passwordUser, setPasswordUser] = useState<any>(null);
  const [workModelUser, setWorkModelUser] = useState<{ id: string; name: string } | null>(null);
  const { data: users, isLoading } = useQuery({ queryKey: ['users'], queryFn: api.getUsers });
  const { data: currentUser } = useQuery({ queryKey: ['currentUser'], queryFn: api.getCurrentUser });
  const vacation = useVacationYear(currentUser?.id);
  const modelsQuery = useQuery({ queryKey: ['workModels', currentUser?.id], queryFn: workTimeApi.getModels, enabled: Boolean(currentUser) });
  const modelFor = (id: string) => modelsQuery.data?.find(model => model.user_id === id);

  const deleteMutation = useMutation({
    mutationFn: api.deleteUser,
    onSuccess: () => {
      toast.success('Mitarbeiter erfolgreich gelöscht');
      queryClient.invalidateQueries({ queryKey: ['absences', 'annual'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: any) => {
      toast.error('Fehler beim Löschen: ' + error.message);
    }
  });

  const handleDelete = (user: any) => {
    if (user.id === currentUser?.id) {
      toast.error('Sie können Ihr eigenes Konto nicht löschen.');
      return;
    }
    if (confirm(`Möchten Sie den Mitarbeiter "${user.name}" wirklich unwiderruflich löschen?`)) {
      deleteMutation.mutate(user.id);
    }
  };

  if (isLoading) return <div className="text-slate-500">Lade Team...</div>;

  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="space-y-6">
      <div className="flex sm:items-center justify-between flex-col sm:flex-row gap-4 border-b border-slate-200 pb-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">Team</h2>
          <p className="mt-2 text-[14px] text-slate-500">Mitarbeiter verwalten und Berechtigungen festlegen.</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setEditingUser(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-[14px] font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            neuen Mitarbeiter anlegen
          </button>
        )}
      </div>

      {isAdmin && <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">Urlaubsjahr {vacation.picker}</label>
        <span className="text-xs text-slate-500">Änderungen pro Person speichern. Der Übertrag wird automatisch berechnet.</span>
        {vacation.query.isError && <button className="text-sm text-red-600" onClick={() => vacation.query.refetch()}>Urlaubskonten erneut laden</button>}
      </div>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {users?.map(user => (
          <div key={user.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col group relative">
            <div className="p-6 flex-1">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl border border-slate-100 bg-slate-50 flex items-center justify-center">
                  <span className="text-lg font-bold text-slate-400">{user.name.charAt(0)}</span>
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-slate-900">{user.name}</h3>
                  <div className="flex items-center gap-1.5 mt-1">
                    {user.role === 'admin' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-amber-50 text-amber-700">
                        <Shield className="w-3 h-3" /> Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-slate-50 text-slate-600">
                        <UserCircle className="w-3 h-3" /> Mitarbeiter
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(isAdmin || user.id === currentUser?.id) && <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="flex items-center gap-2 text-[12px] text-slate-600">
                   <Clock className="w-3.5 h-3.5 text-slate-400" />
                   <span>{modelFor(user.id)?.daily_minutes ? `${formatHours(modelFor(user.id)!.daily_minutes!.reduce((sum,minutes) => sum + minutes,0) / 60)} h / Woche` : `${user.targetHoursMonthly} h / Monat`}</span>
                </div>
                <div className="flex items-center gap-2 text-[12px] text-slate-600">
                   <Calendar className="w-3.5 h-3.5 text-slate-400" />
                   <span>{vacation.account(user.id)?.entitlement ?? '–'} Tage Urlaub {vacation.year}</span>
                </div>
              </div>}
              
              {isAdmin && vacation.account(user.id) && <VacationEditor key={vacation.year} userId={user.id}
                year={vacation.year} balance={vacation.account(user.id)!} />}
              {(isAdmin || user.id === currentUser?.id) && <div className="mt-6 pt-4 border-t border-slate-50">
                 <div className="text-[12px] font-semibold text-slate-400 uppercase tracking-wider mb-3">Sichtbare Menüpunkte</div>
                 <div className="flex flex-wrap gap-1.5">
                   {user.permissions?.visible_menu_items?.map((pId: string) => {
                     const item = MENU_ITEMS.find(m => m.id === pId);
                     return (
                       <span key={pId} className="px-2 py-1 bg-slate-50 rounded-md text-[11px] text-slate-600 font-medium">
                         {item?.name || pId}
                       </span>
                     );
                   })}
                 </div>
              </div>}
            </div>
            {isAdmin && (
              <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex flex-wrap justify-between items-center gap-2">
                <button 
                  onClick={() => handleDelete(user)}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  title="Löschen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={modelsQuery.isPending || modelsQuery.isError} onClick={() => setWorkModelUser(user)} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-blue-600 disabled:opacity-40">Arbeitszeitmodell</button>
                  <button
                    type="button"
                    onClick={() => setPasswordUser(user)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-blue-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Passwort festlegen
                  </button>
                  <button
                    onClick={() => {
                      setEditingUser(user);
                      setIsModalOpen(true);
                    }}
                    className="text-[13px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    Bearbeiten
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {isModalOpen && (
        <UserModal 
          user={editingUser}
          hasWeeklyModel={Boolean(editingUser && modelFor(editingUser.id)?.daily_minutes)}
          onClose={() => {
            setIsModalOpen(false);
            setEditingUser(null);
          }} 
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['workModels'] });
            queryClient.invalidateQueries({ queryKey: ['absences', 'annual'] });
            queryClient.invalidateQueries({ queryKey: ['workBalances'] });
            queryClient.invalidateQueries({ queryKey: ['currentUser'] });
            setIsModalOpen(false);
            setEditingUser(null);
          }}
        />
      )}

      {passwordUser && (
        <PasswordModal user={passwordUser} onClose={() => setPasswordUser(null)} />
      )}
      {modelsQuery.isError && <p role="alert" className="text-sm text-red-600">Arbeitszeitmodelle konnten nicht geladen werden. <button className="underline" onClick={() => modelsQuery.refetch()}>Erneut versuchen</button></p>}
      {workModelUser && <WorkModelModal user={workModelUser} model={modelFor(workModelUser.id)} onClose={() => setWorkModelUser(null)} />}
    </div>
  );
}

function PasswordModal({ user, onClose }: { user: any, onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  const resetMutation = useMutation({
    mutationFn: () => api.resetUserPassword(user.id, password),
    onSuccess: () => {
      toast.success(`Neues Passwort für ${user.name} wurde festgelegt`);
      onClose();
    },
    onError: (error: Error) => toast.error(`Passwort konnte nicht geändert werden: ${error.message}`),
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 8) {
      toast.error('Das neue Passwort muss mindestens 8 Zeichen enthalten.');
      return;
    }
    if (password !== passwordConfirmation) {
      toast.error('Die eingegebenen Passwörter stimmen nicht überein.');
      return;
    }
    resetMutation.mutate();
  };

  return (
    <div className="relative z-50">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white text-left shadow-xl">
            <div className="border-b border-slate-100 px-6 py-5">
              <h3 className="text-[18px] font-bold leading-none text-slate-900">Neues Passwort festlegen</h3>
              <p className="mt-2 text-[13px] text-slate-500">Für {user.name}</p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-slate-700">Neues Passwort</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  className="block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-[14px] shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                <p className="mt-1.5 text-[12px] text-slate-500">Mindestens 8 Zeichen.</p>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-slate-700">Passwort wiederholen</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={passwordConfirmation}
                  onChange={event => setPasswordConfirmation(event.target.value)}
                  className="block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-[14px] shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="flex gap-3 border-t border-slate-100 pt-4">
                <button type="submit" disabled={resetMutation.isPending} className="flex-1 rounded-lg bg-blue-600 px-3 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-50">
                  {resetMutation.isPending ? 'Wird gespeichert...' : 'Passwort speichern'}
                </button>
                <button type="button" onClick={onClose} className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[14px] font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
                  Abbrechen
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function UserModal({ user, onClose, onSuccess, hasWeeklyModel }: { user?: any, onClose: () => void, onSuccess: () => void, hasWeeklyModel: boolean }) {
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [email, setEmail] = useState(''); // Nur bei Neuanlage nötig
  const [password, setPassword] = useState(''); // Nur bei Neuanlage nötig
  const [role, setRole] = useState(user?.role || 'employee');
  const [targetHours, setTargetHours] = useState(user?.targetHoursMonthly?.toString() || '160');
  const [vacationDays, setVacationDays] = useState('30');
  const [visibleItems, setVisibleItems] = useState<string[]>(user?.permissions?.visible_menu_items || ['dashboard', 'time', 'absence']);

  const createMutation = useMutation({
    mutationFn: api.createUser,
    onSuccess: () => {
      toast.success('Benutzer erfolgreich angelegt');
      onSuccess();
    },
    onError: (error: any) => {
      toast.error('Fehler: ' + error.message);
    }
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => api.updateUser(user.id, data),
    onSuccess: () => {
      toast.success('Benutzer erfolgreich aktualisiert');
      onSuccess();
    },
    onError: (error: any) => {
      toast.error('Fehler: ' + error.message);
    }
  });

  const togglePermission = (id: string) => {
    setVisibleItems(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user && password.length < 8) {
      toast.error('Das Passwort muss mindestens 8 Zeichen enthalten.');
      return;
    }
    const data = {
      firstName,
      lastName,
      role,
      targetHoursMonthly: Number(targetHours),
      ...(!user && { vacationTotal: Number(vacationDays) }),
      permissions: { visible_menu_items: visibleItems }
    };

    if (user) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate({ ...data, email, password });
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="relative z-50">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <div className="relative transform overflow-hidden rounded-2xl bg-white text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-2xl">
            <div className="px-6 py-5 border-b border-slate-100">
               <h3 className="text-[18px] font-bold text-slate-900 leading-none">
                 {user ? 'Mitarbeiter bearbeiten' : 'Neuen Mitarbeiter anlegen'}
               </h3>
            </div>
            <form onSubmit={handleSubmit} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Vorname</label>
                  <input required type="text" value={firstName} onChange={e => setFirstName(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" placeholder="Max" />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Nachname</label>
                  <input required type="text" value={lastName} onChange={e => setLastName(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" placeholder="Mustermann" />
                </div>
                
                {!user && (
                  <>
                    <div>
                      <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">E-Mail Adresse</label>
                      <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" placeholder="max@beispiel.de" />
                    </div>
                    <div>
                      <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Passwort</label>
                      <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" placeholder="Mindestens 8 Zeichen" />
                      <p className="mt-1.5 text-[12px] text-slate-500">Mindestens 8 Zeichen.</p>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Soll-Stunden (Monat)</label>
                  <input required disabled={hasWeeklyModel} min="0" max="744" step="any" type="number" value={targetHours} onChange={e => setTargetHours(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border disabled:opacity-40" />
                  <p className="mt-1 text-xs text-slate-500">{hasWeeklyModel ? 'Das Wochenmodell ist maßgeblich. Änderungen über „Arbeitszeitmodell“.' : 'Optional nach dem Speichern über „Arbeitszeitmodell“ auf Wochenstunden umstellen.'}</p>
                </div>
                {!user && <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Urlaubstage (Jahr)</label>
                  <input required min="0" max="366" step="1" type="number" value={vacationDays} onChange={e => setVacationDays(e.target.value)} className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" />
                </div>}

                <div className="md:col-span-2">
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Rolle</label>
                  <div className="flex gap-4">
                    <button type="button" onClick={() => { setRole('admin'); setVisibleItems(MENU_ITEMS.map(m => m.id)); }} className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${role === 'admin' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-100 text-slate-500'}`}>
                      <Shield className="w-5 h-5" />
                      <span className="font-bold text-[14px]">Administrator</span>
                    </button>
                    <button type="button" onClick={() => setRole('employee')} className={`flex-1 flex items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${role === 'employee' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-100 text-slate-500'}`}>
                      <UserCircle className="w-5 h-5" />
                      <span className="font-bold text-[14px]">Mitarbeiter</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-[13px] font-semibold text-slate-700 mb-3">Sidebar Berechtigungen</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MENU_ITEMS.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePermission(item.id)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors ${visibleItems.includes(item.id) ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'}`}
                    >
                      {visibleItems.includes(item.id) && <CheckCircle2 className="w-4 h-4" />}
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 flex gap-3 border-t border-slate-100">
                <button type="submit" disabled={isPending} className="flex-1 justify-center rounded-lg bg-blue-600 px-3 py-2.5 text-[14px] font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors">
                  {isPending ? 'Speichert...' : user ? 'Änderungen speichern' : 'Mitarbeiter anlegen'}
                </button>
                <button type="button" onClick={onClose} className="flex-1 justify-center rounded-lg bg-white px-3 py-2.5 text-[14px] font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50 transition-colors">
                  Abbrechen
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
