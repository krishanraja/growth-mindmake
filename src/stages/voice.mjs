/**
 * The voice check on every action this run prepares that carries words in Krish's name or in Jonny's box in his style
 * (Ruling, Krish, 2026-11-07: everything sent from his email, and Jonny's emails in his style, sounds like him).
 *
 * Control Center owns the one voice check (its api/_voiceCheck.ts, reading krish-voice's kill list in
 * ai-harness); this engine asks it through `POST voice-check` (features.voice_check) and keeps no list of its
 * own. An email whose words break a hard rule is held here, before it is proposed, so it never reaches his
 * list or Jonny's drafts. A Control Center that does not serve the check, or a check that cannot be read, holds
 * nothing and says so where Control Center checks again before anything lands; words with no later check (a post on
 * his LinkedIn, NO_LATER_CHECK) are held instead.
 */

/**
 * What one action says in Krish's name, as the voice check takes it, or null when it carries no words of his:
 * an email (Jonny's box as Jonny in his style), a WhatsApp, X or LinkedIn message, a post on his personal LinkedIn,
 * a form's written answers (a bio, an abstract), and an engagement task's taps, his comments (Ruling, Krish, 2026-11-09: absolutely everything passes the one check).
 */
export function wordsOf(a) {
  if (!a || typeof a !== 'object') return null;
  const subject = typeof a.subject === 'string' && a.subject ? { subject: a.subject } : {};
  if (a.channel === 'email' && typeof a.body === 'string' && a.body.trim()) return { text: a.body, channel: a.mailbox === 'jonny' ? 'email_jonny' : 'email', ...subject };
  if ((a.channel === 'whatsapp' || a.channel === 'x_message' || a.channel === 'linkedin_note') && typeof a.body === 'string' && a.body.trim()) return { text: a.body, channel: 'message' };
  // A post on his personal LinkedIn (GET-GOING 1.4), opened in the composer for his click: checked as LinkedIn.
  if ((a.channel === 'linkedin' || a.channel === 'linkedin_post') && typeof a.body === 'string' && a.body.trim()) return { text: a.body, channel: 'linkedin' };
  if (a.channel === 'form' && Array.isArray(a.form?.answers)) {
    const prose = a.form.answers.map(x => String(x?.value ?? '')).filter(v => v.trim().split(/\s+/).length >= 8).join('\n\n');
    return prose ? { text: prose, channel: 'form' } : null;
  }
  if (a.channel === 'engage' && Array.isArray(a.taps)) {
    const words = a.taps.map(t => String(t?.words ?? t?.text ?? '')).filter(Boolean).join('\n\n');
    return words ? { text: words, channel: 'comment' } : null;
  }
  return null;
}

/**
 * Channels whose words reach him with no later voice check: a LinkedIn post opens in his composer, so Control Center
 * never checks it again. Their words are held when the check cannot run here (Ruling, Krish, 2026-12-10: his voice
 * lives in ai-harness krish-voice; a failed check_voice stops the work). Every other channel keeps its later check.
 */
export const NO_LATER_CHECK = new Set(['linkedin']);
export const UNCHECKED_RULE = 'voice_check_unavailable';

/** The proposals whose words break a hard krish-voice rule, and why. Pure apart from the check it is given. */
export async function voiceHolds({ cc, capabilities, proposals }) {
  const held = new Map();
  const asks = (list) => list.flatMap(p => { let a; try { a = JSON.parse(p.exact_payload ?? 'null'); } catch { return []; } const ask = wordsOf(a); return ask ? [[p, ask]] : []; });
  if (capabilities?.features?.voice_check !== true || typeof cc?.voiceCheck !== 'function') {
    for (const [p, ask] of asks(proposals)) if (NO_LATER_CHECK.has(ask.channel)) held.set(p.proposal_id, [UNCHECKED_RULE]);
    return { held, checked: 0, unread: 0, served: false };
  }
  let checked = 0, unread = 0;
  for (const [p, ask] of asks(proposals)) {
    let result;
    try { result = await cc.voiceCheck(ask); }
    catch { unread++; if (NO_LATER_CHECK.has(ask.channel)) held.set(p.proposal_id, [UNCHECKED_RULE]); continue; }
    checked++;
    const hard = Array.isArray(result?.hard) ? result.hard : [];
    if (hard.length) held.set(p.proposal_id, [...new Set(hard.map(h => String(h?.rule ?? 'rule')))]);
  }
  return { held, checked, unread, served: true };
}

/** The hold line for a run, rule names only: never the words, a name or an address (this repository is public). */
export function voiceHoldLine(held) {
  const rules = [...new Set([...held.values()].flat())].sort();
  if (rules.includes(UNCHECKED_RULE)) {
    const broke = rules.filter(r => r !== UNCHECKED_RULE);
    return { reason: 'voice_refused', detail: `${held.size} proposal${held.size === 1 ? '' : 's'} held: words for his LinkedIn could not be voice checked, and nothing checks them later${broke.length ? `; others broke Krish's voice rules (${broke.join(', ').replace(/_/g, ' ')})` : ''}.` };
  }
  return { reason: 'voice_refused', detail: `${held.size} proposal${held.size === 1 ? '' : 's'} held: the words broke Krish's voice rules (${rules.join(', ').replace(/_/g, ' ')}).` };
}
