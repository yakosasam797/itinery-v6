import type { TravellerFeedback } from "./traveller-feedback";

export const exampleTravellerFeedback: Record<string, TravellerFeedback> = {
  "arrival-transfer": {
    score: 4.8, count: 32, sample: true,
    reviews: [
      { id: "pickup-mina", author: "Mina R.", score: 5, visitedOn: "2026-08-22", party: "Family trip", comment: "Our driver was waiting as we came out. The car had room for the bags and we were at the resort before the children ran out of patience." },
    ],
  },
  "temple-visit": {
    score: 4.9, count: 68, sample: true,
    reviews: [
      { id: "temple-isha", author: "Isha M.", score: 5, visitedOn: "2026-09-17", party: "Couples trip", comment: "Our guide took us past the busiest viewpoint to a spot where we could actually hear the waves. Staying until the last light was worth it." },
      { id: "temple-anil", author: "Anil T.", score: 4, visitedOn: "2026-07-10", party: "Family trip", comment: "The shore was beautiful after the crowds started to thin. We were glad we had time to stop for a drink before the drive back." },
    ],
  },
  "ubud-stay": {
    score: 4.9, count: 54, sample: true,
    reviews: [
      { id: "stay-jules", author: "Jules K.", score: 5, visitedOn: "2026-10-06", party: "Couples trip", comment: "We could hear the garden from our room in the morning. Breakfast was easy, and the pool was quiet when we came back in the afternoon." },
      { id: "stay-leena", author: "Leena P.", score: 5, visitedOn: "2026-08-11", party: "Friends trip", comment: "We liked being close enough for dinner in town and still coming back to somewhere peaceful. Our room faced the garden." },
    ],
  },
  "terrace-walk": {
    score: 5, count: 41, sample: true,
    reviews: [
      { id: "walk-sam", author: "Sam V.", score: 5, visitedOn: "2026-10-21", party: "Friends trip", comment: "Going early made a difference. Our guide explained how the water moves through the terraces and gave us plenty of time at the viewpoints." },
    ],
  },
  cooking: {
    score: 4.8, count: 27, sample: true,
    reviews: [
      { id: "cooking-mira", author: "Mira D.", score: 5, visitedOn: "2026-09-04", party: "Couples trip", comment: "We cooked everything ourselves, from grinding the spices to wrapping the fish. Sitting down to eat with the group was the best part." },
    ],
  },
};
