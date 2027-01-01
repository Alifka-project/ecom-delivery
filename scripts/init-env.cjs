// First-time setup: creates server/.env and web/.env from the .env.example files.
// Existing .env files are never touched. The server gets its own random JWT secret.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
for (const dir of ['server', 'web']) {
  const target = path.join(root, dir, '.env');
  if (fs.existsSync(target)) {
    console.log(`${dir}/.env already exists, left as it is`);
    continue;
  }
  let text = fs.readFileSync(path.join(root, dir, '.env.example'), 'utf8');
  if (dir === 'server') text = text.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`);
  fs.writeFileSync(target, text);
  console.log(`Created ${dir}/.env`);
}
