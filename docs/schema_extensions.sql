-- Extensions schema for current SIR-TECH features
-- Assumes existing tables: students, trainings, grades, payments
-- Requires extension: pgcrypto (for gen_random_uuid())

-- 1) Staff profiles (for admin, trainers, coordinators)
CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  job_title text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Roles catalog
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Staff role assignments (many-to-many)
CREATE TABLE IF NOT EXISTS public.staff_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_roles_unique UNIQUE (staff_id, role_id)
);

-- 4) Cohorts / promotions
CREATE TABLE IF NOT EXISTS public.cohorts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  training_id uuid NOT NULL REFERENCES public.trainings(id) ON DELETE RESTRICT,
  name text NOT NULL,
  quarter text,
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5) Student enrollments (supports multiple enrollments over time)
CREATE TABLE IF NOT EXISTS public.enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  cohort_id uuid NOT NULL REFERENCES public.cohorts(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'completed', 'dropped')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  tuition_amount numeric NOT NULL DEFAULT 0 CHECK (tuition_amount >= 0),
  CONSTRAINT enrollments_unique UNIQUE (student_id, cohort_id)
);

-- 6) Invoices for payment follow-up / outstanding balance
CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  enrollment_id uuid REFERENCES public.enrollments(id) ON DELETE SET NULL,
  total_amount numeric NOT NULL CHECK (total_amount > 0),
  due_date date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'partial', 'paid', 'overdue', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7) Link payments to invoices (many-to-many allocation)
CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  allocated_amount numeric NOT NULL CHECK (allocated_amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_allocations_unique UNIQUE (payment_id, invoice_id)
);

-- 8) Intervention / progress logs (from Notes screen)
CREATE TABLE IF NOT EXISTS public.intervention_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  author_staff_id uuid REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  category text NOT NULL,
  note text NOT NULL,
  flagged_for_review boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9) Notifications / action center
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  title text NOT NULL,
  message text,
  target_staff_id uuid REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  target_student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10) Activity log (recent staff activity)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_staff_id uuid REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11) Sessions to detect planning conflicts
CREATE TABLE IF NOT EXISTS public.class_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id uuid NOT NULL REFERENCES public.cohorts(id) ON DELETE CASCADE,
  module text NOT NULL,
  room text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  trainer_staff_id uuid REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT class_sessions_time_check CHECK (ends_at > starts_at)
);

-- Helpful indexes
CREATE INDEX IF NOT EXISTS idx_grades_student_id ON public.grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_module ON public.grades(module);
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON public.payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_students_training_id ON public.students(training_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON public.enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_invoices_student_id ON public.invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_notifications_target_staff_id ON public.notifications(target_staff_id);
CREATE INDEX IF NOT EXISTS idx_intervention_logs_student_id ON public.intervention_logs(student_id);
CREATE INDEX IF NOT EXISTS idx_class_sessions_cohort_id ON public.class_sessions(cohort_id);
