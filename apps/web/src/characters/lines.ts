/**
 * What the characters say. Short enough for a small bubble, and never mean about a real person: they
 * joke about themselves, the table and the money. When they talk is decided in lib/speech.ts.
 */
import type { AwardId } from '@whochng/core';
import type { CharacterId } from '.';

export const LINES: Record<CharacterId, { win: string[]; lose: string[] }> = {
  cat: {
    win: [
      'Not waving. Collecting.',
      'I wave, you pay. Simple.',
      'This arm can reach your wallet also.',
      'Hello money! Come, come.',
    ],
    lose: [
      'Arm very heavy tonight.',
      'I was waving for help.',
      'Bye bye, money.',
      'Wrong arm. Should have used the other one.',
    ],
  },
  orange: {
    win: [
      'Now the other orange will text back.',
      'Sweating, but the happy kind.',
      "Don't shake my hand. Very wet.",
      'Freshly squeezed. From all of you.',
    ],
    lose: [
      'This one not sweat. Is tears.',
      'Tissue. Anyone? The big pack.',
      "I'm being squeezed here.",
      'Still no text from the other orange.',
    ],
  },
  back: {
    win: [
      'Best side of the lion, what.',
      "I can't see anything. Did I win?",
      'Front half going to be so jealous.',
      'Tail up! We winning!',
    ],
    lose: [
      "Front half's fault.",
      "I'm behind again. As usual.",
      "Can't see the cards from back here.",
      'Nobody claps for the back half.',
    ],
  },
  koi: {
    win: [
      'Swim? No need. I walk to the bank.',
      'Brought fortune. And legs.',
      'Lucky lips. Confirm.',
      'Nice legs. Nice money.',
    ],
    lose: [
      'Just resting. Belly up.',
      'Should have stayed in the pond.',
      'Fish also can drown, you know.',
      'Water. Somebody. Please.',
    ],
  },
  eight: {
    win: [
      'Eight means prosper. I told you.',
      'This belly is full of huat.',
      'Rub the belly. One dollar each.',
      'Two bellies, one big win.',
    ],
    lose: [
      'I fell over. Now infinitely broke.',
      'Turn me sideways. Still losing.',
      'Lucky number, unlucky day.',
      'My posture lost me that one.',
    ],
  },
  angbao: {
    win: [
      'Finally, something inside.',
      'Fat already. Cannot close.',
      'Everybody look! Not empty!',
      "Don't open me in front of people.",
    ],
    lose: [
      'Empty again. Feels like home.',
      'The moths are back.',
      'Inside got nothing. Not even $2.',
      "It's the thought that counts, right?",
    ],
  },
  caishen: {
    win: [
      'Even I am surprised.',
      'Fortune, please stay this time.',
      'Maybe I can buy back my clothes.',
      'God of Fortune is back in business.',
    ],
    lose: [
      "I gave you all my luck. You're welcome.",
      'Tonight, pray to someone else.',
      'Fortune came. Fortune left.',
      'This barrel is all I have.',
    ],
  },
  goat: {
    win: [
      'Nom nom. Was that a fifty?',
      'My year. My money. My lunch.',
      "I'll keep it safe. In my stomach.",
      'Greatest Of All Time. Confirm.',
    ],
    lose: [
      'I think I ate the wrong note.',
      'Feeling baaaad.',
      "My year hasn't started yet, okay?",
      'Can I eat the cards instead?',
    ],
  },
  auntie: {
    win: [
      'Wah, rich already. So when you getting married?',
      'Tomorrow I buy the big prawns.',
      'Auntie never lose. Auntie only wait.',
      'See? Next time listen to Auntie.',
    ],
    lose: [
      'Never mind. At least you have your health.',
      'Aiyah, my perm also give up.',
      'I only play for fun. Fun where?',
      'Good thing I brought my own snacks.',
    ],
  },
  cracker: {
    win: [
      "SORRY! I'M JUST VERY HAPPY!",
      'Everybody cover your ears!',
      "I'm going to explode! The good kind!",
      'Oh no. Oh yes. OH YES.',
    ],
    lose: [
      "I'm calm. I'm damp. I'm fine.",
      'Who poured water on me?',
      'No bang. Only sad.',
      "This is why I'm always nervous.",
    ],
  },
  bakkwa: {
    win: [
      'Of course. Look at this face.',
      'Money likes handsome people.',
      "Don't push. One photo each.",
      'Sweet, smoky and winning.',
    ],
    lose: [
      'Losing, but look how good I look.',
      'Somebody took a bite. And my money.',
      'Not the face. Please, not the face.',
      'Still the best looking at this table.',
    ],
  },
  uncle: {
    win: [
      'See? The nail knows.',
      'Forty years. The nail never wrong.',
      'Young people, watch and learn.',
      'Last time I win more than this.',
    ],
    lose: [
      'Since 1987, never so suay.',
      'The nail! Careful of the nail!',
      'Last time, this kind of hand can win.',
      'The cards not scared of me already.',
    ],
  },
};

/** Anyone can say these. */
export const SPECIAL_LINES = {
  jackpot: [
    'HUAT AH! Screenshot first!',
    'Somebody call my mother!',
    'Nobody move. Let me enjoy this.',
    "I'm never playing again. Okay, one more.",
  ],
  losingStreak: [
    'Change seat. Change now.',
    'Is there a refund?',
    'Who took my lucky chair?',
    'Tomorrow I start a new life.',
  ],
  waiting: [
    'Eh, whole table waiting for you leh.',
    'Hello? You still there?',
    'Everybody done already. Except us.',
    'So how? Tap leh.',
  ],
  bank: [
    'My bank now. Be scared.',
    'Bank is open. Please queue.',
    'Cash only. No crying.',
    "I'm the boss now. Sit properly.",
  ],
};

/** What they say when they get the award. */
export const AWARD_LINES: Record<AwardId, string> = {
  caiShen: 'Supper on me. Maybe.',
  walkingAtm: 'Please take your cash.',
  jackpotAhPek: 'One hand only. Enough already.',
  longkangToLambo: 'Drain to Lambo. No bus stop.',
  huatThenKena: 'I was winning. Ask anyone.',
  ownselfBank: 'I robbed my own bank.',
  sianStreak: 'Wake me up when I win.',
  steamboat: "Too hot. Don't touch me.",
  banLuckMagnet: 'Ban Luck just likes me.',
  boJio: 'You all started without me?',
  kiasuRunner: "Didn't lose, can already.",
  bustLightyear: 'To 22, and beyond!',
  kopiMoney: 'Enough for one kopi.',
  switzerland: 'I only came for the snacks.',
  singleHuat: 'That round? Frame it.',
  ikanBilis: 'Small bet, small heart attack.',
  ahHuatWhale: 'Go big, then go home by bus.',
  bankerHotSeat: 'This chair is mine now.',
};
