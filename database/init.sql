-- Инициализация базы данных PostgreSQL 16
-- Информационная система «Омскодоку: Пасьянс» (Команда № 13)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Учётные записи игроков и персонала (псевдонимизированный контур)
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    public_code VARCHAR(16) NOT NULL UNIQUE,
    role_code VARCHAR(32) NOT NULL DEFAULT 'player'
        CHECK (role_code IN ('player', 'editor', 'qa', 'mentor', 'admin', 'ai_service')),
    experiment_group VARCHAR(16) NOT NULL DEFAULT 'sudoku_3x3'
        CHECK (experiment_group IN ('sudoku_3x3', 'control')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Изолированный контур персональных данных (152-ФЗ, хранение 90 дней)
CREATE TABLE IF NOT EXISTS participant_pii (
    participant_id UUID PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    contact_email VARCHAR(120) NOT NULL UNIQUE,
    consent_given_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    retention_until DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '90 days')
);

-- 3. Витрина игровой статистики и профориентационного профиля игрока
CREATE TABLE IF NOT EXISTS user_stats (
    user_id UUID PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    games_played INT NOT NULL DEFAULT 0 CHECK (games_played >= 0),
    wins_count INT NOT NULL DEFAULT 0 CHECK (wins_count >= 0),
    avg_solve_time_sec NUMERIC(7, 2) NOT NULL DEFAULT 0.00,
    best_solve_time_sec INT,
    intellect_rating INT NOT NULL DEFAULT 1000,
    current_streak_days INT NOT NULL DEFAULT 0,
    max_streak_days INT NOT NULL DEFAULT 0,
    profile_scores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Профориентационные карточки ИТ-направлений
CREATE TABLE IF NOT EXISTS cards (
    card_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    mentor_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    title VARCHAR(160) NOT NULL,
    row_cat VARCHAR(64) NOT NULL,
    col_cat VARCHAR(64) NOT NULL,
    it_domain VARCHAR(32) NOT NULL,
    explanation TEXT NOT NULL,
    source_url TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'review', 'approved', 'archived')),
    verified_at TIMESTAMPTZ,
    CONSTRAINT chk_cards_author_neq_mentor CHECK (
        author_id IS NULL OR mentor_id IS NULL OR author_id <> mentor_id
    )
);

-- 5. Ежедневные сетки судоку 3x3
CREATE TABLE IF NOT EXISTS grids (
    grid_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mentor_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    play_date DATE NOT NULL UNIQUE,
    row_cats_json JSONB NOT NULL,
    col_cats_json JSONB NOT NULL,
    deck_json JSONB NOT NULL,
    solution_path JSONB NOT NULL,
    is_solvable BOOLEAN NOT NULL DEFAULT FALSE
);

-- 6. Игровые партии
CREATE TABLE IF NOT EXISTS game_sessions (
    session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    grid_id UUID NOT NULL REFERENCES grids(grid_id) ON DELETE CASCADE,
    mode VARCHAR(16) NOT NULL DEFAULT 'sudoku_3x3'
        CHECK (mode IN ('sudoku_3x3', 'plain_cards')),
    status VARCHAR(20) NOT NULL DEFAULT 'in_progress'
        CHECK (status IN ('in_progress', 'won', 'deadlock')),
    solve_time_sec INT NOT NULL DEFAULT 0,
    moves_count SMALLINT NOT NULL DEFAULT 0,
    completed_at TIMESTAMPTZ
);

-- 7. Ходы в сетке 3x3
CREATE TABLE IF NOT EXISTS session_moves (
    move_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES game_sessions(session_id) ON DELETE CASCADE,
    card_id UUID NOT NULL REFERENCES cards(card_id) ON DELETE CASCADE,
    cell_row SMALLINT NOT NULL CHECK (cell_row BETWEEN 1 AND 3),
    cell_col SMALLINT NOT NULL CHECK (cell_col BETWEEN 1 AND 3),
    is_correct BOOLEAN NOT NULL,
    time_spent_sec INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Неизменяемый журнал аудита ИБ и модерации
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id BIGSERIAL PRIMARY KEY,
    actor_user_id UUID REFERENCES users(user_id) ON DELETE SET NULL,
    action_code VARCHAR(48) NOT NULL,
    entity_name VARCHAR(48) NOT NULL,
    entity_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_participant_pii_email ON participant_pii(contact_email);
CREATE INDEX IF NOT EXISTS ix_game_sessions_user ON game_sessions(user_id);
CREATE INDEX IF NOT EXISTS ix_session_moves_session ON session_moves(session_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_actor ON audit_logs(actor_user_id);
