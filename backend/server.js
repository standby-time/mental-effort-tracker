// server.js
// Runtime Environment: Node.js 18+
// Dependencies: express  mysql2  cors
// Installation: npm install express mysql2 cors
// Start: node server.js

const express = require('express');
const mysql   = require('mysql2/promise');
const cors    = require('cors');

const app  = express();
app.use(cors());
app.use(express.json());

// ============================================================
// ⚙️  Database Configuration: Your own MySQL information
// ============================================================
const DB_CONFIG = {
  host:     'localhost',
  port:     3306,
  user:     'root',          
  password: 'Cherunan@200424', 
  database: 'snap_study',    
};
// ============================================================

// Create connection pool (reuse connections, improve performance)
const pool = mysql.createPool(DB_CONFIG);

// ============================================================
// Table Creation SQL (automatically creates table if it doesn't exist)
// ============================================================
const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS game_records (
  id               INT           NOT NULL AUTO_INCREMENT,
  user_id          VARCHAR(50)   NOT NULL,
  task_type        VARCHAR(10)   NOT NULL COMMENT 'SNAP or COGED',
  local_timestamp  DATETIME      NOT NULL COMMENT 'Mobile local time',
  n_back_level     INT           DEFAULT NULL COMMENT 'SNAP difficulty level 1-4',
  round_number     INT           DEFAULT NULL COMMENT 'SNAP round 1-3',
  hits             INT           DEFAULT NULL COMMENT 'Number of successful clicks',
  misses           INT           DEFAULT NULL COMMENT 'Number of missed matches',
  false_alarms     INT           DEFAULT NULL COMMENT 'Number of incorrect clicks',
  total_match_ops  INT           DEFAULT NULL COMMENT 'Total match opportunities',
  coged_iteration  INT           DEFAULT NULL COMMENT 'Titration round 1-5',
  target_n_back    INT           DEFAULT NULL COMMENT 'Decision comparison difficulty 2/3/4',
  offer_amount     FLOAT         DEFAULT NULL COMMENT 'Variable amount for SNAP-1',
  user_choice      VARCHAR(10)   DEFAULT NULL COMMENT 'EASY or HARD',
  created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Server arrival time',
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

// ============================================================
// POST /api/records  ← API endpoint for mobile app to upload data
// ============================================================
app.post('/api/records', async (req, res) => {
  const d = req.body; // JSON received from the mobile app

  // Simple validation for required fields
  if (!d.user_id || !d.task_type || !d.local_timestamp) {
    return res.status(400).json({ error: 'Missing required fields: user_id / task_type / local_timestamp' });
  }

  const sql = `
    INSERT INTO game_records
      (user_id, task_type, local_timestamp,
       n_back_level, round_number, hits, misses, false_alarms, total_match_ops,
       coged_iteration, target_n_back, offer_amount, user_choice)
    VALUES
      (?, ?, ?,
       ?, ?, ?, ?, ?, ?,
       ?, ?, ?, ?)
  `;

  const params = [
    d.user_id,
    d.task_type,
    // Convert ISO string to MySQL DATETIME format
    new Date(d.local_timestamp).toISOString().slice(0, 19).replace('T', ' '),
    d.n_back_level    ?? null,
    d.round_number    ?? null,
    d.hits            ?? null,
    d.misses          ?? null,
    d.false_alarms    ?? null,
    d.total_match_ops ?? null,
    d.coged_iteration ?? null,
    d.target_n_back   ?? null,
    d.offer_amount    ?? null,
    d.user_choice     ?? null,
  ];

  try {
    const [result] = await pool.execute(sql, params);
    console.log(`[DB] Insert successful, insertId=${result.insertId}`);
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    console.error('[DB] Insert failed', err);
    res.status(500).json({ error: 'Database write failed', detail: err.message });
  }
});

// ============================================================
// GET /api/records?user_id=U001  ← Query all records for a specific user
// ============================================================
app.get('/api/records', async (req, res) => {
  const { user_id } = req.query;
  try {
    const [rows] = user_id
      ? await pool.execute('SELECT * FROM game_records WHERE user_id = ? ORDER BY id', [user_id])
      : await pool.execute('SELECT * FROM game_records ORDER BY id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// Start the server
// ============================================================
async function main() {
  // Automatically create table
  try {
    const conn = await pool.getConnection();
    await conn.execute(CREATE_TABLE_SQL);
    conn.release();
    console.log('[DB] Database connection successful, table is ready');
  } catch (err) {
    console.error('[DB] Startup failed, please check MySQL configuration', err);
    process.exit(1);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

main();