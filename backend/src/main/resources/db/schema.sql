-- Configuración global persistida desde Pantalla de Inicio
CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    turn_duration_seconds INTEGER NOT NULL DEFAULT 60,
    max_rounds INTEGER NOT NULL DEFAULT 5,
    team1_name TEXT NOT NULL DEFAULT 'Equipo Sol',
    team2_name TEXT NOT NULL DEFAULT 'Equipo Ola',
    sound_enabled INTEGER NOT NULL DEFAULT 1,
    custom_base_url TEXT,
    updated_at TEXT NOT NULL
);

-- Banco de palabras en español
CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL DEFAULT 'NORMAL'
);

-- Registro de partidas
CREATE TABLE IF NOT EXISTS games (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL,
    turn_duration_seconds INTEGER NOT NULL,
    max_rounds INTEGER NOT NULL,
    current_round INTEGER NOT NULL DEFAULT 1,
    team1_name TEXT NOT NULL,
    team2_name TEXT NOT NULL,
    team1_score INTEGER NOT NULL DEFAULT 0,
    team2_score INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    finished_at TEXT
);

-- Jugadores por partida
CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    team TEXT NOT NULL CHECK (team IN ('TEAM_1', 'TEAM_2')),
    join_order INTEGER NOT NULL,
    connected INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

-- Historial de turnos jugados
CREATE TABLE IF NOT EXISTS turns (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    round_number INTEGER NOT NULL,
    turn_number INTEGER NOT NULL,
    team TEXT NOT NULL CHECK (team IN ('TEAM_1', 'TEAM_2')),
    drawer_player_id TEXT NOT NULL REFERENCES players(id),
    word_id INTEGER NOT NULL REFERENCES words(id),
    outcome TEXT NOT NULL,
    remaining_seconds INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    ended_at TEXT NOT NULL
);

-- Fila por defecto de configuración global
INSERT OR IGNORE INTO app_settings (
    id, turn_duration_seconds, max_rounds, team1_name, team2_name, sound_enabled, custom_base_url, updated_at
) VALUES (
    1, 60, 5, 'Equipo Sol', 'Equipo Ola', 1, NULL, datetime('now')
);
