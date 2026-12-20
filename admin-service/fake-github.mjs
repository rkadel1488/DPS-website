// A stand-in for GitHub, for tests and local trials. Changes stay in memory.
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';

export function fakeGithub() {
  const disk = new Map();
  const fromDisk = path => {
    if (!disk.has(path)) try { disk.set(path, readFileSync(new URL('../' + path, import.meta.url))); } catch { disk.set(path, null); }
    return disk.get(path);
  };
  const id = () => createHash('sha1').update(randomBytes(20)).digest('hex');
  const commits = [{ oid: id(), files: new Map(), messageHeadline: 'Start', messageBody: '', committedDate: new Date().toISOString() }];
  const get = (path, ref = 'main') => {
    const k = ref === 'main' ? commits.length - 1 : commits.findIndex(c => c.oid === ref.slice(0, 40)) - (ref.endsWith('^') ? 1 : 0);
    return commits[k]?.files.get(path) ?? (commits[k] ? fromDisk(path) : null);
  };
  const handle = ({ query, variables: v }) => {
    const head = commits.at(-1);
    if (query.startsWith('mutation')) {
      const { expectedHeadOid, message, fileChanges } = v.input;
      if (expectedHeadOid !== head.oid) return { errors: [{ type: 'STALE_DATA', message: 'stale' }] };
      const files = new Map(head.files);
      for (const { path, contents } of fileChanges.additions) files.set(path, Buffer.from(contents, 'base64'));
      commits.push({ oid: id(), files, messageHeadline: message.headline, messageBody: message.body, committedDate: new Date().toISOString() });
      return { data: { createCommitOnBranch: { commit: { oid: commits.at(-1).oid } } } };
    }
    if (query.includes('history(')) {
      return { data: { repository: { ref: { target: { history: { nodes: commits.toReversed().slice(0, 100).map(({ files, ...c }) => c) } } } } } };
    }
    const repository = { ref: { target: { oid: head.oid } } };
    for (let i = 0; v[`e${i}`]; i++) {
      const [ref, path] = v[`e${i}`].split(':');
      const file = get(path, ref);
      repository[`f${i}`] = file && { text: file.toString(), isTruncated: false };
    }
    return { data: { repository } };
  };
  return { get, commits, handle };
}
