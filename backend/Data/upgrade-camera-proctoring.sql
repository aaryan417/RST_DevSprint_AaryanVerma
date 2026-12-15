-- Non-destructive PostgreSQL schema upgrade for Camera Proctoring
-- Safe to run on an existing ExamSphere database; preserves all existing tables and data.

ALTER TABLE "ExamAttempts"
    ADD COLUMN IF NOT EXISTS "CameraConsentGiven" boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "CameraStatus" character varying(30) NOT NULL DEFAULT 'NotStarted',
    ADD COLUMN IF NOT EXISTS "ProctoringWarningCount" integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "ProctoringReviewStatus" character varying(30) NOT NULL DEFAULT 'Pending',
    ADD COLUMN IF NOT EXISTS "ProctoringReviewNotes" character varying(500) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS "SubmissionReason" character varying(60) NOT NULL DEFAULT '';

ALTER TABLE "ActivityLogs"
    ADD COLUMN IF NOT EXISTS "Severity" character varying(20) NOT NULL DEFAULT 'Info';
