'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Plus, Calendar, CheckCircle, XCircle, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import { AbsenceHistory } from './absence-history';
import { useVacationYear } from './vacation-account';
import { formatHours } from '@/lib/work-time-api';

// Definition der Typen für bessere Typsicherheit
type AbsenceType = 'vacation' | 'sick' | 'comp_time';

interface Absence {
  id: string;
  userId: string;
  type: AbsenceType;
  startDate: string;
  endDate: string;
  status: 'pending' | 'approved' | 'rejected';
  chargedVacationDays?: number;
  compTimeHours?: number;
}

function AbsenceCharge({ type, userId, startDate, endDate, status, chargedVacationDays, compTimeHours }: Omit<Absence, 'id'>) {
  const isTime = type === 'comp_time';
  const label = isTime ? 'Stundenabzug' : 'Urlaubsabzug';
  const preview = useQuery({
    queryKey: ['absences', 'chargePreview', type, userId, startDate, endDate],
    queryFn: () => api.previewAbsenceCharge(isTime ? 'comp_time' : 'vacation', userId, startDate, endDate),
    enabled: type !== 'sick' && status === 'pending' && !!userId && !!startDate && !!endDate && endDate >= startDate,
    retry: false,
  });
  if (type === 'sick' || !userId || !startDate || !endDate || endDate < startDate) return null;
  const charged = isTime ? compTimeHours : chargedVacationDays;
  const amount = status === 'approved' ? charged : status === 'pending' ? preview.data : 0;
  if (status === 'pending' && preview.isPending) return <p className="text-sm">{label} wird berechnet …</p>;
  if (amount == null || (status === 'pending' && preview.isError)) return <p className="text-sm">{label} nicht verfügbar</p>;
  const deduction = isTime ? 'Vom Überstundenkonto abgezogen' : 'Vom Kontingent abgezogen';
  const unit = isTime ? (amount === 1 ? 'Stunde' : 'Stunden') : (amount === 1 ? 'Urlaubstag' : 'Urlaubstage');
  return (
    <p className="text-sm font-medium text-slate-700">
      {status === 'pending' ? 'Bei Genehmigung' : deduction} · {isTime ? formatHours(amount) : amount} {unit}
    </p>
  );
}

interface AbsenceUser {
  id: string;
  name: string;
  role: string;
  vacationTotal?: number;
  vacationUsed?: number;
}

const typeLabels: Record<AbsenceType, string> = {
  vacation: 'Urlaub',
  sick: 'Krankheit',
  comp_time: 'Zeitausgleich',
};

export function AbsenceView() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAbsence, setEditingAbsence] = useState<Absence | null>(null);
  
  // Wir casten die Daten explizit auf unseren Typ
  const { data: absences, isLoading } = useQuery<Absence[]>({ 
    queryKey: ['absences'], 
    queryFn: () => api.getAbsences(),
  });
  
  const { data: currentUser } = useQuery({ queryKey: ['currentUser'], queryFn: api.getCurrentUser });
  const isAdmin = currentUser?.role === 'admin';
  const {
    data: users,
    isLoading: areUsersLoading,
    isError: isUsersError,
    refetch: refetchUsers,
  } = useQuery({ queryKey: ['users'], queryFn: api.getUsers, enabled: isAdmin });
  const vacation = useVacationYear(currentUser?.id);
  const employeeVacationBalances = (isAdmin ? users || [] : currentUser ? [currentUser] : [])
    .filter(user => !isAdmin || user.role === 'employee' || user.id === currentUser?.id)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));

  const updateStatusMutation = useMutation({
    onError: (error: Error) => toast.error(error.message),
    mutationFn: ({ id, status }: { id: string; status: string }) => api.updateAbsenceStatus(id, status),
    onSuccess: (_data, { id }) => {
      toast.success('Status aktualisiert');
      queryClient.invalidateQueries({ queryKey: ['workBalances'] });
      queryClient.invalidateQueries({ queryKey: ['absences'] });
      queryClient.invalidateQueries({ queryKey: ['absenceHistory', id] });
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteAbsence,
    onSuccess: (_data, id) => {
      toast.success('Abwesenheitsantrag gelöscht');
      queryClient.removeQueries({ queryKey: ['absenceHistory', id], exact: true });
      queryClient.invalidateQueries({ queryKey: ['workBalances'] });
      queryClient.invalidateQueries({ queryKey: ['absences'] });
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (error: any) => toast.error('Fehler beim Löschen: ' + error.message),
  });

  const openCreateModal = () => {
    setEditingAbsence(null);
    setIsModalOpen(true);
  };

  const handleDelete = (absence: Absence) => {
    const balanceNote = absence.status === 'approved'
      ? ' Bereits verrechnete Kontingente werden automatisch zurückgebucht.'
      : '';
    if (window.confirm(`Soll diese Abwesenheit wirklich gelöscht werden?${balanceNote}`)) {
      deleteMutation.mutate(absence.id);
    }
  };

  if (isLoading) return <div className="text-slate-500">Lade Abwesenheiten...</div>;

  return (
    <div className="space-y-6">
      <div className="flex sm:items-center justify-between flex-col sm:flex-row gap-4 border-b border-gray-200 pb-5">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 tracking-tight">Abwesenheiten</h2>
          <p className="mt-1 text-sm text-gray-500">Urlaub, Krankheit und Zeitausgleich verwalten.</p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          <Plus className="-ml-1 mr-2 h-5 w-5" />
          {isAdmin ? 'Abwesenheit eintragen' : 'Antrag stellen'}
        </button>
      </div>

      {currentUser && (
        <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm" aria-labelledby="vacation-balances-heading">
          <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="vacation-balances-heading" className="text-base font-semibold text-gray-900">{isAdmin ? 'Urlaubskonten' : 'Mein Urlaubskonto'}</h3>
              {vacation.picker}
            </div>
            <p className="mt-1 text-sm text-gray-500">Alle Angaben in Tagen. Genehmigter Urlaub zählt für das Jahr, in das der jeweilige Urlaubstag fällt.</p>
          </div>

          {areUsersLoading || vacation.query.isPending ? (
            <div className="px-6 py-8 text-sm text-slate-500">Lade Urlaubskonten...</div>
          ) : isUsersError || vacation.query.isError ? (
            <div className="px-6 py-8 text-sm text-red-600">
              Die Urlaubskonten konnten nicht geladen werden.{' '}
              <button type="button" onClick={() => { if (isAdmin) refetchUsers(); vacation.query.refetch(); }} className="font-semibold underline underline-offset-2">
                Erneut versuchen
              </button>
            </div>
          ) : employeeVacationBalances.length === 0 ? (
            <div className="px-6 py-8 text-sm italic text-slate-500">Keine Mitarbeiter vorhanden.</div>
          ) : (
            <div className={isAdmin ? 'grid gap-px bg-gray-100 lg:grid-cols-2' : ''}>
              {employeeVacationBalances.map(user => {
                const account = vacation.account(user.id);
                if (!account) return <p key={user.id} className="bg-white p-5 text-sm text-slate-500">{user.name} · Kein Urlaubskonto für {vacation.year}</p>;
                const { entitlement, carry, approved: used, remaining } = account;
                const total = entitlement + carry;
                const progress = total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0;

                return (
                  <article key={user.id} className="bg-white p-5 sm:p-6">
                    <p className="truncate text-sm font-semibold text-gray-900" title={user.name}>{user.name}</p>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                      <div>
                        <p className="text-xl font-semibold text-gray-900">{entitlement}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Anspruch</p>
                      </div>
                      <div>
                        <p className="text-xl font-semibold text-gray-900">{carry > 0 ? '+' : ''}{carry}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Übertrag</p>
                      </div>
                      <div>
                        <p className="text-xl font-semibold text-blue-600">{used}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Genehmigt</p>
                      </div>
                      <div>
                        <p className={`text-xl font-semibold ${remaining < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{remaining}</p>
                        <p className="mt-0.5 text-xs text-gray-500">Verfügbar</p>
                      </div>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                      <div className="h-full rounded-full bg-blue-600" style={{ width: `${progress}%` }} />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <ul role="list" className="divide-y divide-gray-100">
          {absences?.map((absence) => {
            const user = users?.find(u => u.id === absence.userId);
            const userName = user?.name || (absence.userId === currentUser?.id ? currentUser.name : 'Unbekannt');
            const canEditPending = absence.status === 'pending' && (isAdmin || absence.userId === currentUser?.id);
            const canDelete = isAdmin || (absence.status === 'pending' && absence.userId === currentUser?.id);
            const label = typeLabels[absence.type] || absence.type;
            
            return (
              <li key={absence.id} className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                      absence.type === 'vacation' ? 'bg-blue-100 text-blue-600' : 
                      absence.type === 'sick' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                    }`}>
                      <Calendar className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{userName}</p>
                      <p className="text-sm text-gray-500">
                        {label} &middot; {format(parseISO(absence.startDate), 'dd.MM.yyyy')} - {format(parseISO(absence.endDate), 'dd.MM.yyyy')}
                      </p>
                      <AbsenceCharge {...absence} />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      absence.status === 'approved' ? 'bg-green-100 text-green-800' :
                      absence.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
                    }`}>
                      {absence.status === 'approved' ? 'Genehmigt' :
                       absence.status === 'rejected' ? 'Abgelehnt' : 'Ausstehend'}
                    </span>
                    {(canEditPending || canDelete) && (
                      <div className="flex gap-1">
                        {canEditPending && (
                          <button
                            type="button"
                            onClick={() => { setEditingAbsence(absence); setIsModalOpen(true); }}
                            className="rounded p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                            title="Antrag bearbeiten"
                            aria-label="Antrag bearbeiten"
                          >
                            <Pencil className="h-5 w-5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(absence)}
                            disabled={deleteMutation.isPending}
                            className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                            title="Abwesenheit löschen"
                            aria-label="Abwesenheit löschen"
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        )}
                      </div>
                    )}
                    {isAdmin && absence.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => updateStatusMutation.mutate({ id: absence.id, status: 'approved' })}
                          className="p-1 text-green-600 hover:bg-green-50 rounded"
                          title="Genehmigen"
                        >
                          <CheckCircle className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => updateStatusMutation.mutate({ id: absence.id, status: 'rejected' })}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Ablehnen"
                        >
                          <XCircle className="h-5 w-5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <AbsenceHistory absenceId={absence.id} typeLabels={typeLabels}>
                  <AbsenceCharge {...absence} />
                </AbsenceHistory>
              </li>
            );
          })}
        </ul>
        {(!absences || absences.length === 0) && (
          <div className="p-12 text-center text-slate-500 italic">Keine Einträge vorhanden.</div>
        )}
      </div>

      {isModalOpen && (
        <AbsenceModal 
          onClose={() => setIsModalOpen(false)} 
          absence={editingAbsence}
          currentUser={currentUser}
          users={users || []}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['absences'] });
            if (editingAbsence) {
              queryClient.invalidateQueries({ queryKey: ['absenceHistory', editingAbsence.id] });
            }
            setIsModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AbsenceModal({ onClose, onSuccess, absence, currentUser, users }: {
  onClose: () => void;
  onSuccess: () => void;
  absence: Absence | null;
  currentUser: AbsenceUser | undefined;
  users: AbsenceUser[];
}) {
  const [type, setType] = useState<AbsenceType>(absence?.type || 'vacation');
  const [startDate, setStartDate] = useState(absence?.startDate || new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(absence?.endDate || new Date().toISOString().split('T')[0]);
  const [userId, setUserId] = useState(absence?.userId || currentUser?.id || '');
  const isAdmin = currentUser?.role === 'admin';
  const selectableUsers = users
    .filter(user => user.role === 'employee' || user.id === currentUser?.id)
    .sort((a, b) => {
      if (a.id === currentUser?.id) return -1;
      if (b.id === currentUser?.id) return 1;
      return a.name.localeCompare(b.name, 'de');
    });

  const saveMutation = useMutation({
    mutationFn: (values: any) => absence ? api.updateAbsence(absence.id, values) : api.addAbsence(values),
    onSuccess: () => {
      toast.success(absence ? 'Antrag aktualisiert' : 'Antrag eingereicht');
      onSuccess();
    },
    onError: (error: any) => {
      toast.error('Fehler: ' + error.message);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (new Date(endDate) < new Date(startDate)) {
      toast.error('Das Enddatum muss nach dem Startdatum liegen.');
      return;
    }
    if (!absence && isAdmin && !userId) {
      toast.error('Bitte wählen Sie einen Mitarbeiter aus.');
      return;
    }
    saveMutation.mutate({ userId, type, startDate, endDate });
  };

  return (
    <div className="relative z-50">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4 text-center">
          <div className="relative transform overflow-hidden rounded-xl bg-white text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-lg">
            <div className="px-6 py-4 border-b border-slate-100">
               <h3 className="text-lg font-bold text-slate-900">
                 {absence ? 'Abwesenheitsantrag bearbeiten' : isAdmin ? 'Abwesenheit eintragen' : 'Abwesenheitsantrag'}
               </h3>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {!absence && isAdmin && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="absence-user">Mitarbeiter</label>
                  <select
                    id="absence-user"
                    required
                    value={userId}
                    onChange={event => setUserId(event.target.value)}
                    className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3 border bg-white"
                  >
                    {selectableUsers.map(user => (
                      <option key={user.id} value={user.id}>
                        {user.name}{user.id === currentUser?.id ? ' (Ich)' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">Der Eintrag wird zunächst als ausstehend gespeichert.</p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Typ</label>
                <select 
                  value={type} 
                  onChange={e => setType(e.target.value as AbsenceType)} 
                  className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3 border bg-white"
                >
                  <option value="vacation">Urlaub</option>
                  <option value="sick">Krankheit</option>
                  <option value="comp_time">Zeitausgleich</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Von</label>
                  <input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3 border" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Bis</label>
                  <input type="date" required value={endDate} onChange={e => setEndDate(e.target.value)} className="block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3 border" />
                </div>
              </div>
              {type !== 'sick' && (
                <div aria-live="polite">
                  <AbsenceCharge type={type} userId={userId} startDate={startDate} endDate={endDate} status="pending" />
                </div>
              )}

              <div className="pt-4 flex gap-3">
                <button type="submit" disabled={saveMutation.isPending} className="flex-1 justify-center rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors">
                  {saveMutation.isPending
                    ? 'Wird gespeichert...'
                    : absence
                      ? 'Änderungen speichern'
                      : isAdmin
                        ? 'Abwesenheit eintragen'
                        : 'Antrag stellen'}
                </button>
                <button type="button" onClick={onClose} className="flex-1 justify-center rounded-lg bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50 transition-colors">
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
