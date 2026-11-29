-- ==============================================================================
-- Vita Earn — Migration : Tâches verrouillées 72 heures par utilisateur + Réactivation Admin
-- RÈGLE :
--   - Quand un utilisateur termine une tâche (gain ou échec), elle est fermée pour LUI pendant 72h.
--   - Si l'admin désactive la tâche, elle disparaît pour tout le monde.
--   - Si l'admin réactive la tâche, last_reactivated_at est mis à NOW(), ce qui remet le compteur à zéro.
--   - Garantie atomique anti-double-clic / requêtes simultanées via pg_advisory_xact_lock.
-- ==============================================================================

-- 1. État d'activation & date de dernière réactivation de chaque tâche
CREATE TABLE IF NOT EXISTS public.task_reactivation_state (
  task_id TEXT PRIMARY KEY,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_reactivated_at TIMESTAMPTZ NOT NULL DEFAULT '2026-01-01T00:00:00Z',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.task_reactivation_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lecture publique état réactivation tâches" ON public.task_reactivation_state;
CREATE POLICY "Lecture publique état réactivation tâches"
  ON public.task_reactivation_state FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Seuls les admins modifient état réactivation tâches" ON public.task_reactivation_state;
CREATE POLICY "Seuls les admins modifient état réactivation tâches"
  ON public.task_reactivation_state FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- 2. Table dédiée des complétions de tâches (user_id, task_id, completed_at)
CREATE TABLE IF NOT EXISTS public.task_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reactivated_at TIMESTAMPTZ NOT NULL DEFAULT '2026-01-01T00:00:00Z',
  won BOOLEAN NOT NULL DEFAULT FALSE,
  reward_amount BIGINT NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_completions_lookup
  ON public.task_completions (user_id, task_id, completed_at DESC);

ALTER TABLE public.task_completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Utilisateurs voient leurs propres complétions" ON public.task_completions;
CREATE POLICY "Utilisateurs voient leurs propres complétions"
  ON public.task_completions FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Admins voient toutes les complétions" ON public.task_completions;
CREATE POLICY "Admins voient toutes les complétions"
  ON public.task_completions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- 3. Fonction atomique anti-double-envoi et vérification 72h côté serveur
CREATE OR REPLACE FUNCTION public.attempt_complete_task(
  p_user_id TEXT,
  p_task_id TEXT,
  p_won BOOLEAN,
  p_reward_amount BIGINT,
  p_reactivated_at TIMESTAMPTZ DEFAULT '2026-01-01T00:00:00Z'
)
RETURNS TABLE (
  allowed BOOLEAN,
  locked_until TIMESTAMPTZ,
  completion_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_last_completed TIMESTAMPTZ;
  v_new_id UUID;
BEGIN
  -- Verrou transactionnel exclusif par (user_id, task_id) contre double-clic et onglets multiples
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id || '::' || p_task_id));

  -- Vérifier s'il existe une complétion postérieure à la dernière réactivation ET vieille de moins de 72h
  SELECT tc.completed_at
  INTO v_last_completed
  FROM public.task_completions tc
  WHERE tc.user_id = p_user_id
    AND tc.task_id = p_task_id
    AND tc.completed_at >= COALESCE(p_reactivated_at, '2026-01-01T00:00:00Z'::timestamptz)
    AND tc.completed_at > (NOW() - INTERVAL '72 hours')
  ORDER BY tc.completed_at DESC
  LIMIT 1;

  IF v_last_completed IS NOT NULL THEN
    allowed := FALSE;
    locked_until := v_last_completed + INTERVAL '72 hours';
    completion_id := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.task_completions (
    user_id,
    task_id,
    completed_at,
    reactivated_at,
    won,
    reward_amount
  )
  VALUES (
    p_user_id,
    p_task_id,
    NOW(),
    COALESCE(p_reactivated_at, '2026-01-01T00:00:00Z'::timestamptz),
    COALESCE(p_won, FALSE),
    GREATEST(0, COALESCE(p_reward_amount, 0))
  )
  RETURNING id INTO v_new_id;

  allowed := TRUE;
  locked_until := NOW() + INTERVAL '72 hours';
  completion_id := v_new_id;
  RETURN NEXT;
END;
$$;
