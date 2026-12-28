ALTER TABLE players ADD COLUMN player_number INTEGER;
UPDATE players SET player_number=(SELECT COUNT(*) FROM players AS earlier WHERE earlier.tournament_id=players.tournament_id AND earlier.rowid<=players.rowid);
CREATE UNIQUE INDEX unique_tournament_player_number ON players(tournament_id,player_number);
CREATE TABLE player_sequences(tournament_id TEXT PRIMARY KEY REFERENCES tournaments(id),last_number INTEGER NOT NULL DEFAULT 0);
INSERT INTO player_sequences(tournament_id,last_number) SELECT tournament_id,MAX(player_number) FROM players GROUP BY tournament_id;
