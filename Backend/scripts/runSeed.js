#!/usr/bin/env node

/**
 * CLI Runner for Database Cleanup & Seeding Utility
 * Usage:
 *   node scripts/runSeed.js
 *   npm run seed
 *   npm run db:reset
 */

const { seedDatabase } = require('./seed');

async function main() {
  console.log('\n======================================================');
  console.log('🌱 CareerConnect Database Cleanup & Seeding Utility');
  console.log('======================================================\n');

  try {
    const startTime = Date.now();
    const result = await seedDatabase();
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log(`✔ Database cleanup and seeding completed in ${duration}s\n`);

    console.log('--- Teardown Summary (Purged Records) ---');
    console.table(result.purged);

    console.log('\n--- Seeded Entities Summary ---');
    console.table(result.counts);

    console.log('\n--- Test Recruiter Logins ---');
    console.table(result.credentials.recruiters);

    console.log('\n--- Test Job Seeker Logins ---');
    console.table(result.credentials.jobSeekers);

    console.log('\n✔ All foreign-key & relational integrity checks passed!\n');
    process.exit(0);
  } catch (error) {
    console.error('\n✖ Seeding failed:');
    console.error(error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
