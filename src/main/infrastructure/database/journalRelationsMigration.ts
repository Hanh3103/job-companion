import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { savedDayInputSchema, weekInputSchema, reviewInputSchema } from '../../../shared/contracts/journal';
import { syncJournalRecord } from '../../features/journal/journalRelationalStore';

/** The caller owns BEGIN IMMEDIATE and advances user_version only after a complete backfill. */
export function migrateJournalRelations(database: DatabaseSync): void {
  database.exec(`
    ALTER TABLE journal_positions ADD COLUMN title TEXT NOT NULL DEFAULT '';
    ALTER TABLE journal_positions ADD COLUMN start_date TEXT;
    ALTER TABLE journal_positions ADD COLUMN end_date TEXT;
    ALTER TABLE journal_positions ADD COLUMN target_role TEXT NOT NULL DEFAULT '';
    ALTER TABLE journal_positions ADD COLUMN archived_at TEXT;
    ALTER TABLE journal_positions ADD COLUMN is_historical INTEGER NOT NULL DEFAULT 0 CHECK(is_historical IN (0,1));
    UPDATE journal_positions SET title=json_extract(data,'$.title'),start_date=json_extract(data,'$.start'),
      end_date=json_extract(data,'$.end'),target_role=json_extract(data,'$.targetRole');
    CREATE TRIGGER journal_position_fields_insert AFTER INSERT ON journal_positions BEGIN
      UPDATE journal_positions SET title=json_extract(NEW.data,'$.title'),start_date=json_extract(NEW.data,'$.start'),
        end_date=json_extract(NEW.data,'$.end'),target_role=coalesce(json_extract(NEW.data,'$.targetRole'),'') WHERE id=NEW.id;
    END;
    CREATE TRIGGER journal_position_fields_update AFTER UPDATE OF data ON journal_positions BEGIN
      UPDATE journal_positions SET title=json_extract(NEW.data,'$.title'),start_date=json_extract(NEW.data,'$.start'),
        end_date=json_extract(NEW.data,'$.end'),target_role=coalesce(json_extract(NEW.data,'$.targetRole'),'') WHERE id=NEW.id;
    END;
    CREATE TABLE journal_notes (
      id TEXT PRIMARY KEY NOT NULL,
      record_kind TEXT NOT NULL CHECK(record_kind IN ('day','week','review')),
      record_key TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('day','week','result','achievement')),
      item_key TEXT NOT NULL,
      item_id TEXT,
      ordinal INTEGER NOT NULL CHECK(ordinal>=0),
      note_date TEXT NOT NULL,
      position_id TEXT REFERENCES journal_positions(id) ON DELETE RESTRICT,
      position_title_snapshot TEXT,
      content TEXT NOT NULL CHECK(json_valid(content)),
      revision INTEGER NOT NULL CHECK(revision>0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(record_kind,record_key) REFERENCES journal_records(kind,record_key) ON DELETE RESTRICT,
      UNIQUE(record_kind,record_key,kind,item_key),
      CHECK((position_id IS NULL AND position_title_snapshot IS NULL) OR (position_id IS NOT NULL AND position_title_snapshot IS NOT NULL)),
      CHECK((record_kind='day' AND kind='day') OR (record_kind='week' AND kind IN ('week','result')) OR (record_kind='review' AND kind='achievement'))
    );
    CREATE INDEX journal_notes_by_position ON journal_notes(position_id,note_date,kind);
    CREATE INDEX journal_notes_by_record ON journal_notes(record_kind,record_key,kind,ordinal);
    CREATE TABLE journal_reviews (
      id TEXT PRIMARY KEY NOT NULL,
      record_kind TEXT NOT NULL DEFAULT 'review' CHECK(record_kind='review'),
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      current_role TEXT NOT NULL,
      target_role TEXT NOT NULL,
      reflections TEXT NOT NULL CHECK(json_valid(reflections)),
      talking_points TEXT NOT NULL CHECK(json_valid(talking_points)),
      position_sections_present INTEGER NOT NULL CHECK(position_sections_present IN (0,1)),
      FOREIGN KEY(record_kind,id) REFERENCES journal_records(kind,record_key) ON DELETE RESTRICT,
      CHECK(period_start<=period_end)
    );
    CREATE INDEX journal_reviews_by_period ON journal_reviews(period_end DESC,id);
    CREATE TABLE journal_review_positions (
      id TEXT PRIMARY KEY NOT NULL,
      review_id TEXT NOT NULL REFERENCES journal_reviews(id) ON DELETE CASCADE,
      scope_key TEXT NOT NULL,
      position_id TEXT REFERENCES journal_positions(id) ON DELETE RESTRICT,
      position_title_snapshot TEXT,
      reflections TEXT NOT NULL CHECK(json_valid(reflections)),
      talking_points TEXT NOT NULL CHECK(json_valid(talking_points)),
      ordinal INTEGER NOT NULL CHECK(ordinal>=0),
      has_notes INTEGER NOT NULL CHECK(has_notes IN (0,1)),
      UNIQUE(review_id,scope_key),
      CHECK(scope_key=coalesce(position_id,'unassigned')),
      CHECK((position_id IS NULL AND position_title_snapshot IS NULL) OR (position_id IS NOT NULL AND position_title_snapshot IS NOT NULL))
    );
    CREATE INDEX journal_review_positions_by_position ON journal_review_positions(position_id,review_id);
    CREATE TABLE journal_review_evidence (
      review_position_id TEXT NOT NULL REFERENCES journal_review_positions(id) ON DELETE CASCADE,
      note_id TEXT NOT NULL REFERENCES journal_notes(id) ON DELETE CASCADE,
      PRIMARY KEY(review_position_id,note_id)
    );
    CREATE INDEX journal_review_evidence_by_note ON journal_review_evidence(note_id);
    CREATE TRIGGER journal_evidence_scope_insert BEFORE INSERT ON journal_review_evidence BEGIN
      SELECT RAISE(ABORT,'Journal evidence must belong to the same review and position') WHERE NOT EXISTS (
        SELECT 1 FROM journal_notes n JOIN journal_review_positions p ON p.id=NEW.review_position_id
        WHERE n.id=NEW.note_id AND n.kind='achievement' AND n.record_kind='review'
          AND n.record_key=p.review_id AND n.position_id IS p.position_id);
    END;
    CREATE TRIGGER journal_evidence_scope_update BEFORE UPDATE ON journal_review_evidence BEGIN
      SELECT RAISE(ABORT,'Journal evidence must belong to the same review and position') WHERE NOT EXISTS (
        SELECT 1 FROM journal_notes n JOIN journal_review_positions p ON p.id=NEW.review_position_id
        WHERE n.id=NEW.note_id AND n.kind='achievement' AND n.record_kind='review'
          AND n.record_key=p.review_id AND n.position_id IS p.position_id);
    END;
  `);
  const rowSchema = z.object({ kind: z.enum(['day','week','review']), record_key: z.string(), data: z.string().nullable(),
    revision: z.number().int().positive(), created_at: z.string(), updated_at: z.string() });
  for (const raw of database.prepare('SELECT * FROM journal_records ORDER BY kind,record_key').all()) {
    const row = rowSchema.parse(raw);
    const data: unknown = row.data === null ? null : JSON.parse(row.data);
    const input = data === null ? null : row.kind === 'day' ? savedDayInputSchema.parse(data)
      : row.kind === 'week' ? weekInputSchema.parse(data) : reviewInputSchema.parse(data);
    syncJournalRecord(database, row.kind, row.record_key, input,
      { revision: row.revision, createdAt: row.created_at, updatedAt: row.updated_at });
  }
  if (database.prepare('PRAGMA foreign_key_check').all().some(row => String(row.table).startsWith('journal_'))) {
    throw new Error('Journal relationship validation failed. The journal migration was not committed.');
  }
}
