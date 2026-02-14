-- Migration for richer trainings and payment modes
-- Run this in Supabase SQL Editor

ALTER TABLE public.trainings
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS level text,
  ADD COLUMN IF NOT EXISTS duration_weeks integer,
  ADD COLUMN IF NOT EXISTS tuition_fee numeric,
  ADD COLUMN IF NOT EXISTS delivery_mode text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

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

CREATE UNIQUE INDEX IF NOT EXISTS trainings_code_unique_idx
  ON public.trainings (code)
  WHERE code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trainings_is_active
  ON public.trainings (is_active);

CREATE INDEX IF NOT EXISTS idx_payments_payment_type
  ON public.payments (payment_type);
