export const covers = {
  hills: "/hills.webp",
  coast: "/coast.svg",
  journey: "/samples/1.webp",
  getaway: "/samples/5.webp",
};
export type TravellerProfile = {
  handle?: string;
  name?: string;
  bio?: string;
  cover?: keyof typeof covers;
  interests?: string;
};
