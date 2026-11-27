import { useState, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/nemoDb';
import {
  parseRoadmapNotes,
  serializeRoadmapNotes,
  type JournalEntry,
} from '../data/roadmapNotes';

const LOCAL_STORAGE_KEY = 'nemo_personal_diary';
const LOCAL_STORAGE_UPDATED_KEY = 'nemo_personal_diary_updated_at';
const LOCAL_ENTRIES_KEY = 'nemo_journal_entries';
const LOCAL_ENTRIES_UPDATED_KEY = 'nemo_journal_entries_updated_at';

function readInitialEntries(): { entries: JournalEntry[]; updatedAt: string | null } {
  if (typeof window === 'undefined') return { entries: [], updatedAt: null };

  try {
    const rawEntries = localStorage.getItem(LOCAL_ENTRIES_KEY);
    const entriesUpdated = localStorage.getItem(LOCAL_ENTRIES_UPDATED_KEY);
    if (rawEntries) {
      const parsed = JSON.parse(rawEntries);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { entries: parsed, updatedAt: entriesUpdated };
      }
    }

    // Auto-migrate legacy single personalDiary text if present
    const legacyText = localStorage.getItem(LOCAL_STORAGE_KEY);
    const legacyUpdated = localStorage.getItem(LOCAL_STORAGE_UPDATED_KEY);
    if (legacyText && legacyText.trim()) {
      const ts = legacyUpdated || new Date().toISOString();
      const migrated: JournalEntry[] = [
        {
          id: 'journal_legacy_main',
          title: 'Manifesto & Diari Utama',
          content: legacyText,
          createdAt: ts,
          updatedAt: ts,
        },
      ];
      localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(migrated));
      localStorage.setItem(LOCAL_ENTRIES_UPDATED_KEY, ts);
      return { entries: migrated, updatedAt: ts };
    }
  } catch {
    // ignore storage parse error
  }

  return { entries: [], updatedAt: null };
}

export function usePersonalDiary(currentYear: number, currentMonth: number) {
  const [initialState] = useState(readInitialEntries);
  const [entries, setEntries] = useState<JournalEntry[]>(initialState.entries);
  const [entriesUpdatedAt, setEntriesUpdatedAt] = useState<string | null>(initialState.updatedAt);

  // Query roadmap items to find any remote diary updates (e.g. synced from another device)
  const roadmapItems = useLiveQuery(() => db.monthlyRoadmaps.toArray(), []);

  useEffect(() => {
    if (!roadmapItems || roadmapItems.length === 0) return;

    let newestEntries: JournalEntry[] | null = null;
    let newestTime = entriesUpdatedAt ? new Date(entriesUpdatedAt).getTime() : 0;

    let fallbackLegacyText: string | null = null;
    let fallbackLegacyTime = 0;

    for (const item of roadmapItems) {
      if (!item.notes) continue;
      const parsed = parseRoadmapNotes(item.notes);

      if (parsed.journalEntries && parsed.journalEntriesUpdatedAt) {
        const itemTime = new Date(parsed.journalEntriesUpdatedAt).getTime();
        if (itemTime > newestTime) {
          newestTime = itemTime;
          newestEntries = parsed.journalEntries;
        }
      }

      if (parsed.personalDiary && parsed.personalDiary.trim() && parsed.diaryUpdatedAt) {
        const legacyTime = new Date(parsed.diaryUpdatedAt).getTime();
        if (legacyTime > fallbackLegacyTime) {
          fallbackLegacyTime = legacyTime;
          fallbackLegacyText = parsed.personalDiary;
        }
      }
    }

    if (newestEntries !== null) {
      setEntries(newestEntries);
      const isoTime = new Date(newestTime).toISOString();
      setEntriesUpdatedAt(isoTime);
      localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(newestEntries));
      localStorage.setItem(LOCAL_ENTRIES_UPDATED_KEY, isoTime);
    } else if (entries.length === 0 && fallbackLegacyText !== null) {
      const isoTime = new Date(fallbackLegacyTime).toISOString();
      const migrated: JournalEntry[] = [
        {
          id: 'journal_legacy_main',
          title: 'Manifesto & Diari Utama',
          content: fallbackLegacyText,
          createdAt: isoTime,
          updatedAt: isoTime,
        },
      ];
      setEntries(migrated);
      setEntriesUpdatedAt(isoTime);
      localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(migrated));
      localStorage.setItem(LOCAL_ENTRIES_UPDATED_KEY, isoTime);
    }
  }, [roadmapItems, entriesUpdatedAt, entries.length]);

  const persistEntries = useCallback(
    async (nextEntries: JournalEntry[]) => {
      const now = new Date().toISOString();
      const sorted = [...nextEntries].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );

      setEntries(sorted);
      setEntriesUpdatedAt(now);
      localStorage.setItem(LOCAL_ENTRIES_KEY, JSON.stringify(sorted));
      localStorage.setItem(LOCAL_ENTRIES_UPDATED_KEY, now);

      // Persist into the active monthlyRoadmaps record for multi-device sync
      const targetId = `rm_${currentYear}_${String(currentMonth).padStart(2, '0')}`;
      try {
        const existing = await db.monthlyRoadmaps.get(targetId);
        if (existing) {
          const notesObj = parseRoadmapNotes(existing.notes);
          notesObj.journalEntries = sorted;
          notesObj.journalEntriesUpdatedAt = now;
          await db.monthlyRoadmaps.put({
            ...existing,
            notes: serializeRoadmapNotes(notesObj),
            updatedAt: now,
          });
        } else {
          const notesObj = {
            bestVersionDays: [],
            journalEntries: sorted,
            journalEntriesUpdatedAt: now,
          };
          await db.monthlyRoadmaps.put({
            id: targetId,
            year: currentYear,
            month: currentMonth,
            theme: '-',
            primaryGoal: '-',
            strategy: '-',
            mascot: 'rocket',
            status: 'in_progress',
            notes: serializeRoadmapNotes(notesObj),
            createdAt: now,
            updatedAt: now,
          });
        }
      } catch (err) {
        console.warn('Failed to sync personal journal to monthlyRoadmaps:', err);
      }
    },
    [currentYear, currentMonth]
  );

  const addEntry = useCallback(
    async (title: string, content: string): Promise<JournalEntry> => {
      const now = new Date().toISOString();
      const cleanTitle =
        title.trim() ||
        new Date(now).toLocaleDateString('ms-MY', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      const newEntry: JournalEntry = {
        id: `j_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title: cleanTitle,
        content,
        createdAt: now,
        updatedAt: now,
      };
      await persistEntries([newEntry, ...entries]);
      return newEntry;
    },
    [entries, persistEntries]
  );

  const updateEntry = useCallback(
    async (id: string, title: string, content: string): Promise<void> => {
      const now = new Date().toISOString();
      const next = entries.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              title: title.trim() || entry.title,
              content,
              updatedAt: now,
            }
          : entry
      );
      await persistEntries(next);
    },
    [entries, persistEntries]
  );

  const deleteEntry = useCallback(
    async (id: string): Promise<void> => {
      const next = entries.filter((entry) => entry.id !== id);
      await persistEntries(next);
    },
    [entries, persistEntries]
  );

  return {
    entries,
    lastUpdatedAt: entriesUpdatedAt,
    addEntry,
    updateEntry,
    deleteEntry,
  };
}
