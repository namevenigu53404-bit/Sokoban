-- Labirynt Sokobana — Schemat tabeli wyników online dla Supabase (PostgreSQL)
-- Wklej ten skrypt w Supabase Dashboard -> SQL Editor -> New query -> Run.

CREATE TABLE IF NOT EXISTS public.sokoban_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id integer NOT NULL CHECK (level_id BETWEEN 1 AND 50),
  player_name text NOT NULL CHECK (char_length(trim(player_name)) BETWEEN 1 AND 24),
  time_ms integer NOT NULL CHECK (time_ms > 0 AND time_ms < 86400000),
  moves integer NOT NULL CHECK (moves > 0),
  pushes integer NOT NULL CHECK (pushes >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indeks przyspieszający pobieranie Top 10 według czasu dla każdego poziomu
CREATE INDEX IF NOT EXISTS idx_sokoban_scores_level_time
  ON public.sokoban_scores (level_id, time_ms ASC, moves ASC, created_at ASC);

-- Bezpieczeństwo na poziomie wierszy (RLS) i uprawnienia ról
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.sokoban_scores TO anon, authenticated;

ALTER TABLE public.sokoban_scores ENABLE ROW LEVEL SECURITY;

-- Publiczny odczyt tabeli wyników
DROP POLICY IF EXISTS "Publiczny odczyt wynikow" ON public.sokoban_scores;
CREATE POLICY "Publiczny odczyt wynikow"
  ON public.sokoban_scores
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Publiczne dodawanie nowych wyników (z walidacją wartości)
DROP POLICY IF EXISTS "Publiczne dodawanie wynikow" ON public.sokoban_scores;
CREATE POLICY "Publiczne dodawanie wynikow"
  ON public.sokoban_scores
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    level_id BETWEEN 1 AND 50
    AND time_ms > 0
    AND time_ms < 86400000
    AND moves > 0
    AND pushes >= 0
    AND char_length(trim(player_name)) BETWEEN 1 AND 24
  );

-- Brak polityk UPDATE/DELETE uniemożliwia klientom modyfikację lub usuwanie wpisów.
