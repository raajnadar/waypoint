CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL,
  trek TEXT NOT NULL,
  route TEXT NOT NULL,
  field TEXT NOT NULL,
  value TEXT NOT NULL,
  basis TEXT NOT NULL
);

CREATE INDEX reports_by_day ON reports (day);
