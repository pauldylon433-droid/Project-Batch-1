import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { publicPost, sampleLetter, GZ_TITLE, GZ_BODY, GZ_CARD, GZ_FOLLOW, GZ_REPLIES, FS_LINES, SZ_LINES, EMPLOYEE, BRAND } from '../shared/mail.mjs';

const post = (byline, title, body = '', photo = false) => ({ byline, title, body, photo });
const full = post('Morning Table · Guangzhou', GZ_TITLE, GZ_BODY, true);
const head = post(full.byline, GZ_TITLE);
assert.deepEqual(publicPost({ ...head, privateGoal:'internal context' }),head);
assert.equal(publicPost({ ...head, title:'   ' }),null);
assert.notEqual(sampleLetter(full).reply,sampleLetter(head).reply);
assert.notEqual(sampleLetter(head).reply,sampleLetter({ ...head, photo:true }).reply);
assert(sampleLetter(post(full.byline,GZ_CARD)).reply.includes('sister'));
assert.equal(sampleLetter({ ...head, title:'My original custom post.' }),null);
for (const comment of GZ_FOLLOW) for (const [answer] of GZ_REPLIES) {
  const publicReply = post('Morning Table · Reply',answer,'Replying to: ' + comment);
  const {quote} = sampleLetter(publicReply); assert(publicReply.title.includes(quote));
}
assert(sampleLetter(post('At Home · Foshan',FS_LINES[1])).reply.includes('backrest'));
assert(sampleLetter(post('At Home · Foshan',FS_LINES[3])).reply.includes('inbox'));
assert.notEqual(sampleLetter(post(EMPLOYEE,SZ_LINES[0])).reply,sampleLetter(post(BRAND,SZ_LINES[0])).reply);
assert.notEqual(sampleLetter(post(BRAND,SZ_LINES[0])).reply,sampleLetter(post(BRAND,SZ_LINES[1])).reply);

let payload, quote;
const fake = createServer(async(req,res) => {
  const bytes=[]; for await (const c of req) bytes.push(c);
  const prompt=JSON.parse(Buffer.concat(bytes)).messages[0].content;
  payload=JSON.parse(prompt.split('\n').at(-1));
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({reply:'Is this a job?',quote})}}]}));
});
await new Promise(ok=>fake.listen(0,'127.0.0.1',ok));
try {
  process.env.ZHIHU_API_BASE = 'http://127.0.0.1:' + fake.address().port;
  process.env.ZHIHU_TRANSPORT = 'http';
  process.env.ZHIHU_ACCESS_SECRET = randomUUID();
  process.env.MHG_ZHIDA_GAP_MS = '0';
  const {blindLetter}=await import('../server/mail.mjs');
  quote='recruiting';const letter=await blindLetter({...head,privateGoal:'internal context',hiddenBody:GZ_BODY});
  assert.equal(letter.status,'ok');assert.deepEqual(payload,{byline:head.byline,title:head.title,caption:''});
  quote='last dumpling';const wrongQuote=await blindLetter(head);assert.equal(wrongQuote.error.code,'INVALID_MODEL_OUTPUT');
  quote='recruiting';await blindLetter(full);assert(payload.image.includes('chopsticks'));assert.equal(payload.caption,GZ_BODY);
  console.log('PASS: visible-only input, crop and byline branches, six follow-ups, new sentences, exact-quote validation.');
} finally { fake.closeAllConnections();await new Promise(ok=>fake.close(ok)); }
