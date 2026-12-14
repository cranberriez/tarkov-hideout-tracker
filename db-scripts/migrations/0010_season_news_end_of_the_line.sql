ALTER TABLE season_news_entries
    ADD COLUMN end_of_the_line boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT season_news_entries_end_of_the_line_check
        CHECK (NOT end_of_the_line OR feed = 'season-2-news');

-- Preserve the articles linked before selection became editable.
UPDATE season_news_entries
SET end_of_the_line = true
WHERE feed = 'season-2-news' AND id IN (
    'end-of-the-line-control-room-teaser',
    'possible-end-of-the-line-layout',
    'end-of-the-line-stairwell',
    'end-of-the-line-container-hall'
);
