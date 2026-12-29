import { Works } from "works";

declare const apply: (changes: unknown) => void;

export const once = async (id: string) => apply(await Works.add(id));
export const either = (id: string, all: boolean) => {
  if (all) return once(id);
  return Works.one(id);
};

export async function twice(id: string) {
  apply(await Works.add(id));
  apply(await Works.work(id)); // 1
}
export async function oneByOne(ids: string[]) {
  for (const id of ids) apply(await Works.save(id)); // 2
}
export const atOnce = (ids: string[]) => Promise.all(ids.map((id) => Works.save(id))); // 3
export async function dropped(id: string) {
  await Works.forget(id); // 4
}
