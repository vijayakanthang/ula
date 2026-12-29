import { keys, read, save } from "./store";
export type Contribution = {
  id: string;
  author: string;
  name: string;
  text: string;
  flags: string[];
  host?: boolean;
  handle?: string;
};
export type Thread = Contribution & {
  place: string;
  created: number;
  interested: string[];
  replies: Contribution[];
};
export async function eraseContributions(uid: string) {
  for (const key of await keys("discussion-")) {
    const row = await read(key);
    const post: Thread | undefined = row?.data;
    if (!post?.id) continue;
    const clean = (c: Contribution) => ({
      ...c,
      flags: c.flags.filter((id) => id !== uid),
    });
    const updated =
      post.author === uid
        ? {}
        : {
            ...clean(post),
            place: post.place,
            created: post.created,
            interested: post.interested.filter((id) => id !== uid),
            replies: post.replies.filter((c) => c.author !== uid).map(clean),
          };
    if (
      JSON.stringify(updated) !== JSON.stringify(post) &&
      !(await save(key, updated, row.etag))
    )
      return false;
  }
  return true;
}
