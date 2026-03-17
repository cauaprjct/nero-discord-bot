const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgres://postgres.bdlvenvkwgpnwlymzvdy:wEN7EMu60iThaJWl@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true',
  ssl: { rejectUnauthorized: false }
});

client.connect()
  .then(() => {
     console.log('Connected! Success.');
     client.end();
  })
  .catch(e => {
     console.error('Connection error:', e);
     client.end();
  });
