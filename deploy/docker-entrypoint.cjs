'use strict';

// Runtime deployment configuration only; application authentication is unchanged.
// Requiring these values before loading server.js prevents use of the app's
// development JWT fallback. Nothing here prints credentials or database URLs.
function configureRuntime(environment) {
  const reminders = environment.REMINDERS_ENABLED ?? 'false';
  if (!['true', 'false'].includes(reminders)) {
    throw new Error('Set the runtime REMINDERS_ENABLED to true or false');
  }
  environment.REMINDERS_ENABLED = reminders;
  const required = ['APP_DB_PASSWORD', 'JWT_SECRET'];
  if (reminders === 'true') required.push('CRON_SECRET', 'RESEND_API_KEY', 'RESEND_FROM');
  for (const name of required) {
    if (typeof environment[name] !== 'string' || !environment[name].trim()) {
      throw new Error(`Missing runtime variable: ${name}`);
    }
  }
  const randomSecrets = ['APP_DB_PASSWORD', 'JWT_SECRET'];
  if (reminders === 'true') randomSecrets.push('CRON_SECRET');
  for (const name of randomSecrets) {
    if (environment[name].length < 32 || /placeholder|build.only|change.me|change.in.production/i.test(environment[name])) {
      throw new Error(`Set a unique random value of at least 32 characters for ${name}`);
    }
  }
  if (reminders === 'true' && /placeholder|build.only/i.test(environment.RESEND_API_KEY)) {
    throw new Error('Set the real authorized runtime RESEND_API_KEY');
  }
  if (environment.NODE_ENV !== 'production') {
    throw new Error('This entrypoint requires NODE_ENV=production');
  }

  const database = new URL('postgresql://rodanexo_app@db:5432/rodanexo');
  // Encode before assigning: WHATWG URL preserves an existing "%xx" sequence
  // in credentials; without this, literal percent signs change the password.
  database.password = encodeURIComponent(environment.APP_DB_PASSWORD);
  database.searchParams.set('schema', 'public');
  database.searchParams.set('connection_limit', '4');
  database.searchParams.set('pool_timeout', '20');
  environment.DATABASE_URL = database.toString();
  environment.DIRECT_URL = database.toString();
  environment.HOSTNAME = '0.0.0.0';
  environment.PORT = '3000';
}

module.exports = { configureRuntime };

if (require.main === module) {
  try {
    configureRuntime(process.env);
    if (process.argv.includes('--check-config')) {
      console.log('Runtime configuration validated; no server, database or email call was made.');
    } else {
      require('./server.js');
    }
  } catch (error) {
    // Validation messages contain variable names only; do not log server errors
    // or connection strings through this entrypoint.
    console.error(error && error.message && /^(Missing runtime|Set a unique|Set the real|Set the runtime|This entrypoint)/.test(error.message)
      ? error.message
      : 'Rodanexo could not start. Check the deployment and runtime configuration.');
    process.exit(1);
  }
}
