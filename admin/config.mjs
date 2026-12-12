/**
 * Settings for the admin dashboard (admin.punjabii.net). No secrets live in this file or in the repo:
 * tokens and the password hash are in SECRETS, the database and screenshots in DATA, both outside git.
 */
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ADMIN_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO = dirname(ADMIN_DIR);
export const DATA = process.env.PN_ADMIN_DATA ?? join(homedir(), '.local/share/punjabii-admin');
export const SECRETS = process.env.PN_ADMIN_SECRETS ?? join(homedir(), '.config/punjabii-admin');
export const PORT = Number(process.env.PN_ADMIN_PORT ?? 4400);

export const ZONE = 'punjabii.net';
export const SITE = `https://${ZONE}`;
export const ADMIN_HOST = `admin.${ZONE}`;
export const TUNNEL_NAME = 'punjabii-admin';

/** Times on the dashboard are shown in this zone, with its short name beside them. */
export const TZ = process.env.PN_ADMIN_TZ ?? 'Asia/Karachi';
