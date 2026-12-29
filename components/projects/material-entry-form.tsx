'use client';

import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '@/lib/api';

const emptyRow = (id: number, categoryId = '') => ({ id, categoryId, name: '', quantity: '' });
const grid = 'md:grid md:grid-cols-[1fr_1.4fr_1fr_2.75rem] md:gap-2';
const field = 'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-blue-500 md:text-sm';

export function MaterialEntryForm({ projectId, categories, onClose }: {
  projectId: string;
  categories: { id: string; name: string }[];
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [rows, setRows] = useState([emptyRow(0)]);
  const nextId = useRef(1);
  const lastCategory = useRef('');
  const [submitted, setSubmitted] = useState(false);
  const filled = rows.filter(row => row.name.trim() || row.quantity.trim());
  const exists = (id: string) => !id || categories.some(category => category.id === id);
  const invalid = (row: typeof rows[number]) =>
    !exists(row.categoryId) || !row.name.trim() || !row.quantity.trim();
  const save = useMutation({
    mutationFn: () => api.addProjectMaterials(projectId, filled),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['projectMaterials', projectId] });
      toast.success(filled.length === 1 ? 'Material hinzugefügt' : `${filled.length} Positionen gespeichert`);
      onClose();
    },
    onError: () => {
      client.invalidateQueries({ queryKey: ['materialCategories', projectId] });
    },
  });

  function addRow() {
    const category = lastCategory.current;
    const row = emptyRow(nextId.current++, exists(category) ? category : '');
    setRows(current => [...current, row]);
    requestAnimationFrame(() => document.getElementById(`material-name-${row.id}`)?.focus());
  }

  return (
    <form className="border-b border-slate-200 bg-slate-50 p-4 md:p-6" onSubmit={event => {
      event.preventDefault();
      setSubmitted(true);
      if (filled.length && !filled.some(invalid) && !save.isPending) save.mutate();
    }}>
      <fieldset disabled={save.isPending} className="min-w-0 space-y-3">
        <legend className="sr-only">Material hinzufügen</legend>
        <div aria-hidden className={`hidden text-xs font-semibold text-slate-600 ${grid}`}>
          <span>Kategorie</span><span>Material</span><span>Anzahl / Menge</span>
        </div>
        {rows.map((row, index) => {
          const position = `Position ${index + 1}`;
          const update = (patch: Partial<typeof row>) =>
            setRows(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item));
          const missing = !exists(row.categoryId);
          return (
            <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-3 md:border-0 md:bg-transparent md:p-0">
              <div className={`space-y-2 md:items-center md:space-y-0 ${grid}`}>
                <strong className="text-sm text-slate-700 md:hidden">{position}</strong>
                <label className="block min-w-0 text-xs text-slate-600">
                  <span className="md:sr-only">Kategorie</span>
                  <select className={field} aria-label={`Kategorie ${position}`} value={row.categoryId}
                    onChange={event => {
                      lastCategory.current = event.target.value;
                      update({ categoryId: event.target.value });
                    }}>
                    <option value="">Ohne Kategorie</option>
                    {missing && <option value={row.categoryId} disabled>Kategorie nicht verfügbar</option>}
                    {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <label className="block min-w-0 text-xs text-slate-600">
                  <span className="md:sr-only">Material</span>
                  <input id={`material-name-${row.id}`} aria-label={`Material ${position}`} className={field}
                    placeholder="z. B. NYM-J 3×1,5" value={row.name} onChange={e => update({ name: e.target.value })} />
                </label>
                <label className="block min-w-0 text-xs text-slate-600">
                  <span className="md:sr-only">Anzahl / Menge</span>
                  <input aria-label={`Anzahl / Menge ${position}`} className={field} placeholder="z. B. 25 m"
                    value={row.quantity} onChange={e => update({ quantity: e.target.value })}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && index === rows.length - 1) {
                        e.preventDefault();
                        addRow();
                      }
                    }} />
                </label>
                <button type="button" aria-label={`${position} entfernen`}
                  className="inline-flex min-h-11 items-center justify-center gap-2 text-sm text-red-600"
                  onClick={() => setRows(current => current.length === 1 ? [emptyRow(row.id)] : current.filter(item => item.id !== row.id))}>
                  <Trash2 size={16} /><span className="md:hidden">Entfernen</span>
                </button>
              </div>
              {submitted && filled.includes(row) && invalid(row) && (
                <p role="alert" className="mt-1 text-sm text-red-600">
                  {missing ? 'Bitte die Kategorie neu auswählen.' : 'Bitte Material und Menge ergänzen.'}
                </p>
              )}
            </div>
          );
        })}
        {submitted && !filled.length && <p role="alert" className="text-sm text-red-600">Bitte mindestens eine Position eintragen.</p>}
        {save.isError && <p role="alert" className="text-sm text-red-600">Speichern fehlgeschlagen. Bitte die Eingaben prüfen und erneut versuchen.</p>}
        <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
          <button type="button" onClick={addRow} className="mr-auto inline-flex items-center gap-1 py-3 text-blue-600">
            <Plus size={16} /> Zeile hinzufügen
          </button>
          <button type="button" className="py-3 text-slate-600" onClick={() => {
            if (!filled.length || confirm('Nicht gespeicherte Positionen verwerfen?')) onClose();
          }}>Abbrechen</button>
          <button type="submit" className="w-full rounded-lg bg-blue-600 px-4 py-3 text-white hover:bg-blue-700 disabled:opacity-50 md:w-auto">
            {save.isPending ? 'Speichert…' : 'Alle Positionen speichern'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
