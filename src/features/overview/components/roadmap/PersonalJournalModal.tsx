import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Feather, Plus, Trash2, FileText } from 'lucide-react';
import type { JournalEntry } from '@/features/overview/data/roadmapNotes';

interface PersonalJournalModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: JournalEntry[];
  initialMode: 'new' | 'edit';
  initialEntryId?: string | null;
  onAddEntry: (title: string, content: string) => Promise<JournalEntry>;
  onUpdateEntry: (id: string, title: string, content: string) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return '';
  }
}

export const PersonalJournalModal: React.FC<PersonalJournalModalProps> = ({
  isOpen,
  onClose,
  entries,
  initialMode,
  initialEntryId,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
}) => {
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Initialize state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setConfirmDeleteId(null);

    if (initialMode === 'new' || entries.length === 0) {
      setActiveEntryId(null);
      setTitle('');
      setContent('');
    } else {
      const target =
        (initialEntryId && entries.find((e) => e.id === initialEntryId)) || entries[0];
      setActiveEntryId(target.id);
      setTitle(target.title);
      setContent(target.content);
    }

    const timer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, initialMode, initialEntryId]);

  const handleSelectEntry = (entry: JournalEntry) => {
    setActiveEntryId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setConfirmDeleteId(null);
  };

  const handleStartNew = () => {
    setActiveEntryId(null);
    setTitle('');
    setContent('');
    setConfirmDeleteId(null);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  };

  const handleSave = async () => {
    if (!content.trim() && !title.trim()) return;
    setIsSaving(true);
    try {
      if (activeEntryId === null) {
        const created = await onAddEntry(title, content);
        setActiveEntryId(created.id);
        setTitle(created.title);
      } else {
        await onUpdateEntry(activeEntryId, title, content);
      }
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await onDeleteEntry(id);
    setConfirmDeleteId(null);
    if (activeEntryId === id) {
      const remaining = entries.filter((e) => e.id !== id);
      if (remaining.length > 0) {
        handleSelectEntry(remaining[0]);
      } else {
        handleStartNew();
      }
    }
  };

  // Lock background scroll & keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const origStyle = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = origStyle;
      window.removeEventListener('keydown', handleKeyDown);
    };
  });

  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  const activeEntry = activeEntryId ? entries.find((e) => e.id === activeEntryId) : null;
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  const charCount = content.length;

  const formattedDate = activeEntry?.updatedAt
    ? new Date(activeEntry.updatedAt).toLocaleString('en-MY', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journal-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl overflow-hidden backdrop-blur-2xl">
        {/* Ambient Top Glow */}
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500" />
        <div className="absolute -top-24 left-1/3 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-white/[0.08] relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-sky-500/20 border border-indigo-400/30 flex items-center justify-center text-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.2)] shrink-0">
              <Feather size={20} />
            </div>
            <div>
              <h2
                id="journal-modal-title"
                className="text-lg font-bold tracking-tight text-white flex items-center gap-2"
              >
                Personal Journal & Manifesto
              </h2>
              <p className="text-xs text-white/50">
                Diari dan manifesto janji aku pada diri sendiri
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
            aria-label="Close Journal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative z-10">
          {/* Left Sidebar: Entries List & New Journal Button */}
          <div className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-white/[0.08] bg-slate-950/30 p-3 sm:p-4 flex flex-col gap-3 max-h-48 md:max-h-none overflow-y-auto">
            <button
              type="button"
              onClick={handleStartNew}
              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 ${
                activeEntryId === null
                  ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.2)]'
                  : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/85'
              }`}
            >
              <Plus size={14} />
              <span>Tulis Journal Baru</span>
            </button>

            <div className="text-[11px] font-semibold uppercase tracking-wider text-white/35 px-1">
              Catatan ({entries.length})
            </div>

            <div className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0">
              {entries.length === 0 ? (
                <p className="text-xs text-white/35 px-2 py-2 italic">
                  Belum ada catatan tersimpan.
                </p>
              ) : (
                entries.map((entry) => {
                  const isActive = entry.id === activeEntryId;
                  const isConfirming = confirmDeleteId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      onClick={() => handleSelectEntry(entry)}
                      className={`group shrink-0 md:shrink w-48 md:w-full p-2.5 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-2 ${
                        isActive
                          ? 'bg-white/[0.08] border-sky-400/40 text-white'
                          : 'bg-white/[0.02] border-white/[0.06] text-white/65 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                          <FileText size={12} className={isActive ? 'text-sky-400 shrink-0' : 'text-white/40 shrink-0'} />
                          <span className="truncate">{entry.title || 'Tanpa Tajuk'}</span>
                        </div>
                        <div className="text-[10px] text-white/40 mt-1 font-mono">
                          {formatShortDate(entry.updatedAt)}
                        </div>
                      </div>

                      {isConfirming ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(entry.id);
                          }}
                          className="px-2 py-0.5 rounded-md bg-red-500/25 border border-red-400/50 text-[10px] text-red-200 font-semibold shrink-0 hover:bg-red-500/40"
                        >
                          Padam?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(entry.id);
                          }}
                          title="Padam catatan"
                          aria-label="Padam catatan"
                          className="opacity-60 md:opacity-0 md:group-hover:opacity-100 hover:text-red-400 p-1 rounded-lg transition-all shrink-0"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Editor Area */}
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto flex flex-col">
            <div className="flex items-center justify-between text-xs text-white/40 mb-2 px-1">
              <span>
                {activeEntryId === null
                  ? 'Catatan Baru — mula taip di bawah'
                  : 'Mengedit catatan sedia ada'}
              </span>
              {formattedDate && <span>Disimpan: {formattedDate}</span>}
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tajuk journal (pilihan, cth: Refleksi Hari Ini)..."
              className="w-full mb-3 px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 focus:border-sky-400/50 focus:bg-white/[0.06] focus:outline-none text-white text-sm sm:text-base font-semibold placeholder:text-white/25 transition-all"
            />

            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tulis apa yang ada di fikiran anda hari ini..."
              className="w-full flex-1 min-h-[280px] sm:min-h-[380px] p-4 sm:p-5 rounded-2xl bg-white/[0.03] border border-white/10 focus:border-accent-mint/50 focus:bg-white/[0.05] focus:outline-none text-white text-sm sm:text-base leading-relaxed placeholder:text-white/25 resize-none transition-all font-sans"
            />

            <div className="flex items-center justify-between text-xs text-white/40 mt-3 px-1">
              <span>
                {wordCount} words • {charCount} characters
              </span>
              <span className="hidden sm:inline text-white/30">Tekan Ctrl + Enter untuk simpan pantas</span>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-t border-white/[0.08] bg-slate-950/40 relative z-10">
          <div className="flex items-center gap-2 text-xs text-white/50">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Tersimpan secara setempat & disegerakkan ke peranti anda</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-all"
            >
              Tutup
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || (!content.trim() && !title.trim())}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-950 bg-accent-mint hover:bg-emerald-400 active:scale-95 transition-all flex items-center gap-2 shadow-[0_0_20px_rgba(52,211,153,0.3)] disabled:opacity-50"
            >
              {savedSuccess ? (
                <>
                  <Check size={16} />
                  <span>Tersimpan!</span>
                </>
              ) : (
                <>
                  <Check size={16} />
                  <span>{isSaving ? 'Menyimpan...' : activeEntryId === null ? 'Simpan Journal Baru' : 'Save Journal'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
