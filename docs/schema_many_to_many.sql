-- Migration: students <-> trainings (many-to-many) + payments linked to enrollment
-- Run in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dropped')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT enrollments_unique_student_training UNIQUE (student_id, training_id)
);

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS enrollment_id uuid REFERENCES public.enrollments(id) ON DELETE SET NULL;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_type text NOT NULL DEFAULT 'complet';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'payments_payment_type_check'
  ) THEN
    ALTER TABLE public.payments
      ADD CONSTRAINT payments_payment_type_check
      CHECK (payment_type IN ('complet', 'avance'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON public.enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_training_id ON public.enrollments(training_id);
CREATE INDEX IF NOT EXISTS idx_payments_enrollment_id ON public.payments(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_type ON public.payments(payment_type);

-- Optional backfill:
-- Link historical payments to current students.training_id when possible.
UPDATE public.payments p
SET enrollment_id = e.id
FROM public.students s
JOIN public.enrollments e
  ON e.student_id = s.id
 AND e.training_id = s.training_id
WHERE p.student_id = s.id
  AND p.enrollment_id IS NULL
  AND s.training_id IS NOT NULL;
