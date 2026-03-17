#!/usr/bin/env node
import logger from '../utils/logger';
import config from '../config';
import db from '../database/client';
import redis from '../database/redis';

async function verifySetup(): Promise<void> {
  console.log('🔍 Verificando configuração do Nero Discord Bot...\n');

  let hasErrors = false;

  // Check Node version
  const nodeVersion = process.version;
  const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
  if (majorVersion >= 20) {
    console.log('✅ Node.js version:', nodeVersion);
  } else {
    console.log('❌ Node.js version:', nodeVersion, '(requer 20+)');
    hasErrors = true;
  }

  // Check environment variables
  console.log('\n📋 Variáveis de Ambiente:');
  const requiredEnvVars = [
    'DATABASE_HOST',
    'DATABASE_PORT',
    'DATABASE_NAME',
    'DATABASE_USER',
    'REDIS_HOST',
    'REDIS_PORT',
  ];

  requiredEnvVars.forEach((envVar) => {
    const value = process.env[envVar];
    if (value) {
      console.log(`✅ ${envVar}: ${value}`);
    } else {
      console.log(`❌ ${envVar}: não configurado`);
      hasErrors = true;
    }
  });

  // Check optional but important env vars
  if (config.gemini.apiKey) {
    console.log('✅ GEMINI_API_KEY: configurado');
  } else {
    console.log('⚠️  GEMINI_API_KEY: não configurado (necessário para IA)');
  }

  // Check database connection
  console.log('\n🗄️  Testando conexão com PostgreSQL...');
  try {
    await redis.connect();
    const dbHealthy = await db.healthCheck();
    if (dbHealthy) {
      console.log('✅ PostgreSQL: conectado');
    } else {
      console.log('❌ PostgreSQL: falha na conexão');
      hasErrors = true;
    }
  } catch (error) {
    console.log('❌ PostgreSQL: erro -', (error as Error).message);
    hasErrors = true;
  }

  // Check Redis connection
  console.log('\n📦 Testando conexão com Redis...');
  try {
    const redisHealthy = await redis.healthCheck();
    if (redisHealthy) {
      console.log('✅ Redis: conectado');
    } else {
      console.log('❌ Redis: falha na conexão');
      hasErrors = true;
    }
  } catch (error) {
    console.log('❌ Redis: erro -', (error as Error).message);
    hasErrors = true;
  }

  // Check migrations
  console.log('\n🔄 Verificando migrations...');
  try {
    const migrations = await db.query<{ name: string }>('SELECT name FROM migrations ORDER BY id');
    if (migrations.length > 0) {
      console.log('✅ Migrations executadas:', migrations.map((m) => m.name).join(', '));
    } else {
      console.log('⚠️  Nenhuma migration executada. Execute: npm run db:migrate');
    }
  } catch (error) {
    console.log('⚠️  Tabela de migrations não encontrada. Execute: npm run db:migrate');
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  if (hasErrors) {
    console.log('❌ Configuração incompleta. Corrija os erros acima.');
    process.exit(1);
  } else {
    console.log('✅ Configuração verificada com sucesso!');
    console.log('\nPróximos passos:');
    console.log('  1. Execute: npm run dev');
    console.log('  2. Configure um tenant no banco de dados');
    console.log('  3. Adicione o token do Discord para o tenant');
  }

  // Cleanup
  await redis.close();
  await db.close();
}

verifySetup().catch((error) => {
  logger.error('Erro na verificação', { error });
  process.exit(1);
});
