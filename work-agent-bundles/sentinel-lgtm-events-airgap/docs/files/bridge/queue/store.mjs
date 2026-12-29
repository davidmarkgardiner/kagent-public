import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const activeState = "'sending', 'submitted', 'review'";

export function openQueue(path, caps) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      cluster TEXT NOT NULL,
      namespace TEXT NOT NULL,
      application TEXT NOT NULL,
      failure_class TEXT NOT NULL,
      event_id TEXT NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      recovered_at TEXT,
      admitted_day TEXT,
      state TEXT NOT NULL CHECK (state IN
        ('capped', 'queued', 'sending', 'submitted', 'review', 'done', 'cancelled')),
      task_id TEXT,
      outcome TEXT
    );
    CREATE TABLE IF NOT EXISTS observations (
      cluster TEXT NOT NULL,
      namespace TEXT NOT NULL,
      application TEXT NOT NULL,
      failure_class TEXT NOT NULL,
      observed_at TEXT NOT NULL,
      incident_id TEXT,
      PRIMARY KEY (cluster, namespace, application, failure_class)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_in_flight
      ON incidents ((1)) WHERE state IN (${activeState});
    CREATE INDEX IF NOT EXISTS admission_counts
      ON incidents (admitted_day, cluster, namespace, application, failure_class);
  `);

  function transaction(run) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = run();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function admit(day) {
    const pending = db.prepare(`
      SELECT * FROM incidents WHERE state = 'capped' ORDER BY first_seen, rowid
    `).all();
    const counts = db.prepare(`
      SELECT COUNT(*) AS app_count,
             COUNT(*) FILTER (WHERE failure_class = ?) AS class_count
      FROM incidents
      WHERE admitted_day = ? AND cluster = ? AND namespace = ? AND application = ?
    `);
    const promote = db.prepare("UPDATE incidents SET admitted_day = ?, state = 'queued' WHERE id = ?");
    for (const incident of pending) {
      const { app_count, class_count } = counts.get(
        incident.failure_class, day, incident.cluster, incident.namespace, incident.application
      );
      if (app_count < caps.application && class_count < caps.failureClass) promote.run(day, incident.id);
    }
  }

  function report(finding, now = new Date()) {
    const { cluster, namespace, application, failureClass, observedAt, eventId, state } = finding;
    const scope = [cluster, namespace, application, failureClass];
    return transaction(() => {
      const last = db.prepare(`
        SELECT * FROM observations WHERE cluster = ? AND namespace = ?
          AND application = ? AND failure_class = ?
      `).get(...scope);
      if (last && observedAt <= last.observed_at) return { disposition: 'already_observed' };

      let incidentId = last?.incident_id ?? null;
      if (state === 'recovered') {
        if (incidentId) db.prepare(`
          UPDATE incidents SET recovered_at = ?,
            state = CASE WHEN state IN ('capped', 'queued') THEN 'cancelled' ELSE state END
          WHERE id = ?
        `).run(observedAt, incidentId);
      } else if (incidentId) {
        db.prepare('UPDATE incidents SET last_seen = ? WHERE id = ?').run(observedAt, incidentId);
      } else {
        incidentId = randomUUID();
        db.prepare(`
          INSERT INTO incidents
          (id, cluster, namespace, application, failure_class, event_id, first_seen, last_seen, state)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'capped')
        `).run(incidentId, ...scope, eventId, observedAt, observedAt);
      }

      db.prepare(`
        INSERT INTO observations VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (cluster, namespace, application, failure_class) DO UPDATE SET
          observed_at = excluded.observed_at, incident_id = excluded.incident_id
      `).run(...scope, observedAt, state === 'recovered' ? null : incidentId);
      admit(now.toISOString().slice(0, 10));
      const incident = incidentId && db.prepare('SELECT state FROM incidents WHERE id = ?').get(incidentId);
      return { disposition: state === 'recovered' ? 'recovered' : incident.state, incidentId };
    });
  }

  return {
    report,
    promote: (now = new Date()) => transaction(() => admit(now.toISOString().slice(0, 10))),
    active: () => db.prepare(`SELECT * FROM incidents WHERE state IN (${activeState})`).get(),
    next: () => db.prepare("SELECT * FROM incidents WHERE state = 'queued' ORDER BY first_seen, rowid LIMIT 1").get(),
    claim: id => db.prepare(`
      UPDATE incidents SET state = 'sending', outcome = NULL WHERE id = ? AND state = 'queued'
        AND NOT EXISTS (SELECT 1 FROM incidents WHERE state IN (${activeState}))
    `).run(id).changes === 1,
    move(id, from, state, taskId = null, outcome = null) {
      return db.prepare(`
        UPDATE incidents SET
          state = CASE WHEN ? = 'queued' AND recovered_at IS NOT NULL THEN 'cancelled' ELSE ? END,
          task_id = ?, outcome = ? WHERE id = ? AND state = ?
      `).run(state, state, taskId, outcome, id, from).changes === 1;
    },
    status() {
      return {
        counts: db.prepare('SELECT state, COUNT(*) AS count FROM incidents GROUP BY state').all(),
        pending: db.prepare(`
          SELECT * FROM incidents WHERE state IN ('capped', 'queued', ${activeState})
          ORDER BY first_seen, rowid
        `).all(),
        open: db.prepare(`
          SELECT * FROM incidents WHERE recovered_at IS NULL ORDER BY first_seen, rowid
        `).all(),
        recent: db.prepare(`
          SELECT * FROM incidents WHERE state IN ('done', 'cancelled') ORDER BY rowid DESC LIMIT 20
        `).all(),
      };
    },
    close: () => db.close(),
  };
}
