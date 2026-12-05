export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoadmapNotesPayload {
  bestVersionDays?: number[];
  personalDiary?: string;
  diaryUpdatedAt?: string;
  journalEntries?: JournalEntry[];
  journalEntriesUpdatedAt?: string;
  paidCommitmentIds?: string[];
  rawSmartGoal?: string;
  rawAchieved?: string;
  rawWant?: string;
}

export function parseRoadmapNotes(notesStr?: string): RoadmapNotesPayload {
  if (!notesStr) return {};
  try {
    const parsed = JSON.parse(notesStr);
    if (typeof parsed === 'object' && parsed !== null) {
      const validEntries = Array.isArray(parsed.journalEntries)
        ? parsed.journalEntries.filter(
            (e: unknown): e is JournalEntry =>
              typeof e === 'object' &&
              e !== null &&
              typeof (e as JournalEntry).id === 'string' &&
              typeof (e as JournalEntry).content === 'string'
          )
        : undefined;

      const validPaidCommitments = Array.isArray(parsed.paidCommitmentIds)
        ? parsed.paidCommitmentIds.filter((id: unknown): id is string => typeof id === 'string')
        : undefined;

      return {
        bestVersionDays: Array.isArray(parsed.bestVersionDays)
          ? parsed.bestVersionDays.filter((d: unknown): d is number => typeof d === 'number' && d >= 1 && d <= 31)
          : [],
        personalDiary: typeof parsed.personalDiary === 'string' ? parsed.personalDiary : undefined,
        diaryUpdatedAt: typeof parsed.diaryUpdatedAt === 'string' ? parsed.diaryUpdatedAt : undefined,
        journalEntries: validEntries,
        journalEntriesUpdatedAt:
          typeof parsed.journalEntriesUpdatedAt === 'string' ? parsed.journalEntriesUpdatedAt : undefined,
        paidCommitmentIds: validPaidCommitments,
        rawSmartGoal: typeof parsed.rawSmartGoal === 'string' ? parsed.rawSmartGoal : undefined,
        rawAchieved: typeof parsed.rawAchieved === 'string' ? parsed.rawAchieved : undefined,
        rawWant: typeof parsed.rawWant === 'string' ? parsed.rawWant : undefined,
      };
    }
  } catch {
    // Fallback for legacy plain text notes
  }
  return {};
}

export function serializeRoadmapNotes(payload: RoadmapNotesPayload): string {
  return JSON.stringify(payload);
}
