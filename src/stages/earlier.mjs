// What Krish already decided about an ask, read before the ask is sent (Control Center docs/app/growth/ENGINE-PROTOCOL.md,
// "What he already decided"; POST earlier, `features.earlier_answers`, 30 December 2026). The answers are codes, dates and
// this engine's own proposal ids, never his words. They are evidence, never permission: nothing here approves anything.
//
// Two asks are left out: a strategy question whose newest answer under the same title was No, and one already waiting for
// him under another id. Everything else goes, because a title is not the whole ask: a send or a post carries its own exact
// words, a go-live or a check-in belongs to a plan he approved, and an ask that comes back by design has the same title
// over new content. Those are counted in the report's line. A read that fails is "could not be checked", never "he said
// nothing", and it never stops the run.
/** Control Center's limits on one call. */
const PER_CALL = 20;
const TEXT_MIN = 8;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const matchOf = (x) => {
    const m = x;
    if (!m || typeof m !== 'object' || typeof m.outcome !== 'string')
        return null;
    const text = (v) => typeof v === 'string' ? v : null;
    return { outcome: m.outcome, same: m.same === true, on: DAY.test(String(m.on)) ? String(m.on) : null, proposal_id: text(m.proposal_id), reason_code: text(m.reason_code) };
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const isNo = (m) => (m.outcome === 'declined' || m.outcome === 'no') && m.reason_code !== 'not_now';
/** His answer, whichever way it went. An ask that ran out or still waits is not one. */
const ANSWERS = new Set(['approved', 'declined', 'done', 'yes', 'no', 'not_now', 'answered']);
/** Whether his newest answer to this same question was No. A later or undated other answer means the question goes. */
const stillNo = (m, all) => m.same && isNo(m) && !all.some(x => x.same && ANSWERS.has(x.outcome) && !isNo(x) && !(x.on && m.on && x.on < m.on));
export async function askEarlier(proposals, o) {
    const asks = [...new Map(proposals.filter(p => p.wall !== 'none').map(p => [p.proposal_id, p])).values()];
    if (o.features?.earlier_answers !== true || !asks.length)
        return { kept: [...proposals], held: [], line: null };
    // Only what was answered is in here. Everything missing from it could not be checked.
    const answers = new Map();
    const askable = asks.filter(p => p.title.trim().length >= TEXT_MIN);
    for (let i = 0; i < askable.length; i += PER_CALL) {
        const page = askable.slice(i, i + PER_CALL);
        try {
            const got = await o.post({ questions: page.map(p => ({ ref: p.proposal_id, text: p.title.trim().slice(0, 500) })) });
            if (got?.ok !== true || !Array.isArray(got.answers))
                continue;
            const sent = new Set(page.map(p => p.proposal_id));
            for (const a of got.answers) {
                if (!a || typeof a.ref !== 'string' || !sent.has(a.ref) || !Array.isArray(a.matches) || (a.status !== 'found' && a.status !== 'none'))
                    continue;
                // An ask is sent again under its own id until he answers it. That is not an earlier one.
                answers.set(a.ref, a.matches.flatMap(x => matchOf(x) ?? []).filter(m => m.proposal_id !== a.ref));
            }
        }
        catch { /* could not be checked, and said so below */ }
    }
    const back = new Set(o.withdrawn ?? []);
    const held = [];
    let refused = 0, ran_out = 0;
    for (const p of asks) {
        const matches = answers.get(p.proposal_id) ?? [];
        const byTitle = p.wall === 'strategy' && (p.stage ?? 'plan') === 'plan' && !o.repeats?.(p);
        const no = byTitle ? matches.find(m => stillNo(m, matches)) : undefined;
        const waits = byTitle ? matches.find(m => m.same && m.outcome === 'waiting' && !(m.proposal_id && back.has(m.proposal_id))) : undefined;
        if (no)
            held.push({ proposal_id: p.proposal_id, because: 'turned_down', on: no.on });
        else if (waits)
            held.push({ proposal_id: p.proposal_id, because: 'already_waiting', on: waits.on });
        else if (matches.some(isNo))
            refused++;
        else if (matches.some(m => m.outcome === 'ran_out'))
            ran_out++;
    }
    const gone = new Set(held.map(h => h.proposal_id));
    const unread = asks.length - answers.size;
    const said = (h) => `${h.proposal_id}, which ${h.because === 'turned_down' ? 'he already turned down' : 'is already waiting for him'}${h.on ? ` ${h.because === 'turned_down' ? 'on' : 'since'} ${h.on}` : ''}`;
    const line = [
        `Asked Control Center what Krish already decided about ${plural(asks.length, 'ask')} before sending.`,
        ...(held.length ? [`Left out ${held.slice(0, 2).map(said).join('; and ')}${held.length > 2 ? `; and ${held.length - 2} more` : ''}.`] : []),
        ...(refused ? [`Also, ${plural(refused, 'ask is', 'asks are')} close to something he turned down.`] : []),
        ...(ran_out ? [`Also, ${plural(ran_out, 'ask is', 'asks are')} close to one that ran out unanswered.`] : []),
        ...(unread ? [`Also, ${unread} could not be checked.`] : []),
    ].join(' ');
    return { kept: proposals.filter(p => !gone.has(p.proposal_id)), held, line: line.slice(0, 500) };
}
