import type { Act } from './divineRun';
import type { Points, Speaker } from './retribution';

export interface Line {
  speaker: Speaker;
  text: string;
  origin: string;
}

export function offended(p: Points, painted = false): Line {
  const city = p.origin.split(',')[0];
  const inTown = city ? ' in ' + city : '';
  const lines: Record<Speaker, string[]> = {
    Jesus: [
      'How dare you knock down my church' + inTown + '? I LIVE there, you fool!',
      'I died for your sins. That wasn’t a dare.',
      'You have three days to put that back. I managed.',
      'Oh, come on. I JUST turned the other cheek.',
    ],
    Yahweh: [
      'I made the world in six days. Even I couldn’t do that woodwork.',
      'Fine. Eleven commandments. I thought this one was obvious.',
      'I took one day off. Look what you did.',
      'That was my favorite synagogue' + inTown + '. Yes, I have favorites.',
    ],
    Allah: [
      'You drove into my mosque' + inTown + '? People take their SHOES off in there!',
      'I have ninety-nine names. Today I’m struggling with “The Patient.”',
      'I’m everywhere. That was my favorite spot.',
      'All that beautiful tile. And you went with an open floor plan.',
    ],
  };
  return {
    speaker: p.speaker,
    origin: p.origin,
    text: painted
      ? 'The local authorities made you do it? Yeah, I’ve had trouble with them too.'
      : lines[p.speaker][Math.floor(p.joke / 5)],
  };
}

export const gags: Record<Act, [string, string, string]> = {
  rapture: ['The Rapture', 'Beat the beam or back away', 'I’m saving this one.'],
  cheek: ['Turn the Other Cheek', 'Ram the halo in reverse', 'Let’s see YOU turn the other cheek.'],
  wine: ['Water into Wine', 'Steer clear of the purple spray', 'One wedding. I do it at ONE wedding.'],
  tithe: ['Mandatory Tithe', 'Catch the collection plate', 'Ten percent. I’m saving up for a roof. Again.'],
  angel: ['Guardian Angel', 'Hit another building to lure him away', 'I assigned him to you. He asked for a transfer.'],
  frog: ['The Petty Plague', 'Drive around the frog', 'One frog. I’m working on restraint.'],
  salt: ['Pillar of Salt', 'Drive forward to shake it off', 'I know. I should’ve put a sign up the first time.'],
  desert: ['40 Years in the Desert', 'Ignore the mirages. Follow the gold marker.', 'In forty years, turn left.'],
  rest: ['Day of Rest', 'Coast over the stars', 'I took one day off. Look what you did.'],
  guilt: ['The Guilt Trip', 'Hit the telephone to lighten the load', 'I’m everywhere. You could still call.'],
  carpet: ['Carpet Eviction', 'Clip the fringe for a boost', 'I’m the Most Merciful. The carpet isn’t.'],
  wishes: [
    'Three Wishes',
    'Left · speed     Center · armor     Right · cash',
    'I made him promise to stop. You should’ve heard how he worded it.',
  ],
  interest: [
    'Zero Interest',
    'Push the copper into a wall',
    'You want me to take an interest in your driving? Are you sure?',
  ],
  alarms: [
    'Five Alarms',
    'Face the arrow and ease off the throttle',
    'I gave you free will. You used it to hit snooze.',
  ],
  crescent: [
    'Endless Crescent',
    'Hit walls in the moonlight',
    'I put the moon up there myself. Apparently we need a second opinion.',
  ],
  intervention: ['Divine Intervention', 'Guide the flying frog into the beam', 'I forgive you.'],
};

export function punishment(p: Points, act: Act, currentCity?: string): Line {
  const city = p.origin.split(',')[0];
  let text = gags[act][2];
  if (act === 'rapture' && city)
    text =
      p.joke < 5
        ? 'Ever tried renting in ' + city + ' on a carpenter’s salary?'
        : 'Remember my church in ' + city + '? I’m saving this one.';
  if (act === 'frog' && city && p.origin !== currentCity)
    text = 'For my synagogue in ' + city + ', one frog. I’m working on restraint.';
  if (act === 'carpet' && !city) text = 'Remember that rug in my mosque? It remembers you.';
  if (act === 'carpet' && city) text = 'Remember that rug in ' + city + '? It remembers you.';
  return { speaker: act === 'intervention' ? 'Jesus' : p.speaker, origin: p.origin, text };
}

export const leaving: Record<Speaker, string> = {
  Jesus: 'I can come back too, you know.',
  Yahweh: 'I once waited forty years. Take your time.',
  Allah: 'I’m everywhere. Where exactly are you going?',
};
