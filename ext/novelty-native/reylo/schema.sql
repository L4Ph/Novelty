-- Novelty schema v20 (Flutter Drift 互換). 実行時マイグレーションは Rust 側で行う。
CREATE TABLE IF NOT EXISTS novels (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  title TEXT,
  writer TEXT,
  user_id INTEGER,
  story TEXT,
  novel_type INTEGER,
  "end" INTEGER,
  genre_id TEXT,
  isr15 INTEGER,
  isbl INTEGER,
  isgl INTEGER,
  iszankoku INTEGER,
  istensei INTEGER,
  istenni INTEGER,
  keyword TEXT,
  global_point INTEGER,
  fav INTEGER,
  review_count INTEGER,
  rate_count INTEGER,
  all_point INTEGER,
  point_count INTEGER,
  daily_point INTEGER,
  weekly_point INTEGER,
  monthly_point INTEGER,
  quarter_point INTEGER,
  yearly_point INTEGER,
  general_all_no INTEGER,
  novel_updated_at TEXT,
  cached_at INTEGER,
  is_private INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS library_entries (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS reading_history (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  last_episode_id INTEGER,
  viewed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, work_id)
);
CREATE TABLE IF NOT EXISTS episode_list_entries (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  episode_id INTEGER NOT NULL,
  subtitle TEXT,
  url TEXT,
  published_at TEXT,
  revised_at TEXT,
  fetched_at INTEGER,
  PRIMARY KEY (source, work_id, episode_id)
);
CREATE TABLE IF NOT EXISTS episode_contents (
  source TEXT NOT NULL,
  work_id TEXT NOT NULL,
  episode_id INTEGER NOT NULL,
  content TEXT,
  fetched_at INTEGER,
  revised_at TEXT,
  PRIMARY KEY (source, work_id, episode_id)
);
CREATE TABLE IF NOT EXISTS preferences (
  key TEXT NOT NULL PRIMARY KEY,
  value TEXT NOT NULL
);
