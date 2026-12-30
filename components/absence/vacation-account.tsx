'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import toast from 'react-hot-toast';

type Balance = {
  user_id: string;
  entitlement: number;
  inherited: boolean;
  carry: number;
  approved: number;
  remaining: number;
};

const yearFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric' });
const berlinYear = () => Number(yearFormat.format(new Date()));

export function useVacationYear(viewer?: string) {
  const [current, setCurrent] = useState(berlinYear);
  const [selected, select] = useState<number>();
  const year = selected ?? current;
  useEffect(() => {
    const refresh = () => setCurrent(berlinYear());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const balances = useVacationBalances(viewer, year);
  const picker = (
    <select aria-label="Urlaubsjahr" value={year} onChange={event => select(Number(event.target.value))}
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
      {Array.from({ length: current + 3 - 2026 }, (_, i) => <option key={i}>{2026 + i}</option>)}
    </select>
  );
  return { ...balances, picker };
}

export function useVacationBalances(viewer: string | undefined, year: number) {
  const query = useQuery({
    queryKey: ['absences', 'annual', viewer, year],
    enabled: !!viewer,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_vacation_balances', { target_year: year });
      if (error) throw error;
      return data as Balance[];
    },
  });
  return { year, query, account: (id?: string) => query.data?.find(row => row.user_id === id) };
}

export function VacationEditor({ userId, year, balance }: { userId: string; year: number; balance: Balance }) {
  const [draft, setDraft] = useState<string>();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (days: number) => {
      const { error } = await supabase.rpc('save_vacation_entitlement', {
        target_user: userId, target_year: year, annual_days: days,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['absences', 'annual'] });
      setDraft(undefined);
      toast.success(`Urlaubsanspruch für ${year} gespeichert`);
    },
    onError: () => toast.error('Urlaubsanspruch konnte nicht gespeichert werden.'),
  });
  return (
    <form className="mt-4 space-y-2 border-t border-slate-100 pt-4" onSubmit={event => {
      event.preventDefault();
      save.mutate(Number(draft ?? balance.entitlement));
    }}>
      <label htmlFor={`days-${year}-${userId}`} className="text-sm font-semibold text-slate-800">Jahresanspruch {year} in Tagen</label>
      <div className="flex items-center gap-2">
        <input id={`days-${year}-${userId}`} type="number" min="0" max="366" required disabled={save.isPending}
          value={draft ?? balance.entitlement} onChange={event => setDraft(event.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
        <button disabled={save.isPending || (draft === undefined && !balance.inherited)}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {save.isPending ? 'Speichert…' : 'Speichern'}
        </button>
      </div>
      {balance.inherited && <p className="text-xs text-slate-500">Automatisch aus {year - 1} übernommen. Mit „Speichern“ für {year} festlegen.</p>}
      <p className="text-xs text-slate-600">Übertrag {balance.carry} · Genehmigt {balance.approved} · Verfügbar {balance.remaining}</p>
    </form>
  );
}
