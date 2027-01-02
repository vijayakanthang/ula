import { demoExpenses } from "./finance";
import type { Trip, Member } from "./model";
export function demo(): Trip {
  const members: Member[] = [
    "Vijayakanthan",
    "Arun",
    "Priya",
    "Karthik",
    "Naveen",
    "Meena",
  ].map((name, i) => ({ name, id: "demo" + i, role: i ? "Guest" : "Leader" }));
  return {
    id: "demo",
    name: "Ooty getaway",
    place: "Nilgiris, Tamil Nadu",
    start: "2027-01-15",
    end: "2027-01-18",
    stage: "Planning",
    members,
    expenses: demoExpenses(members),
    payments: [],
    budget: { amount: 6000000, version: 1, by: "demo0", votes: {} },
    stops: [
      ["08:00", "Nilgiri Mountain Railway", "Mettupalayam", "Transport"],
      ["13:00", "Lunch at Earl’s Secret", "King’s Cliff, Ooty", "Food"],
      ["15:00", "Check in at Savoy", "77 Sylks Road", "Stay"],
      ["17:30", "Sunset at Ooty Lake", "Boat House", "Activity"],
      ["09:00", "Botanical Gardens", "Vannarapettai", "Activity"],
      ["11:30", "Tea factory tour", "Doddabetta", "Activity"],
    ].map(([time, title, place, type], i) => ({
      id: "s" + i,
      day: i < 4 ? 1 : 2,
      time,
      title,
      place,
      type,
    })),
    items: [
      "First aid kit",
      "Power bank",
      "Rain jackets",
      "Camera",
      "Sunscreen",
      "Snacks",
      "Playing cards",
      "Travel adapters",
    ].map((title, i) => ({
      title,
      id: "i" + i,
      owner: i < 4 ? "demo" + i : "",
      done: i < 3,
    })),
    notes: [
      {
        id: "n1",
        title: "Meet at the station",
        text: "Platform 1, Mettupalayam. Please arrive by 7:30 am with a photo ID.",
      },
    ],
    messages: [
      "Train tickets are booked!",
      "I’ll bring the camera. Who’s packing snacks?",
      "I can bring some fruit for the train.",
    ].map((text, i) => ({
      id: "m" + i,
      text,
      author: "demo" + (i + 1),
      time: new Date(Date.now() - (3 - i) * 3600000).toISOString(),
    })),
    photos: [
      "Mountain railway",
      "Botanical gardens",
      "Tea terraces",
      "Ooty Lake",
    ].map((title, i) => ({
      id: "ooty-" + i,
      author: "demo0",
      title: title + " · Illustration",
      day: i + 1,
      place: "Ooty",
      price: "",
      src: "/assets/images/samples/" + (13 + i) + ".webp",
      consent: false,
      likes: [],
      comments: [],
    })),
    requests: [],
  };
}
