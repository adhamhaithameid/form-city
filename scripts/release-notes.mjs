// Prints the notes of one version from CHANGELOG.md, for the GitHub release. Fails when the version has no notes.
import { readFileSync } from 'node:fs';

const version = process.argv[2] ?? '';
const text = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const start = text.indexOf(`## [${version}]`);
if (!version || start < 0) throw new Error(`CHANGELOG.md has no section for ${version}.`);
const body = text.slice(text.indexOf('\n', start) + 1);
const end = body.search(/^## \[/m);
const notes = (end < 0 ? body : body.slice(0, end)).trim();
if (!notes) throw new Error(`The section for ${version} is empty.`);
console.log(notes);
