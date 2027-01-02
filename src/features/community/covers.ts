export const covers = {
  hills: "/assets/images/heroes/hills.webp",
  coast: "/assets/images/heroes/coast.svg",
  journey: "/assets/images/samples/1.webp",
  getaway: "/assets/images/samples/5.webp",
};
export type TravellerProfile = {
  handle?: string;
  name?: string;
  bio?: string;
  cover?: keyof typeof covers;
  interests?: string;
};
