'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { exportProjectPdf } from '@/lib/project-pdf';
import { ProjectTimeSummary } from './project-time-summary';
import { MaterialEntryForm } from './material-entry-form';
import { ProjectDocumentsCard } from './project-documents-card';
import { EntryModal } from '@/components/time/entry-modal';
import { useEffect, useMemo, useState, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, Upload, FileText, ImageIcon, Users, Plus, Trash2, UserPlus, Package, Edit2, MapPin, Navigation, Download, Maximize2, X, UserRound, Phone, FileDown, ChevronDown, ChevronRight, Settings2, Archive, ArchiveRestore, Clock } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';
import toast from 'react-hot-toast';

interface ProjectNote {
  id: string;
  text: string;
  createdAt: string;
  authorName: string;
  userId: string | null;
}

interface ProjectImage {
  id: string;
  url: string;
  storagePath?: string | null;
}

interface ProjectMaterial {
  billed: boolean;
  id: string;
  name: string;
  quantity: string;
  categoryId: string | null;
  categoryName: string | null;
  createdAt: string;
}

interface MaterialCategory {
  id: string;
  name: string;
  createdAt: string;
}

const UNCATEGORIZED_ID = 'uncategorized';

interface Project {
  id: string;
  clientId: string;
  name: string;
  archivedAt: string | null;
  archivedBy: string | null;
  isArchived: boolean;
  notes: ProjectNote[];
  images: ProjectImage[];
}

export function ProjectDetailView({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [isTimeEntryOpen, setIsTimeEntryOpen] = useState(false);
  const [addingMaterial, setAddingMaterial] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<ProjectMaterial | null>(null);
  const [expandedMaterialGroups, setExpandedMaterialGroups] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const saved = window.localStorage.getItem(`material-groups:${projectId}`);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [selectedImage, setSelectedImage] = useState<ProjectImage | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  
  const { data: project, isLoading: projectLoading, isError: projectFailed } = useQuery<Project>({
    queryKey: ['project', projectId], 
    queryFn: () => api.getProject(projectId) as Promise<Project>
  });
  
  const { data: clients, isLoading: clientsLoading } = useQuery({ queryKey: ['clients'], queryFn: api.getClients });
  const { data: members, isLoading: membersLoading } = useQuery({ 
    queryKey: ['projectMembers', projectId], 
    queryFn: () => api.getProjectMembers(projectId) 
  });
  const { data: currentUser, isLoading: currentUserLoading } = useQuery({ queryKey: ['currentUser'], queryFn: api.getCurrentUser });
  const isAdmin = currentUser?.role === 'admin';
  const { data: materials, isLoading: materialsLoading, isError: materialsFailed, refetch: reloadMaterials } = useQuery<ProjectMaterial[]>({
    queryKey: ['projectMaterials', projectId, currentUser?.id, isAdmin],
    enabled: !!currentUser,
    queryFn: () => api.getProjectMaterials(projectId, isAdmin)
  });
  const { data: materialCategories = [], isLoading: categoriesLoading } = useQuery<MaterialCategory[]>({
    queryKey: ['materialCategories', projectId],
    queryFn: () => api.getMaterialCategories(projectId) as Promise<MaterialCategory[]>,
  });
  const { data: allUsers, isLoading: usersLoading } = useQuery({ queryKey: ['users'], queryFn: api.getUsers });
  const { data: assignments, isLoading: assignmentsLoading } = useQuery({ queryKey: ['assignments'], queryFn: api.getAssignments });
  const materialBilling = useMutation({
    mutationFn: (item: ProjectMaterial) => api.setMaterialBilled(item.id, !item.billed),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projectMaterials', projectId] }),
    onError: () => toast.error('Abrechnungsstatus konnte nicht gespeichert werden.'),
  });

  const noteMutation = useMutation({
    mutationFn: (text: string) => api.addProjectNote(projectId, text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setNewNote('');
      toast.success('Notiz hinzugefügt');
      queryClient.invalidateQueries({ queryKey: ['recentProjectNotes'] });
    }
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => api.updateProjectNote(id, text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      setEditingNoteId(null);
      setEditingNoteText('');
      toast.success('Notiz aktualisiert');
      queryClient.invalidateQueries({ queryKey: ['recentProjectNotes'] });
    },
    onError: (error: Error) => toast.error(`Notiz konnte nicht gespeichert werden: ${error.message}`),
  });

  const imageMutation = useMutation({
    mutationFn: (file: File) => api.addProjectImage(projectId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      toast.success('Bild hochgeladen');
    },
    onError: (error: Error) => toast.error(`Fehler beim Hochladen: ${error.message}`),
    onSettled: () => {
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
  });

  const deleteImageMutation = useMutation({
    mutationFn: (image: ProjectImage) => api.deleteProjectImage(image.id),
    onSuccess: (_data, image) => {
      if (selectedImage?.id === image.id) setSelectedImage(null);
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      toast.success('Bild gelöscht');
    },
    onError: (error: Error) => toast.error(`Bild konnte nicht gelöscht werden: ${error.message}`),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) => api.removeProjectMember(projectId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectMembers', projectId] });
      toast.success('Mitarbeiter entfernt');
    }
  });

  const deleteMaterialMutation = useMutation({
    mutationFn: (id: string) => api.deleteProjectMaterial(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projectMaterials', projectId] });
      toast.success('Material entfernt');
    }
  });

  const archiveMutation = useMutation({
    mutationFn: () => api.archiveProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['recentProjectNotes'] });
      toast.success('Auftrag archiviert');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const reactivateMutation = useMutation({
    mutationFn: () => api.reactivateProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Auftrag reaktiviert');
    },
    onError: (error: Error) => toast.error(`Reaktivierung fehlgeschlagen: ${error.message}`),
  });

  const billedCount = isAdmin ? materials?.filter(item => item.billed).length ?? 0 : 0;
  const materialGroups = useMemo(() => {
    const grouped = new Map<string, ProjectMaterial[]>();
    (materials || []).forEach(material => {
      const groupId = material.categoryId || UNCATEGORIZED_ID;
      grouped.set(groupId, [...(grouped.get(groupId) || []), material]);
    });

    const categoryGroups = materialCategories
      .filter(category => grouped.has(category.id))
      .map(category => ({ id: category.id, name: category.name, materials: grouped.get(category.id) || [] }));
    const uncategorized = grouped.get(UNCATEGORIZED_ID);
    if (uncategorized?.length) {
      categoryGroups.push({ id: UNCATEGORIZED_ID, name: 'Ohne Kategorie', materials: uncategorized });
    }
    return categoryGroups;
  }, [materialCategories, materials]);

  useEffect(() => {
    window.localStorage.setItem(`material-groups:${projectId}`, JSON.stringify(expandedMaterialGroups));
  }, [expandedMaterialGroups, projectId]);

  const setAllMaterialGroups = (expanded: boolean) => {
    setExpandedMaterialGroups(Object.fromEntries(materialGroups.map(group => [group.id, expanded])));
  };

  const toggleMaterialGroup = (groupId: string) => {
    setExpandedMaterialGroups(current => ({ ...current, [groupId]: !(current[groupId] ?? true) }));
  };

  if (projectLoading || currentUserLoading) return <div className="text-slate-500">Lade Auftrag...</div>;
  if (projectFailed || !project || (project.isArchived && currentUser?.role !== 'admin')) return <div className="text-red-500">Auftrag nicht verfügbar.</div>;

  const client = clients?.find(c => c.id === project.clientId);
  const billingCheckbox = (item: ProjectMaterial) => (
    <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 text-xs text-slate-600 md:justify-center">
      <input type="checkbox" className="size-4 accent-blue-600 disabled:opacity-50"
        aria-label={`Abgerechnet · ${item.name} · ${item.quantity}`}
        checked={item.billed} disabled={materialBilling.isPending || materialsFailed}
        onChange={() => materialBilling.mutate(item)} />
      <span className="md:hidden">Abgerechnet</span>
    </label>
  );
  const isArchived = project.isArchived;
  const canBookTime = Boolean(currentUser && !isArchived && client);
  const clientAddress = client?.address?.trim();
  const contactPerson = client?.contactPerson?.trim();
  const clientPhone = client?.phone?.trim();
  const directionsUrl = clientAddress
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(clientAddress)}`
    : null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    imageMutation.mutate(file);
  };

  const handleImageDownload = async (image: ProjectImage, index: number) => {
    try {
      const response = await fetch(image.url);
      if (!response.ok) throw new Error('Das Bild konnte nicht geladen werden.');
      const blob = await response.blob();
      const extensionByType: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
      };
      const extension = extensionByType[blob.type] || 'jpg';
      const safeProjectName = project.name.replace(/[^a-z0-9äöüß_-]+/gi, '-').replace(/^-|-$/g, '') || 'auftrag';
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `${safeProjectName}-bild-${index + 1}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Fehler beim Herunterladen.');
    }
  };

  const handleImageDelete = (image: ProjectImage) => {
    if (window.confirm('Soll dieses Bild wirklich dauerhaft gelöscht werden?')) {
      deleteImageMutation.mutate(image);
    }
  };

  const handleEditMaterial = (material: ProjectMaterial) => {
    if (isArchived) return;
    setEditingMaterial(material);
  };

  const handleArchive = () => {
    if (confirm(`Auftrag "${project.name}" archivieren? Er ist anschließend schreibgeschützt und kann jederzeit reaktiviert werden.`)) {
      archiveMutation.mutate();
    }
  };

  const handleProjectPdfExport = async () => {
    setIsExportingPdf(true);
    try {
      const result = await exportProjectPdf({
        project,
        client,
        members: members || [],
        materials: materials || [],
        assignments: (assignments || []).filter(assignment => assignment.projectId === projectId),
        userNames: new Map((allUsers || []).map(user => [user.id, user.name])),
        createdBy: currentUser?.name,
      });
      if (result.skippedImages) {
        toast(`PDF erstellt. ${result.skippedImages} Bild(er) konnten nicht eingebettet werden.`);
      } else {
        toast.success('Auftrags-PDF erstellt');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'PDF konnte nicht erstellt werden.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/projects" className="inline-flex items-center text-[14px] text-slate-500 hover:text-slate-900 transition-colors mb-4">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Zurück zu Aufträgen
        </Link>
        <div className="border-b border-slate-200 pb-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-[13px] font-semibold text-blue-700 mb-2">
                {client?.name || 'Unbekannter Kunde'}
              </div>
              <h2 className="text-[28px] font-bold text-slate-900 tracking-tight leading-none">{project.name}</h2>
              <div className="mt-3 flex items-start gap-2 text-[14px] text-slate-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{clientAddress || 'Keine Adresse hinterlegt'}</span>
              </div>
              <div className="mt-2 flex items-start gap-2 text-[14px] text-slate-600">
                <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>{contactPerson || 'Kein Ansprechpartner hinterlegt'}</span>
              </div>
              <div className="mt-2 flex items-start gap-2 text-[14px] text-slate-600">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                {clientPhone ? (
                  <a href={`tel:${clientPhone}`} className="font-medium text-blue-600 hover:text-blue-700 hover:underline">
                    {clientPhone}
                  </a>
                ) : (
                  <span>Keine Telefonnummer hinterlegt</span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {currentUser && !isArchived && (
                <div className="flex flex-col gap-1">
                  <button type="button" disabled={!canBookTime || (isAdmin && usersLoading)}
                    onClick={() => setIsTimeEntryOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                    <Clock className="h-4 w-4" /> Zeit erfassen
                  </button>
                  {!clientsLoading && !client && (
                    <p className="text-xs text-slate-500">
                      {project.clientId ? 'Der verknüpfte Kunde ist nicht verfügbar.' : 'Dem Auftrag ist kein Kunde zugeordnet.'}
                    </p>
                  )}
                </div>
              )}
              {isAdmin && (isArchived ? (
                <button
                  type="button"
                  onClick={() => reactivateMutation.mutate()}
                  disabled={reactivateMutation.isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-2.5 text-[14px] font-semibold text-green-700 shadow-sm transition-colors hover:bg-green-100 disabled:opacity-60"
                >
                  <ArchiveRestore className="h-4 w-4" />
                  {reactivateMutation.isPending ? 'Wird reaktiviert...' : 'Reaktivieren'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleArchive}
                  disabled={archiveMutation.isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-[14px] font-semibold text-amber-700 shadow-sm transition-colors hover:bg-amber-100 disabled:opacity-60"
                >
                  <Archive className="h-4 w-4" />
                  {archiveMutation.isPending ? 'Wird archiviert...' : 'Archivieren'}
                </button>
              ))}
              <button
                type="button"
                onClick={handleProjectPdfExport}
                disabled={isExportingPdf || clientsLoading || membersLoading || materialsLoading || usersLoading || assignmentsLoading}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[14px] font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
              >
                <FileDown className="h-4 w-4" />
                {isExportingPdf ? 'PDF wird erstellt...' : 'Auftrag als PDF'}
              </button>
              {directionsUrl ? (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
                >
                  <Navigation className="h-4 w-4" />
                  Anfahrt
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Für diesen Kunden ist keine Adresse hinterlegt."
                  className="inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-slate-200 px-4 py-2.5 text-[14px] font-semibold text-slate-500"
                >
                  <Navigation className="h-4 w-4" />
                  Anfahrt
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {isArchived && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[14px] text-amber-900">
          <Archive className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Dieser Auftrag ist archiviert.</p>
            <p className="mt-0.5 text-amber-800">Die vorhandenen Daten können weiterhin angesehen und exportiert werden. Neue Einträge und Änderungen sind erst nach der Reaktivierung möglich.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Projekt-Team Sektion */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-slate-400" />
                <h3 className="text-[16px] font-bold text-slate-900 leading-none">Projekt-Team</h3>
              </div>
              {isAdmin && !isArchived && (
                <button
                  onClick={() => setIsMemberModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  Mitarbeiter zuweisen
                </button>
              )}
            </div>
            <div className="p-6">
              {membersLoading ? (
                <div className="text-slate-400 text-sm">Lade Team...</div>
              ) : !members || members.length === 0 ? (
                <div className="text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-[13px] text-slate-500">Noch keine Mitarbeiter zugewiesen</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {members.map((member: any) => (
                    <div key={member.userId} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-xs font-bold">
                          {member.user.name.charAt(0)}
                        </div>
                        <span className="text-[14px] font-medium text-slate-700">{member.user.name}</span>
                      </div>
                      {isAdmin && !isArchived && (
                        <button 
                          onClick={() => removeMemberMutation.mutate(member.userId)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Material Sektion */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-slate-400" />
                <h3 className="text-[16px] font-bold text-slate-900 leading-none">Materialliste</h3>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                {!isArchived && (
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-600 hover:text-blue-700 transition-colors"
                  >
                    <Settings2 className="w-4 h-4" />
                    Kategorien verwalten
                  </button>
                )}
                {!isArchived && !addingMaterial && (
                  <button
                    type="button"
                    onClick={() => setAddingMaterial(true)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Material hinzufügen
                  </button>
                )}
              </div>
            </div>
            {isAdmin && materials && !materialsFailed && (
              <dl aria-label="Abrechnung der Materialpositionen" aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-slate-100 px-6 py-4 text-sm tabular-nums">
                <div className="flex items-baseline gap-2">
                  <dt className="text-slate-500">{materials.length === 1 ? 'Position' : 'Positionen'} gesamt</dt>
                  <dd className="order-first text-xl font-bold text-slate-900">{materials.length}</dd>
                </div>
                <div className="ml-auto">
                  <dt className="text-slate-500">Abgerechnet</dt>
                  <dd className="font-semibold text-emerald-700 dark:text-emerald-400">{billedCount}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Offen</dt>
                  <dd className="font-semibold text-slate-900">{materials.length - billedCount}</dd>
                </div>
              </dl>
            )}
            {!isArchived && addingMaterial && (
              <MaterialEntryForm key={projectId} projectId={projectId} categories={materialCategories}
                onClose={() => setAddingMaterial(false)} />
            )}
            <div className="p-6">
              {materialsFailed ? (
                <p role="alert" className="text-sm text-red-600">Materialliste konnte nicht geladen werden. <button type="button" className="underline" onClick={() => reloadMaterials()}>Erneut versuchen</button></p>
              ) : materialsLoading || categoriesLoading ? (
                <div className="text-slate-400 text-sm">Lade Material...</div>
              ) : !materials || materials.length === 0 ? (
                <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-[13px] text-slate-500">Noch kein Material erfasst</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {materialGroups.length > 1 && (
                    <div className="flex justify-end gap-3 text-[12px] font-semibold">
                      <button type="button" onClick={() => setAllMaterialGroups(true)} className="text-blue-600 hover:text-blue-700">
                        Alle öffnen
                      </button>
                      <button type="button" onClick={() => setAllMaterialGroups(false)} className="text-slate-500 hover:text-slate-700">
                        Alle schließen
                      </button>
                    </div>
                  )}
                  {materialGroups.map(group => {
                    const isExpanded = expandedMaterialGroups[group.id] ?? true;
                    const regionId = `material-group-${group.id}`;
                    return (
                      <section key={group.id} className="overflow-hidden rounded-xl border border-slate-200">
                        <button
                          type="button"
                          onClick={() => toggleMaterialGroup(group.id)}
                          aria-expanded={isExpanded}
                          aria-controls={regionId}
                          className="flex w-full items-center justify-between gap-3 bg-slate-50 px-4 py-3 text-left hover:bg-slate-100 transition-colors"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {isExpanded ? <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />}
                            <span className="truncate text-[14px] font-bold text-slate-800">{group.name}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 border border-slate-200">
                            {group.materials.length} {group.materials.length === 1 ? 'Eintrag' : 'Einträge'}
                          </span>
                        </button>
                        {isExpanded && (
                          <div id={regionId} className="overflow-x-auto">
                            <table className="w-full text-left text-[14px]">
                              <thead>
                                <tr className="text-slate-400 font-semibold uppercase tracking-wider text-[11px] border-b border-slate-100">
                                  <th className="px-4 py-3">Bezeichnung</th>
                                  <th className="py-3">Anzahl</th>
                                  {isAdmin && <th className="hidden py-3 text-center md:table-cell">Abgerechnet</th>}
                                  {!isArchived && <th className="py-3 text-right pr-4">Aktionen</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-50">
                                {group.materials.map(item => (
                                  <tr key={item.id} className="group hover:bg-slate-50/50 transition-colors">
                                    <td className="py-3 pl-4 pr-3 font-medium text-slate-700">
                                      <span className={isAdmin && item.billed ? 'line-through decoration-current/50' : ''}>{item.name}</span>
                                      {isAdmin && <div className="md:hidden">{billingCheckbox(item)}</div>}
                                    </td>
                                    <td className="py-3 pr-3 text-slate-600">
                                      <span className={isAdmin && item.billed ? 'line-through decoration-current/50' : ''}>{item.quantity}</span>
                                    </td>
                                    {isAdmin && <td className="hidden text-center md:table-cell">{billingCheckbox(item)}</td>}
                                    {!isArchived && <td className="py-3 text-right pr-4">
                                      <div className="responsive-card-actions flex items-center justify-end gap-1 transition-opacity">
                                        <button
                                          type="button"
                                          onClick={() => handleEditMaterial(item)}
                                          className="p-1.5 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                          title="Bearbeiten"
                                          aria-label={`${item.name} bearbeiten`}
                                        >
                                          <Edit2 className="w-4 h-4" />
                                        </button>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => { if(confirm('Material wirklich löschen?')) deleteMaterialMutation.mutate(item.id); }}
                                            className="p-1.5 text-slate-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                            title="Löschen"
                                            aria-label={`${item.name} löschen`}
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </td>}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {isAdmin && <ProjectTimeSummary key={projectId} projectId={projectId} userId={currentUser.id} />}

          <div id="project-documentation" className="scroll-mt-6 bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-2">
              <FileText className="w-5 h-5 text-slate-400" />
              <h3 className="text-[16px] font-bold text-slate-900 leading-none">Auftrags-Dokumentation</h3>
            </div>
            {!isArchived && <div className="p-6 bg-slate-50 border-b border-slate-100">
              <form onSubmit={e => { e.preventDefault(); if (newNote.trim()) noteMutation.mutate(newNote); }}>
                <textarea
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Notiz oder Fortschritt eintragen..."
                  className="w-full rounded-xl border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] p-4 bg-white min-h-[100px] mb-3"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!newNote.trim() || noteMutation.isPending}
                    className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-[14px] font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    Notiz hinzufügen
                  </button>
                </div>
              </form>
            </div>}
            <div className="divide-y divide-slate-100">
              {!project.notes || project.notes.length === 0 ? (
                 <div className="p-8 text-center text-[14px] text-slate-500">
                   Es gibt noch keine Notizen für diesen Auftrag.
                 </div>
              ) : (
                project.notes.map((note: ProjectNote) => (
                  <div key={note.id} className="p-6 hover:bg-slate-50/50 transition-colors">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-400">
                        <span>{format(parseISO(note.createdAt), "dd. MMMM yyyy HH:mm", { locale: de })} Uhr</span>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <UserRound className="h-3.5 w-3.5" />
                          {note.authorName}
                        </span>
                      </div>
                      {!isArchived && (isAdmin || note.userId === currentUser?.id) && editingNoteId !== note.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(note.id);
                            setEditingNoteText(note.text);
                          }}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-700"
                          aria-label="Notiz bearbeiten"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          Bearbeiten
                        </button>
                      )}
                    </div>
                    {editingNoteId === note.id ? (
                      <form
                        className="space-y-3"
                        onSubmit={event => {
                          event.preventDefault();
                          if (editingNoteText.trim()) {
                            updateNoteMutation.mutate({ id: note.id, text: editingNoteText });
                          }
                        }}
                      >
                        <textarea
                          value={editingNoteText}
                          onChange={event => setEditingNoteText(event.target.value)}
                          className="min-h-[100px] w-full rounded-xl border border-slate-200 bg-white p-3 text-[14px] text-slate-800 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          aria-label="Notiz bearbeiten"
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(null);
                              setEditingNoteText('');
                            }}
                            disabled={updateNoteMutation.isPending}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                          >
                            Abbrechen
                          </button>
                          <button
                            type="submit"
                            disabled={!editingNoteText.trim() || updateNoteMutation.isPending}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                          >
                            {updateNoteMutation.isPending ? 'Speichert...' : 'Änderung speichern'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="text-[14px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {note.text}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-slate-400" />
                <h3 className="text-[16px] font-bold text-slate-900 leading-none">Bilder</h3>
              </div>
              {!isArchived && <button
                onClick={() => fileInputRef.current?.click()}
                disabled={imageMutation.isPending}
                className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                title="Bild hochladen"
                aria-label="Bild hochladen"
              >
                <Upload className="w-5 h-5" />
              </button>}
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                accept="image/*" 
                className="hidden" 
              />
            </div>
            <div className="p-6">
              {!project.images || project.images.length === 0 ? (
                <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-[13px] text-slate-500">Keine Bilder hochgeladen</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {project.images.map((img: ProjectImage, index: number) => (
                    <div key={img.id} className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <button
                        type="button"
                        onClick={() => setSelectedImage(img)}
                        className="h-full w-full cursor-zoom-in"
                        aria-label={`Auftragsbild ${index + 1} vergrößern`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img.url} alt={`Auftragsbild ${index + 1}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 text-white transition-colors group-hover:bg-slate-950/25">
                          <Maximize2 className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                      </button>
                      <div className="absolute right-2 top-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleImageDownload(img, index)}
                          className="rounded-lg bg-white/95 p-2 text-slate-700 shadow-sm transition-colors hover:bg-blue-600 hover:text-white"
                          title="Bild herunterladen"
                          aria-label={`Auftragsbild ${index + 1} herunterladen`}
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        {isAdmin && !isArchived && (
                          <button
                            type="button"
                            onClick={() => handleImageDelete(img)}
                            disabled={deleteImageMutation.isPending}
                            className="rounded-lg bg-white/95 p-2 text-slate-700 shadow-sm transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
                            title="Bild löschen"
                            aria-label={`Auftragsbild ${index + 1} löschen`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <ProjectDocumentsCard projectId={projectId} isArchived={isArchived} isAdmin={isAdmin} />
        </div>
      </div>

      {isTimeEntryOpen && canBookTime && client && (
        <EntryModal
          key={project.id}
          onClose={() => setIsTimeEntryOpen(false)}
          users={allUsers || []}
          currentUser={currentUser}
          fixedProject={{ id: project.id, name: project.name, clientId: client.id, clientName: client.name }}
        />
      )}

      {!isArchived && isMemberModalOpen && (
        <MemberModal 
          projectId={projectId}
          currentMembers={members || []}
          allUsers={allUsers || []}
          onClose={() => setIsMemberModalOpen(false)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['projectMembers', projectId] });
            setIsMemberModalOpen(false);
          }}
        />
      )}

      {!isArchived && editingMaterial && (
        <MaterialModal
          material={editingMaterial}
          categories={materialCategories}
          onClose={() => setEditingMaterial(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['projectMaterials', projectId] });
            setEditingMaterial(null);
          }}
        />
      )}

      {!isArchived && isCategoryModalOpen && (
        <MaterialCategoriesModal
          projectId={projectId}
          categories={materialCategories}
          onClose={() => setIsCategoryModalOpen(false)}
          onChanged={() => {
            queryClient.invalidateQueries({ queryKey: ['materialCategories', projectId] });
            queryClient.invalidateQueries({ queryKey: ['projectMaterials', projectId] });
          }}
        />
      )}

      {selectedImage && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 p-4" role="dialog" aria-modal="true" aria-label="Auftragsbild anzeigen">
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            className="absolute inset-0 cursor-zoom-out"
            aria-label="Bildansicht schließen"
          />
          <div className="relative z-10 flex max-h-full max-w-6xl flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={selectedImage.url} alt="Auftragsbild in Großansicht" className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl" />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleImageDownload(selectedImage, Math.max(0, project.images.findIndex(image => image.id === selectedImage.id)))}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-[14px] font-semibold text-slate-800 shadow-sm hover:bg-slate-100"
              >
                <Download className="h-4 w-4" />
                Herunterladen
              </button>
              {isAdmin && !isArchived && (
                <button
                  type="button"
                  onClick={() => handleImageDelete(selectedImage)}
                  disabled={deleteImageMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {deleteImageMutation.isPending ? 'Wird gelöscht...' : 'Löschen'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MemberModal({ projectId, currentMembers, allUsers, onClose, onSuccess }: any) {
  const [selectedUserId, setSelectedUserId] = useState('');

  const addMemberMutation = useMutation({
    mutationFn: (userId: string) => api.addProjectMember(projectId, userId),
    onSuccess: () => {
      onSuccess();
      toast.success('Mitarbeiter zugewiesen');
    },
    onError: (error: any) => {
      toast.error('Fehler: ' + error.message);
    }
  });

  const availableUsers = allUsers.filter((u: any) => !currentMembers.some((m: any) => m.userId === u.id));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUserId) {
      addMemberMutation.mutate(selectedUserId);
    }
  };

  return (
    <div className="relative z-50">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <div className="relative transform overflow-hidden rounded-2xl bg-white text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md">
            <div className="px-6 py-5 border-b border-slate-100">
               <h3 className="text-[18px] font-bold text-slate-900 leading-none">Mitarbeiter zuweisen</h3>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Mitarbeiter auswählen</label>
                <select 
                  required 
                  value={selectedUserId} 
                  onChange={e => setSelectedUserId(e.target.value)} 
                  className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border bg-white"
                >
                  <option value="">Bitte wählen...</option>
                  {availableUsers.map((u: any) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
                {availableUsers.length === 0 && (
                  <p className="mt-2 text-[12px] text-amber-600">Alle verfügbaren Mitarbeiter sind bereits zugewiesen.</p>
                )}
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="submit" 
                  disabled={!selectedUserId || addMemberMutation.isPending} 
                  className="flex-1 justify-center rounded-lg bg-blue-600 px-3 py-2.5 text-[14px] font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {addMemberMutation.isPending ? 'Wird zugewiesen...' : 'Zuweisen'}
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

function getMaterialCategoryError(error: unknown) {
  if (typeof error === 'object' && error && 'code' in error && error.code === '23505') {
    return 'Diese Kategorie existiert bereits.';
  }
  return error instanceof Error ? error.message : 'Die Änderung konnte nicht gespeichert werden.';
}

function MaterialModal({
  material,
  categories,
  onClose,
  onSuccess,
}: {
  material: ProjectMaterial;
  categories: MaterialCategory[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(material?.name || '');
  const [quantity, setQuantity] = useState(material?.quantity || '');
  const [categoryId, setCategoryId] = useState(material?.categoryId || '');

  const mutation = useMutation({
    mutationFn: () => api.updateProjectMaterial(material.id, name, quantity, categoryId || null),
    onSuccess: () => {
      onSuccess();
      toast.success('Material aktualisiert');
    },
    onError: (error: unknown) => {
      toast.error('Fehler: ' + getMaterialCategoryError(error));
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name && quantity) {
      mutation.mutate();
    }
  };

  return (
    <div className="relative z-50">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <div className="relative transform overflow-hidden rounded-2xl bg-white text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md">
            <div className="px-6 py-5 border-b border-slate-100">
               <h3 className="text-[18px] font-bold text-slate-900 leading-none">
                 Material bearbeiten
               </h3>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Bezeichnung</label>
                <input 
                  required 
                  type="text" 
                  value={name} 
                  onChange={e => setName(e.target.value)} 
                  className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" 
                  placeholder="z. B. NYM-J 3x1,5mm²" 
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Anzahl / Menge</label>
                <input 
                  required 
                  type="text" 
                  value={quantity} 
                  onChange={e => setQuantity(e.target.value)} 
                  className="block w-full rounded-lg border-slate-200 shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border" 
                  placeholder="z. B. 50m oder 5 Stück" 
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Kategorie</label>
                <select
                  value={categoryId}
                  onChange={event => setCategoryId(event.target.value)}
                  className="block w-full rounded-lg border-slate-200 bg-white shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-[14px] py-2.5 px-3 border"
                >
                  <option value="">Ohne Kategorie</option>
                  {categories.map(category => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </select>
                {categories.length === 0 && (
                  <p className="mt-1.5 text-[12px] text-slate-500">Neue Kategorien kannst du über „Kategorien verwalten“ anlegen.</p>
                )}
              </div>

              <div className="pt-2 flex gap-3">
                <button 
                  type="submit" 
                  disabled={!name || !quantity || mutation.isPending} 
                  className="flex-1 justify-center rounded-lg bg-blue-600 px-3 py-2.5 text-[14px] font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {mutation.isPending ? 'Wird gespeichert...' : 'Speichern'}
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

function MaterialCategoriesModal({
  projectId,
  categories,
  onClose,
  onChanged,
}: {
  projectId: string;
  categories: MaterialCategory[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const addMutation = useMutation({
    mutationFn: () => api.addMaterialCategory(projectId, newName),
    onSuccess: () => {
      setNewName('');
      onChanged();
      toast.success('Kategorie hinzugefügt');
    },
    onError: (error: unknown) => toast.error(getMaterialCategoryError(error)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => api.updateMaterialCategory(id, name),
    onSuccess: () => {
      setEditingId(null);
      setEditingName('');
      onChanged();
      toast.success('Kategorie aktualisiert');
    },
    onError: (error: unknown) => toast.error(getMaterialCategoryError(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteMaterialCategory(id),
    onSuccess: () => {
      onChanged();
      toast.success('Kategorie gelöscht');
    },
    onError: (error: unknown) => toast.error(getMaterialCategoryError(error)),
  });

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    if (newName.trim()) addMutation.mutate();
  };

  const handleDelete = (category: MaterialCategory) => {
    const confirmed = window.confirm(
      `Kategorie „${category.name}“ wirklich löschen? Zugeordnete Materialien bleiben erhalten und werden unter „Ohne Kategorie“ angezeigt.`,
    );
    if (confirmed) deleteMutation.mutate(category.id);
  };

  return (
    <div className="relative z-[60]">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}></div>
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="material-categories-title" className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white text-left shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h3 id="material-categories-title" className="text-[18px] font-bold text-slate-900">Materialkategorien</h3>
                <p className="mt-1 text-[12px] text-slate-500">Diese Kategorien gelten nur für diesen Auftrag.</p>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Kategorieverwaltung schließen">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-6">
              <form onSubmit={handleAdd} className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={event => setNewName(event.target.value)}
                  maxLength={80}
                  placeholder="Neue Kategorie"
                  aria-label="Name der neuen Kategorie"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-[14px] shadow-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                <button type="submit" disabled={!newName.trim() || addMutation.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2.5 text-[13px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  <Plus className="h-4 w-4" />
                  Hinzufügen
                </button>
              </form>

              <div className="mt-5 space-y-2">
                {categories.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-[13px] text-slate-500">
                    Noch keine Kategorien angelegt
                  </div>
                ) : categories.map(category => (
                  <div key={category.id} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
                    {editingId === category.id ? (
                      <input
                        autoFocus
                        type="text"
                        value={editingName}
                        onChange={event => setEditingName(event.target.value)}
                        maxLength={80}
                        aria-label={`Kategorie ${category.name} umbenennen`}
                        className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-[14px] focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-slate-700">{category.name}</span>
                    )}

                    {editingId === category.id ? (
                      <>
                        <button
                          type="button"
                          disabled={!editingName.trim() || updateMutation.isPending}
                          onClick={() => updateMutation.mutate({ id: category.id, name: editingName })}
                          className="rounded-lg px-2.5 py-2 text-[12px] font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                        >
                          Speichern
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className="rounded-lg px-2.5 py-2 text-[12px] font-semibold text-slate-500 hover:bg-slate-100">
                          Abbrechen
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => { setEditingId(category.id); setEditingName(category.name); }}
                          className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                          aria-label={`${category.name} bearbeiten`}
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(category)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          aria-label={`${category.name} löschen`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
