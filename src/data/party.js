// Everything a smaller event needs instead of the wedding roadmap: an engagement party,
// a shower, a rehearsal dinner, a second reception. Same shape as plan.js, and steps that
// mean the same thing keep the same id, so the app can tell when they're done.

export const PARTY_PHASES = [
  { key: 'foundation', label: 'Decide the basics', when: '2–3 months out', intro: 'When, roughly how many people, and what you want to spend.', before: 85 },
  { key: 'big', label: 'Book the place and food', when: '6–10 weeks out', intro: 'Private rooms and caterers go first, especially on weekends.', before: 60 },
  { key: 'invite', label: 'Invite people', when: '4–6 weeks out', intro: 'Get the invitation out while calendars are still open.', before: 35 },
  { key: 'final', label: 'Last details', when: 'The last two weeks', intro: 'Final numbers, the running order, and anything you need to buy.', before: 7 },
  { key: 'week', label: 'The day', when: 'The day itself', intro: 'Hand off what you can and enjoy it.', before: 1 },
  { key: 'after', label: 'Afterwards', when: 'The weeks after', intro: 'A couple of things to wrap up.', before: -14 },
];

export const PARTY_TASKS = [
  { id: 'setDate', phase: 'foundation', before: 90, title: 'Pick the date', tool: 'details',
    why: 'Every step below gets a due date once it is set.', tips: ['Check with the people who have to be there before you book anything.'] },
  { id: 'budget', phase: 'foundation', before: 88, title: 'Set a budget', tool: 'budget',
    why: 'Food and drink are usually more than half the cost, so the budget decides the size and the kind of place.', tips: ['If someone else is hosting, agree on who pays for what.'] },
  { id: 'guestDraft', phase: 'foundation', before: 85, title: 'Draft the guest list', tool: 'guests',
    why: 'You need a rough number before you can book a place.', tips: ['For events around a wedding, only invite people who are also invited to the wedding.'] },
  { id: 'venue', phase: 'big', before: 70, title: 'Choose where to have it', category: 'venue', books: 'venue',
    why: 'A restaurant’s private room, a home, a park, or your wedding venue if it is free.', tips: ['Ask about minimum spend and how long you have the space.', 'For a home, think about rain, parking and chairs.'] },
  { id: 'catering', phase: 'big', before: 60, title: 'Sort out food and drinks', category: 'catering', books: 'catering', optional: true,
    why: 'Skip this if the place does the food.', tips: ['Ask guests about dietary needs with the invitation.'] },
  { id: 'cake', phase: 'big', before: 40, title: 'Order a cake or dessert', category: 'cake', books: 'cake', optional: true, why: 'Most bakeries want two to four weeks.', tips: [] },
  { id: 'music', phase: 'big', before: 45, title: 'Decide on music', category: 'music', books: 'music', optional: true, why: 'A playlist and a good speaker is plenty for most parties.', tips: [] },
  { id: 'photographer', phase: 'big', before: 50, title: 'Decide on photos', category: 'photography', books: 'photography', optional: true, why: 'Hire someone for an hour or two, or ask a friend.', tips: [] },
  { id: 'mailInvites', phase: 'invite', before: 35, title: 'Send the invitations', tool: 'guests',
    why: 'Four to six weeks ahead suits most parties; eight if people are traveling.', tips: ['Say when to reply by, about ten days before.', 'Digital invitations are fine.'] },
  { id: 'extras', phase: 'invite', before: 28, title: 'Pick a game, activity or extra', tool: 'extras', optional: true, why: 'One is enough. It gives people who don’t know each other something to do.', tips: [] },
  { id: 'chaseRsvps', phase: 'final', before: 10, title: 'Chase missing replies', tool: 'guests', why: 'The venue or caterer will want a number about a week before.', tips: [] },
  { id: 'finalCount', phase: 'final', before: 7, title: 'Give the final headcount', tool: 'guests', why: 'Include dietary needs and children.', tips: [] },
  { id: 'timelineDraft', phase: 'final', before: 7, title: 'Plan how it will run', tool: 'dayof', why: 'Arrivals, food, toasts and when it ends.', tips: ['Tell anyone giving a toast in advance.'] },
  { id: 'seating', phase: 'final', before: 5, title: 'Make a seating chart', tool: 'seating', optional: true, why: 'Only for a sit-down meal.', tips: [] },
  { id: 'confirmVendors', phase: 'final', before: 4, title: 'Confirm times with everyone you booked', tool: 'vendors', why: 'A quick message catches mix-ups while they can still be fixed.', tips: [] },
  { id: 'delegate', phase: 'week', before: 1, title: 'Hand off jobs for the day', why: 'Who greets people, looks after gifts, and helps clear up.', tips: [] },
  { id: 'enjoy', phase: 'week', before: 0, title: 'Enjoy the party', why: 'Eat something, and take a photo with the people who came furthest.', tips: [] },
  { id: 'thankYous', phase: 'after', before: -14, title: 'Send thank-you notes', tool: 'guests', why: 'To anyone who brought a gift, and to whoever hosted or helped.', tips: [] },
];

export const PARTY_ESSENTIALS = ['venue', 'catering'];

// Shares of the budget. Anything not listed starts at zero.
export const PARTY_SPLIT = { venue: 25, catering: 45, florals: 7, cake: 5, music: 4, photography: 6, stationery: 3, other: 5 };

export const PARTY_DAYOF = [
  { time: '16:00', title: 'Set up', who: 'Hosts, helpers' },
  { time: '17:30', title: 'Food and drinks ready', who: 'Catering' },
  { time: '18:00', title: 'Guests arrive', who: 'Hosts' },
  { time: '19:00', title: 'Food served', who: 'Catering' },
  { time: '19:45', title: 'Toasts', who: 'Speakers' },
  { time: '20:15', title: 'Cake or dessert', who: 'Everyone' },
  { time: '22:00', title: 'Goodbyes and clearing up', who: 'Hosts, helpers' },
];
