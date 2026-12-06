import { GZ_BODY, GZ_FOLLOW, GZ_TITLE, type PublicPost } from '@shared/mail.mjs';

export const GZ_SOURCE = '早茶搭子招募中。唯一要求，最后一只虾饺肯分我一半。';
export const GZ_POST: PublicPost = { byline: 'Morning Table · Guangzhou', title: GZ_TITLE, body: GZ_BODY, photo: true };

export function guangzhouReplyPost(title: string, reader: number): PublicPost {
  return { byline: 'Morning Table · Reply', title, body: 'Replying to: ' + GZ_FOLLOW[reader], photo: false };
}
