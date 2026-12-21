-- Safe to run more than once
CREATE TABLE IF NOT EXISTS ratings (
  user_id    TEXT    NOT NULL,
  video_id   TEXT    NOT NULL,
  score      INTEGER NOT NULL CHECK (score BETWEEN 0 AND 5),
  updated_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, video_id)
);

-- Running totals, so a lookup reads at most 6 rows
CREATE TABLE IF NOT EXISTS rating_counts (
  video_id TEXT    NOT NULL,
  score    INTEGER NOT NULL,
  total    INTEGER NOT NULL,
  PRIMARY KEY (video_id, score)
);

CREATE TRIGGER IF NOT EXISTS rating_added AFTER INSERT ON ratings BEGIN
  INSERT INTO rating_counts VALUES (NEW.video_id, NEW.score, 1)
    ON CONFLICT (video_id, score) DO UPDATE SET total = total + 1;
END;

CREATE TRIGGER IF NOT EXISTS rating_changed AFTER UPDATE OF score ON ratings BEGIN
  UPDATE rating_counts SET total = total - 1 WHERE video_id = OLD.video_id AND score = OLD.score;
  INSERT INTO rating_counts VALUES (NEW.video_id, NEW.score, 1)
    ON CONFLICT (video_id, score) DO UPDATE SET total = total + 1;
END;

CREATE TRIGGER IF NOT EXISTS rating_removed AFTER DELETE ON ratings BEGIN
  UPDATE rating_counts SET total = total - 1 WHERE video_id = OLD.video_id AND score = OLD.score;
END;
