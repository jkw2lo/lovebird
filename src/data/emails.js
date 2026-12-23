// The first email to each kind of vendor: what you're after, the few questions
// that decide whether it's worth talking (the rest can wait for the call), and
// what you'd like to happen next.
//
// noDate: they don't need to be free on the day. noGuests: the headcount doesn't matter.

export const FIRST_EMAILS = {
  venue: { want: 'a venue for our wedding', asks: ['What are your rates, including any food and drink minimum, service charge and tax?', 'What is included (tables, chairs, linens, staff, setup)?', 'Do we need to use your caterer, or can we bring our own?'], next: 'come and see the space' },
  catering: { want: 'a caterer', asks: ['What do you charge per person, and what does that include?', 'What service charge, gratuity and tax are added?', 'How does bar service work, and what does it cost?'], next: 'arrange a tasting' },
  photography: { want: 'a photographer', asks: ['What are your packages and prices, and how many hours do they cover?', 'Is a second photographer included?', 'Could you share two or three full wedding galleries?'], next: 'set up a short call' },
  videography: { want: 'a videographer', asks: ['What are your packages and prices, and how many hours do they cover?', 'How long is the finished film, and does it include the full ceremony and speeches?', 'Could you share a full-length wedding film?'], next: 'set up a short call' },
  planner: { want: 'a planner or coordinator', asks: ['What levels of service do you offer, and what does each cost?', 'Would you be there on the day yourself, and for how many hours?', 'When would you start working with us?'], next: 'set up a short call' },
  florals: { want: 'a florist', asks: ['Do you have a minimum spend, and what does a wedding our size usually cost?', 'Are delivery, setup and breakdown included?', 'Do you provide vases, candles and other decor too?'], next: 'talk through some ideas' },
  music: { want: 'music for our wedding', asks: ['What are your packages and prices, and how many hours do they cover?', 'Can you cover the ceremony and cocktail hour as well as the dancing?', 'Do you have video of you performing at a wedding?'], next: 'set up a short call' },
  attire: { want: 'something to wear on the day', asks: ['Do we need an appointment, and how soon could we come in?', 'What is your price range?', 'How long do orders and alterations take?'], next: 'come in and try some things on', noDate: true, noGuests: true },
  beauty: { want: 'hair and makeup for the day', asks: ['What do you charge per person, and is there a minimum?', 'Is a trial included?', 'Do you travel to us, and is there a fee for that or for an early start?'], next: 'arrange a trial', noGuests: true },
  cake: { want: 'a wedding cake or desserts', asks: ['What do you charge per serving, and is there a minimum?', 'Are delivery and setup included?', 'Do you offer tastings?'], next: 'come in for a tasting' },
  stationery: { want: 'invitations and other stationery', asks: ['What do invitation sets cost for a wedding our size?', 'How long does it take from design to printed pieces?', 'Can you address the envelopes?'], next: 'see some samples', noDate: true },
  rentals: { want: 'rentals for our wedding', asks: ['Could you send your catalogue and price list?', 'Do you have a minimum order?', 'Are delivery, setup and pickup included?'], next: 'put together a list for a quote' },
  officiant: { want: 'someone to marry us', asks: ['What is your fee, and what does it include?', 'Can we personalize the ceremony and vows?', 'Do you attend the rehearsal?'], next: 'meet or have a call', noGuests: true },
  transport: { want: 'transportation for the day', asks: ['What vehicles do you have, and how many people does each hold?', 'What do you charge, and is there a minimum number of hours?', 'Is gratuity included?'], next: 'get a quote' },
  rings: { want: 'our wedding bands', asks: ['Do we need an appointment, and how soon could we come in?', 'What is your price range?', 'How long do sizing, engraving and custom orders take?'], next: 'come in and try some on', noDate: true, noGuests: true },
  favors: { want: 'favors for our guests', asks: ['What would it cost for a wedding our size?', 'Is there a minimum order?', 'How long do production and delivery take?'], next: 'see a sample', noDate: true },
  extras: { want: 'something special for our guests', asks: ['What do you charge, and for how many hours?', 'What is included (staff, supplies, delivery, setup)?', 'How much space and power do you need?'], next: 'set up a short call' },
  hotel: { want: 'a block of rooms for our guests', asks: ['What group rate could you offer, and is there a minimum number of rooms?', 'Are we responsible for rooms that aren\u2019t booked?', 'When is the cutoff date for the group rate?'], next: 'set up a short call' },
};
