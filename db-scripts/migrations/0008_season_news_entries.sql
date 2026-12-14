-- Season news and preview entries authored through the local-only news API. `body` is validated by the
-- per-feed schema in src/server/season-news/schemas.ts before every write. Only `published` entries are
-- shown on the deployed site; `draft` and `preview` are visible on a local development server only.
CREATE TABLE season_news_entries (
    id text PRIMARY KEY,
    feed text NOT NULL,
    date date NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    body jsonb NOT NULL,
    created_by text NOT NULL DEFAULT 'agent',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    CONSTRAINT season_news_entries_status_check CHECK (status IN ('draft', 'preview', 'published', 'hidden')),
    CONSTRAINT season_news_entries_feed_check CHECK (feed ~ '^(season-2-news|preview:[a-z0-9-]+)$')
);

CREATE INDEX season_news_entries_feed_status_date_idx ON season_news_entries (feed, status, date);
