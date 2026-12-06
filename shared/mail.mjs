// These are the only fields visible to a blind reader, on either side of the API.
export function publicPost(p) {
  const bounded = (s, max) => typeof s === 'string' && s.length <= max;
  if (!p || !bounded(p.byline, 100) || !p.byline.trim() || !bounded(p.title, 1200) || !p.title.trim() ||
      !bounded(p.body, 600) || typeof p.photo !== 'boolean') return null;
  return { byline: p.byline.trim(), title: p.title.trim(), body: p.body.trim(), photo: p.photo };
}

export const GZ_TITLE = 'Now recruiting dim sum partners.';
export const GZ_BODY = 'Must be willing to split the last dumpling.';
export const GZ_CARD = 'Who gets half your last dumpling?';
export const GZ_FOLLOW = ['Prior experience: 20 years of stealing the last dumpling. @Mia', 'Is this a paid weekend role? I can send my CV today.'];
export const GZ_REPLIES = [
  ['Strong résumé. Mia gets the deciding vote.', '履历够硬。决定票留给 Mia。'],
  ['Thanks for asking! This is a brunch invitation. We have no paid role open.', '谢谢你问！我们是在约早茶，这次没有招聘岗位。'],
  ['No CV needed. Just tag the friend you’d save the last dumpling for.', '简历就免啦，喊上你愿意给对方留最后一只虾饺的朋友。'],
];
export const FS_LINES = ['Clock out. Lie flat.', 'This sofa reclines flat.', 'Relax after work.', 'The hustle can wait. Tonight, the couch wins.'];
export const SZ_LINES = ['We finally get to touch grass.', 'You finally get to touch grass.', 'Out of office. Out on the trail.'];
export const EMPLOYEE = 'Cen · Product designer';
export const BRAND = 'Ridge Weekend · Outdoor brand';

const workbenchReplies = new Map([
  ['Close the laptop on Friday. Open a tent on Saturday. That is the whole plan.', ['Can I set that as my Friday out-of-office?', 'Open a tent']],
  ['打工人 weekend protocol: leave the city, find some air, go back Monday.', ['That Monday deadline feels a little too real.', 'go back Monday']],
  ['Weekend plan: get out of the city for a bit. We work desk jobs too, and sometimes you just need air.', ['Saving this for the group chat at work.', 'desk jobs too']],
  ['Weekend plan: get out of the city for a bit. We all need to come up for air sometimes.', ['I could use a change of scenery this weekend.', 'come up for air']],
  ['Two hours, one pot of tea, as many baskets as you want. You go home after. That is the whole arrangement.', ['One meal and no pressure to make plans afterward? Count me in.', 'You go home after']],
  ['早茶搭子 wanted. Tea, dim sum, slow conversation. Just this one meal.', ['I can do one slow breakfast. Shall we split a basket?', 'Just this one meal']],
  ['Looking for someone to join us for yum cha — a long, slow morning meal of tea and dim sum.', ['I have a morning free. Should I bring someone?', 'join us']],
  ['Looking for someone to join us for yum cha. Tea, dim sum, and no rush.', ['Is this an open table? I could use an unhurried breakfast.', 'no rush']],
  ['You should not have to apologise for the size of your home when someone comes over.', ['My tiny apartment needed that pep talk.', 'apologise for the size']],
  ['小户型 also deserves 排面. Small footprint, still a home you are glad to show.', ['A place I can actually invite friends over to? Yes please.', 'glad to show']],
  ['A small place is still your place. Make it feel premium, however many square metres you have.', ['What gives a small room that premium feel?', 'premium']],
  ['Small place, still your place. Make it feel premium.', ['What would you change first in a one-room flat?', 'Make it feel premium']],
]);

// Authored responses are available only for their actual visible copy and context.
export function sampleLetter(p) {
  if (!publicPost(p)) return null;
  const letter = (reply, quote) => ({ reply, quote });
  if (['Brand account','Anonymous'].includes(p.byline) && !p.body && !p.photo && workbenchReplies.has(p.title)) return letter(...workbenchReplies.get(p.title));
  if (p.byline === 'Morning Table · Reply' && !p.photo) {
    const branch = GZ_FOLLOW.findIndex(x => p.body === 'Replying to: ' + x);
    const style = GZ_REPLIES.findIndex(x => p.title === x[0]);
    const followUps = [
      [['Mia here. I will require a dumpling tasting before I vote.', 'deciding vote'], ['Haha, I know. I was just after the dumpling!', 'no paid role'], ['@Mia, I saved you the bigger half.', 'tag the friend']],
      [['Sorry, should I still send my application?', 'Strong résumé'], ['Got it, thanks for clearing that up.', 'no paid role'], ['Oh, a brunch invite! I’ll bring a friend.', 'No CV needed']],
    ];
    if (branch >= 0 && style >= 0) return letter(...followUps[branch][style]);
  }
  if (p.byline === 'Morning Table · Guangzhou' && (p.body === '' || p.body === GZ_BODY)) {
    if (p.title === GZ_TITLE) {
      if (p.body) return letter('Where do I send my résumé?', 'recruiting');
      return p.photo ? letter('Is this an invitation to share dim sum? That last dumpling looks lonely.', 'dim sum partners')
        : letter('Are you hiring someone for weekend shifts?', 'recruiting');
    }
    if (p.title === GZ_CARD) return letter('My sister. She always leaves me the bigger half.', 'half your last dumpling');
  }
  if (p.byline === 'At Home · Foshan' && !p.body && !p.photo) {
    const replies = [
      ['Do you mean stretch out after work, or does the backrest go flat?', 'Lie flat'],
      ['Could you send a photo with the backrest fully lowered?', 'reclines flat'],
      ['Sounds comfortable after a long day.', 'Relax'],
      ['Sorry, inbox. The couch booked me first.', 'the couch wins'],
    ];
    const match = replies[FS_LINES.indexOf(p.title)];
    if (match) return letter(match[0], match[1]);
  }
  if ([EMPLOYEE, BRAND].includes(p.byline) && !p.body && !p.photo) {
    const employee = p.byline === EMPLOYEE;
    if (p.title === SZ_LINES[0]) return letter(employee ? 'Same. My screen time is filing a missing-person report.' : 'Is your team heading out for the weekend?', 'We');
    if (p.title === SZ_LINES[1]) return letter(employee ? 'Hey, you saw my screen time too?' : 'Wait, did a gear brand just give me permission to go outside?', 'You');
    if (p.title === SZ_LINES[2]) return letter('My out-of-office reply is already on. See you outside.', 'Out of office');
  }
  return null;
}
