import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentimentCounts, sentimentLine, topicSlug, TOPICS, worriedComment, executiveHeadline } from '../src/stages/signals.mjs';
import { KEPT_LINE, fitActivity } from '../src/dispatch.mjs';

// Synthetic only: no live person, post or comment.
const WEEK = '2026-W49';
const post = n => `https://www.linkedin.com/posts/example-voice_synthetic-${n}-activity-7000000000000000${n}-abcd`;
const topicRead = (i, week, urls) => ({ request_id: `posts:topic:${i}:${week}`, kind: 'posts', status: 'answered', answered_at: '2026-12-02T08:00:00Z', query: TOPICS[i], evidence: urls.map(url => ({ url, title: 'Example Voice: Writer', engagement: { comments: 40 } })) });
const engagers = (url, evidence) => ({ request_id: `engagers:${url.slice(-12)}`, kind: 'post_engagers', status: 'answered', answered_at: '2026-12-02T09:00:00Z', query: url, evidence });
const said = (handle, headline, snippet, name = 'Sam Example') => ({ url: 'https://www.linkedin.com/feed/update/urn:li:comment:1', snippet, person: { handle, name, headline } });

const research = [
  topicRead(0, WEEK, [post(1), post(2)]),
  topicRead(1, WEEK, [post(2), post(3)]), // post 2 counts for topic 0, the first that found it
  engagers(post(1), [
    said('ceo-one', 'CEO, Example Media', 'Honestly worried about what this means for my team'),
    said('ceo-one', 'CEO, Example Media', 'And our board keeps asking'), // the same commenter on the same post, once
    said('builder', 'Founder building AI agents', 'We built a tool for this, DM me'), // expert words: not worried
    said('analyst', 'Junior analyst', 'Not sure what to make of it'), // worried, not an executive
  ]),
  engagers(post(3), [said('cfo-two', 'CFO at Example Group', 'Great post, thanks for sharing')]),
  { request_id: 'posts:voice:example:2026-W49', kind: 'posts', status: 'answered', query: 'https://www.linkedin.com/in/example-voice', evidence: [{ url: post(9) }] },
  engagers(post(9), [said('voice-fan', 'CEO, Elsewhere', 'Worried about my job')]), // a voice's post is not a topic
  { request_id: `posts:topic:2:${WEEK}`, kind: 'posts', status: 'pending', evidence: [{ url: post(5) }] }, // not answered: not read
];

test('counts posts, commenters, worried and executives per ISO week and topic slug', () => {
  assert.deepEqual(sentimentCounts(research), [
    { week: WEEK, topic: topicSlug(TOPICS[1]), posts_read: 1, commenters_read: 1, worried: 0, executive: 1 },
    { week: WEEK, topic: topicSlug(TOPICS[0]), posts_read: 2, commenters_read: 3, worried: 2, executive: 2 },
  ].sort((a, b) => a.topic.localeCompare(b.topic)));
});

test('the counts carry no name, handle, comment or link', () => {
  const out = JSON.stringify([sentimentCounts(research), sentimentLine(sentimentCounts(research))]);
  for (const word of ['Sam Example', 'ceo-one', 'cfo-two', 'analyst', 'worried about', 'linkedin', 'http', 'Example Media', 'DM me'])
    assert.ok(!out.includes(word), `leaked: ${word}`);
  for (const row of sentimentCounts(research)) assert.deepEqual(Object.keys(row), ['week', 'topic', 'posts_read', 'commenters_read', 'worried', 'executive']);
});

test('the tags follow icpOf rules: expert words are never worried, seniority makes an executive', () => {
  assert.equal(worriedComment('I am worried about my job'), true);
  assert.equal(worriedComment('Worried? We built a platform for this, book a call'), false);
  assert.equal(worriedComment(''), false);
  assert.equal(executiveHeadline('Chief Operating Officer'), true);
  assert.equal(executiveHeadline('Junior analyst'), false);
  // The global WORRY pattern never leaks state between calls.
  assert.deepEqual([1, 2, 3].map(() => worriedComment('my team')), [true, true, true]);
});

test('nothing read, nothing counted and no line', () => {
  assert.deepEqual(sentimentCounts([]), []);
  assert.deepEqual(sentimentCounts(undefined), []);
  assert.equal(sentimentLine([]), null);
});

test('the line is newest week first, fits the report, and the report keeps it when it is full', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ week: `2026-W${String(30 + i).padStart(2, '0')}`, topic: topicSlug(TOPICS[i % TOPICS.length]), posts_read: 10, commenters_read: 200, worried: 30, executive: 50 }));
  const line = sentimentLine(many);
  assert.ok(line.length <= 500);
  assert.match(line, /^Sentiment counts \(topic reads, counts only\): 2026-W41 /);
  assert.match(line, /older left out\.$/);
  assert.match(sentimentLine([many[0]]), /2026-W30 [a-z-]+ 10 posts, 200 commenters, 30 worried, 50 executive\.$/);
  assert.ok(KEPT_LINE.test(line));
  const fitted = fitActivity([line, ...Array.from({ length: 60 }, (_, i) => `Other line ${i}`)]);
  assert.ok(fitted.includes(line), 'a full report keeps the sentiment line');
});

test('topic slugs are stable and plain', () => {
  assert.equal(topicSlug('AI and the future of the CEO role'), 'ai-and-the-future-of-the-ceo-role');
  assert.equal(new Set(TOPICS.map(topicSlug)).size, TOPICS.length);
});
