import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [target = 'both', ...extra] = process.argv.slice(2);
if (extra.length || !['both', 'claude', 'codex'].includes(target)) {
  console.error('Usage: npm run install:skill -- [both|claude|codex]');
  process.exitCode = 1;
} else {
  const appRoots = {
    claude: process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'),
    codex: process.env.CODEX_HOME || join(homedir(), '.codex'),
  };
  const checkout = fileURLToPath(new URL('../', import.meta.url));
  const source = new URL('../skills/chess-table/', import.meta.url);
  const template = await readFile(new URL('SKILL.md', source), 'utf8');
  const skill = template.replace('{{CHESS_TABLE_PROJECT}}', () => checkout);

  for (const app of target === 'both' ? ['claude', 'codex'] : [target]) {
    const destination = join(appRoots[app], 'skills', 'chess-table');
    try {
      await mkdir(join(destination, 'scripts'), { recursive: true });
      await copyFile(new URL('scripts/chess.mjs', source), join(destination, 'scripts', 'chess.mjs'));
      await writeFile(join(destination, 'SKILL.md'), skill);
      console.log('Installed ' + app + ' skill at ' + destination);
    } catch (error) {
      console.error('Could not install the ' + app + ' skill at ' + destination + '. ' + error.message);
      process.exitCode = 1;
    }
  }
}
