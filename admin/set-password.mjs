/**
 * Set or change the dashboard password. Only its scrypt hash is stored; everyone is signed out.
 *   node admin/set-password.mjs <file-with-the-password>
 */
import { readFileSync } from 'node:fs';
import { setPassword } from './auth.mjs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node admin/set-password.mjs <file-with-the-password>');
  process.exit(2);
}
try {
  setPassword(readFileSync(file, 'utf8').replace(/\r?\n$/, ''));
  console.log('Password set.');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
