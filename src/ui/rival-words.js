/* What the Tour's pilots say, and their faces: the six STARS of src/modes/tour.js, all made up. They tease about flying and nothing else.
     SW.rivalWords.before()        the line on the page of a comp's first morning, or null: a hello, big talk, or a bet
     SW.rivalWords.afterDay(flew)  after a day: flew: { place, goal, hurt } of yours, or null when you did not fly
     SW.rivalWords.cupEvening(cup)  after a day in the Alps, at the Jungfrau Cup
     SW.rivalWords.afterComp(r)    after a comp: r is what modes/tour.js close() returned
   LINES[who][when] has the words, several for each moment (`when`), and the one said longest ago comes next. In them: {you} your record against them ("4 to 2", yours first),
   {n} comps in a row, {bet} the stake, {place} your place, {other} another star. BANTER has what two of them say to each other.
   What is said goes by what happened: WHEN AFTER A DAY below finds everything that fits and takes the most telling, not the same pilot twice in a row.
   One at a time (the owner's rule): never a pile of cards before a flight, and a line comes back only when the others have been said.
   To change words: LINES, BANTER. A new moment needs a line from each of the six.
   Uses: ui/talk.js (PEOPLE, ART), modes/tour.js, modes/comp.js, modes/career.js. Used by: ui/career-ui.js. Test: npm run tour. */
'use strict';
(() => {
  const T = SW.tour;

  /* ---------- Faces ---------- */
  const { face, line, filled, INK } = SW.talk.ART;
  const BROWS = line('M42 46L55 45M65 45L78 46', INK, 2.5),
    glasses =
      `<g fill="#dfe9ea" fill-opacity=".45" stroke="${INK}" stroke-width="2.5"><circle cx="48" cy="54" r="9"/><circle cx="72" cy="54" r="9"/></g>` +
      line('M57 53Q60 50 63 53', INK);
  // Their colors are those of the pilots who stand at the set-up area (ui/setup-pilots.js)
  const star = (name, trait, pitch, draw) => ({
    name,
    // (over their name: who they are, and your record against them)
    get role() {
      const v = T.look().vs[name.toUpperCase()];
      return v ? `${trait} \u00b7 You ${v.w}, ${name} ${v.l}` : trait;
    },
    pitch,
    face: draw
  });
  const PEOPLE = {
    mara: star('Mara', 'The one to beat', 350, () =>
      face(
        '#c88a62',
        '#2f7fb8',
        filled('M32 44Q24 90 32 108L46 96V56ZM88 44Q96 90 88 108L74 96V56Z', '#2b1a10'),
        filled('M32 40Q34 17 60 18T88 40Z', '#d8d8d4') +
          filled('M30 40H94Q90 47 70 43H30Z', '#b9b9b2') +
          line('M42 48L55 47M65 47L78 48', INK, 3)
      )
    ),
    jonas: star('Jonas', 'King of the ridge', 150, () =>
      face(
        '#e4b592',
        '#8a3a8c',
        '',
        filled('M32 46Q30 20 60 21T88 46Q78 32 60 33T32 46Z', '#d9b45a') +
          BROWS +
          filled('M34 62Q36 98 60 99T86 62Q76 72 68 69Q60 66 52 69Q44 72 34 62Z', '#d9b45a') +
          '<ellipse class="talkMouth" cx="60" cy="76" rx="7" ry="2" fill="#5a2a1e"/>'
      )
    ),
    lia: star('Lia', 'All or nothing', 300, () =>
      face(
        '#8d5c3e',
        '#d9702a',
        filled('M32 46Q24 84 34 100L46 92V56ZM88 46Q96 84 86 100L74 92V56Z', '#161210'),
        filled('M31 42Q30 14 60 14T89 42Z', '#2f8f6b') +
          line('M31 41Q60 33 89 41', '#256f54', 7) +
          line('M42 49Q48 44 55 48M65 46Q72 41 79 45', INK, 2.5)
      )
    ),
    theo: star('Theo', 'Runs the numbers', 170, () =>
      face(
        '#a87352',
        '#3c5a7a',
        '',
        filled('M30 50Q28 16 60 16T90 50Q76 36 60 36T30 50Z', '#d33a2c') + line('M34 46Q32 74 48 86M86 46Q88 74 72 86', INK, 2) + glasses
      )
    ),
    nina: star('Nina', 'Your shadow', 320, () =>
      face(
        '#f0c7a4',
        '#c9a227',
        filled('M32 40Q22 84 30 106L46 96V56ZM88 40Q98 84 90 106L74 96V56Z', '#b5562c'),
        filled('M32 46Q32 19 60 20T88 46Q72 30 54 34T32 46Z', '#b5562c') + glasses
      )
    ),
    oskar: star('Oskar', 'Never at fault', 130, () =>
      face(
        '#d79f76',
        '#4d5560',
        '',
        filled('M32 40Q34 17 60 18T88 40Z', '#1e3f6b') +
          filled('M26 40H90V44Q60 38 26 46Z', '#17325a') +
          line('M43 47L55 50M65 50L77 47', INK, 3) +
          filled('M36 66Q38 96 60 97T84 66Q74 72 68 69Q60 66 52 69Q46 72 36 66Z', '#9a9a94') +
          '<ellipse class="talkMouth" cx="60" cy="76" rx="7" ry="2" fill="#5a2a1e"/>'
      )
    )
  };
  Object.assign(SW.talk.PEOPLE, PEOPLE);

  /* ---------- Words ----------
     hello  the first time you meet         before  a morning           final   the first morning of the Tour Final    lead    you lead the Tour
     champ  the morning after you won a season                          down    they have beaten you {n} comps running up      you have beaten them {n} running
     youWon  you won the day    theyWon  they did    youOut  you landed out and they made goal    theyOut  the other way round    hurt  you crashed
     passed  they went past you overall     overtaken  you went past them     close  next to each other overall
     compWon  you won the comp  compLost  they did     behind  neither, and they were in front of you     ahead  neither, and you were in front
     alps  the first evening of the Jungfrau Cup     season  you are champion   bet  offers one    betWon  you won it   betLost  they did */
  const LINES = {
    mara: {
      hello: ['Mara. I won this last year. And the year before. You’ll find it gets repetitive.'],
      alps: [
        'The Alps. I learned to fly here. The mountains remember me. They’re still a little afraid.',
        'Three days, big mountains, one of me. You do the numbers. Or ask Theo.'
      ],
      before: [
        'Good morning. I’ve already flown today’s task twice. In my head. I won both.',
        'You look nervous. That’s accurate.',
        'I’ll wave when I come back over you.',
        'Take the strong climbs and leave the rest. That’s the whole secret. You still won’t do it.',
        'Try to be in goal before they pack up the banner.'
      ],
      final: ['Seven days. Luck runs out by Tuesday. Then it’s just you and me.', 'The Final. I ironed my speed sleeves.'],
      lead: ['You’re leading the Tour. I assume it’s a printing error.', 'Enjoy the top of the page. I know that spot well. It’s drafty.'],
      champ: ['Champion. It suits you. I’ll want it back.'],
      down: [
        'That’s {n} comps in a row I’ve finished ahead of you. I stopped counting. Theo hasn’t.',
        '{n} in a row. You could try a different approach. Such as mine.'
      ],
      up: [
        '{n} in a row. I’ve started watching your tracklogs. Don’t let it go to your head.',
        'You’ve beaten me {n} times running. I’m not angry. I’m training.'
      ],
      youWon: [
        'You won the day. I checked the clocks. Annoyingly, they work.',
        'Good line today. I’ll be flying it tomorrow, faster.',
        'Hm. That was actually fast.'
      ],
      theyWon: [
        'You flew well today. I had time to watch, from goal.',
        'I took four climbs. How many did you take? No, don’t tell me.',
        'I’d explain how I won, but you’d have to keep up.'
      ],
      youOut: ['I saw your glider in that field. Nice field. Very far from goal.', 'Goal was the one with the people in it.'],
      theyOut: [
        'I landed out. Write it down, you may not see it again.',
        'I passed up a weak climb. Then there were no climbs. Fine. Lesson learned.'
      ],
      hurt: [
        'Are you in one piece? Good. Then I can say it: flare later.',
        'Get checked over. I don’t want to win against an empty launch.'
      ],
      passed: ['I’m past you overall. You’ll have seen me go by. Briefly.', 'That was your place in the standings. I’ve moved in.'],
      overtaken: [
        'You’re ahead of me overall. Interesting. It won’t last, but interesting.',
        'So you can glide. Now let’s see if you can sleep in front.'
      ],
      close: ['You and me, side by side in the standings. Don’t blink.', 'It’s that close? Then tomorrow I stop being polite.'],
      compWon: [
        'You won it, and you earned it. That’s the last nice thing I’ll say this season.',
        'First place. I’ve had the engraver on standby for years. Now I have to teach them your name.'
      ],
      compLost: [
        'And that’s how it’s done. Any questions? Bring a notebook next time.',
        'I left you a spot on the podium. You didn’t want it?'
      ],
      behind: ['Ahead of you again. I’d say close, but I respect you too much.', 'You were in my mirrors all week. If I had mirrors.'],
      ahead: [
        'You finished ahead of me. I’m going to go stare at a map for a while.',
        'Enjoy it. I have a long memory and a short temper.'
      ],
      season: ['Tour champion. Beat me again next season and I’ll believe it.'],
      bet: ['I don’t gamble. This isn’t gambling. ${bet} says I finish ahead of you.'],
      betWon: ['Here’s your money. Count it slowly. I want you to remember it.'],
      betLost: ['Thank you. I’ll put it toward more trophy shelf.']
    },
    jonas: {
      hello: ['Name’s Jonas. See that ridge? Been flyin’ it since before it was tall. Welcome to my living room.'],
      alps: [
        'Now THAT is a ridge. I may cry. Gimme a minute.',
        'Everything’s straight up over here. My neck hurts and there’s two days to go.'
      ],
      before: [
        'Ridge is workin’. I know, ’cause I asked it nicely.',
        'You go chase your bubbles out there. I’ll be on the ridge with my feet up.',
        'Mara’s got a computer for every cloud. I’ve got a knee that aches when it’s gonna be good.',
        'Had pancakes. You can’t beat a man full of pancakes.',
        'If you get lost, just look for the fella havin’ a nice time.'
      ],
      final: [
        'Seven days! I packed three shirts and a whole lotta confidence.',
        'The big one. My granddad would’ve watched this. Then told me to pull in.'
      ],
      lead: [
        'Top of the Tour, huh? Careful up there, the air’s thin and so’s the company.',
        'You’re leadin’ the whole thing. The mountain’s confused, and frankly so am I.'
      ],
      champ: ['Well, if it ain’t the champ. I kept your seat warm. It’s my seat.'],
      down: [
        'That’s {n} in a row, friend. At this point I’m basically raisin’ you.',
        '{n} straight. I’d go easy on you, but the ridge won’t let me.'
      ],
      up: ['{n} in a row you’ve whupped me. I blame the pancakes.', 'You’ve got my number, {n} times now. I’m changin’ my number.'],
      youWon: [
        'You won the day! Did the ridge tell you somethin’ it didn’t tell me? We’re gonna have words, me and that ridge.',
        'That was pretty flyin’. Don’t tell Mara I said pretty.',
        'Shoot. I was wavin’ at a hawk and you just went right by.'
      ],
      theyWon: [
        'Rode her end to end and never turned once. Turnin’s for folks who are lost.',
        'That’s my mountain sayin’ thank you.',
        'Won it with one hand. Other one was holdin’ a sandwich.'
      ],
      youOut: [
        'Saw you down in that field makin’ friends with the cows. They got opinions on your flare?',
        'You know the ridge goes ALL the way there, right? For free?'
      ],
      theyOut: [
        'Ran clean outta ridge. Nobody told me they stop.',
        'Landed by a fella’s barn. Nice fella. Lost me the day, but great lemonade.'
      ],
      hurt: [
        'Whoa, easy there. You all right? Mountain’ll still be here when you’re mended.',
        'I’ve bent more aluminum than that before breakfast. Dust off, friend.'
      ],
      passed: ['Scooch over, comin’ through. That’s my spot in the standings.', 'Just slid on by you. Didn’t even spill my coffee.'],
      overtaken: ['You went past me overall. I felt the breeze.', 'All right, all right. Go on ahead. I like havin’ somethin’ to chase.'],
      close: ['You and me are neck and neck. And I got a lotta neck.', 'This close? Somebody’s gonna have to turn less. Won’t be me.'],
      compWon: [
        'You won the whole shebang! I’ll carve your name on the ramp. Small. Near the bottom.',
        'Well, I’ll be. First place. Dinner’s on you.'
      ],
      compLost: [
        'Jonas takes it! Local boy, local ridge, local bragging for about a month.',
        'I’d like to thank the wind for hittin’ the mountain. Real team effort.'
      ],
      behind: ['Beat you by a nose. And you’ve seen my nose.', 'Good runnin’. I was in front, but good runnin’.'],
      ahead: [
        'You got me this time. I’m gonna go sit on my porch and be dramatic.',
        'Ahead of me, huh? I’ve been beat by worse. Not lately, though.'
      ],
      season: ['Tour champ. I’ll say it: you fly like you were born on a ridge. Highest thing I got.'],
      bet: [
        'Friendly wager? ${bet} says I finish ahead of ya. And I ain’t that friendly.',
        'I got ${bet} in my boot says this ridge likes me better.'
      ],
      betWon: ['Fair’s fair. Here. It’s a little warm, it was in my boot.'],
      betLost: ['Much obliged. That’s a lotta pancakes.']
    },
    lia: {
      hello: ['Lia! I either win or I walk home. You should see my calves.'],
      alps: [
        'Look at that glide! There’s NOTHING under it! I love it here.',
        'If I land out tomorrow it’s on a glacier. I brought better shoes.'
      ],
      before: [
        'Straight line. No detours. If there’s no lift I’ll complain on the way down.',
        'Theo told me the odds today. I told Theo to hold my coffee.',
        'Safe is just slow with better manners.',
        'I’ve got a great feeling about today! I also had one yesterday, from a cornfield.',
        'Race you. No, really. I’m already racing you.'
      ],
      final: [
        'Seven days, so seven chances to do something stupid. I only need three to work.',
        'The Final! I bought two sandwiches. One’s for the field I’ll land in.'
      ],
      lead: [
        'You’re leading?! Do something reckless, please, you’re making me look bad.',
        'Top of the Tour! Bet you can’t sit still up there. I couldn’t.'
      ],
      champ: ['Hey, champ! Defending is boring. Attack or I’ll do it for you.'],
      down: [
        '{n} in a row! Do you want tips? Tip one: stop turning so much.',
        '{n} straight over you. I’m not even landing out anymore, it’s weird.'
      ],
      up: [
        'You’ve beaten me {n} times running. My plan is to go lower and faster. That’s always my plan.',
        '{n} in a row for you. Statistically I’m about to explode. In a good way.'
      ],
      youWon: [
        'YOU won the day? On that line? I love it. I hate it. Do it again tomorrow.',
        'Okay, that was brave. That was MY kind of brave. Get your own.',
        'You went where I was going to go! I just hit a field first.'
      ],
      theyWon: [
        'Ha! I was at 200 feet and I thought, this is either terrible or legendary. LEGENDARY.',
        'Won it! Did you see how low I was? The squirrels waved.',
        'No plan. No turns. No regrets.'
      ],
      youOut: ['You landed out! Welcome to the club. We have grass stains.', 'Ooh, a walk home. Left foot, right foot, you’ll get it.'],
      theyOut: ['So I’m in a field. It’s a great field. I almost won!', 'Two more thermals and I’d have been a genius.'],
      hurt: [
        'Ow, ow, ow. I felt that from here. You okay? Good. Tell me it was at least fast.',
        'Hey. Wings mend and so do you. Then come back and lose to me properly.'
      ],
      passed: [
        'Zoom! That was me, going past you in the standings.',
        'I’m ahead of you now. Don’t get used to it, I’ll probably crash into a hay bale tomorrow.'
      ],
      overtaken: [
        'You passed me? Fine. Now I’ve got nothing to lose. You should be worried.',
        'Go ahead, sit in front. I fly better angry.'
      ],
      close: [
        'We’re basically tied! One of us has to do something ridiculous. I volunteer.',
        'This close, and there are still days left? I’m not going to sleep.'
      ],
      compWon: [
        'You won! I’d have bet on you. I did not. I bet on me. I always bet on me.',
        'First place! Quick, celebrate like I would. Louder. LOUDER.'
      ],
      compLost: [
        'I WON! No landing out! Somebody write a song!',
        'Champion of the comp, baby! Theo said I had a nine percent chance. I heard “nine”.'
      ],
      behind: [
        'Ahead of you, and I landed in one piece. Best comp ever.',
        'I took every stupid chance and still beat you. Think about that.'
      ],
      ahead: ['You beat me by staying out of fields. That’s cheating, somehow.', 'Fine. You were ahead. But who had more FUN?'],
      season: ['Tour champion! I’m so jealous I could thermal on it.'],
      bet: [
        '${bet} says I beat you this comp. Don’t look at Theo, he’s still doing the math.',
        'Let’s make it interesting. ${bet}. You, me, and whoever stays out of the cornfield.',
        'You’ve got ${bet} and I’ve got a hunch. Swap?'
      ],
      betWon: [
        'Ugh. Take it. Buy something fast with it.',
        'Here’s your money. Double or nothing next time? I’m kidding. I’m not kidding.'
      ],
      betLost: ['Pay up! I’m going to spend it on something irresponsible.', 'Thank you for your donation to my retrieve driver.']
    },
    theo: {
      hello: ['Theo. A pleasure. I’ve prepared a short file on you. Would you like the summary or the errors?'],
      alps: [
        'I have worked out the valley winds hour by hour. I also found a very good bakery.',
        'Four thousand meters of mountain, and Lia will still try to go through the middle of it.'
      ],
      before: [
        'I’ll be starting late today. Eleven minutes, precisely. You may want to as well. You won’t.',
        'My forecast has a margin of error. My landings don’t.',
        'Lia calls it boring. I call it goal.',
        'You turned left in 71 percent of your climbs last comp. I thought somebody should tell you.',
        'I brought a spare of everything. Including patience.'
      ],
      final: [
        'Seven days is a proper sample size. I’ve been looking forward to this.',
        'The Final rewards consistency. I’ve underlined that sentence twice.'
      ],
      lead: [
        'You lead the Tour. I’ve checked the sums three times. They persist.',
        'First in the standings. Historically, that’s when people start making mistakes.'
      ],
      champ: ['Congratulations on last season. I’ve calculated your odds of repeating it. I’ll keep them to myself.'],
      down: [
        '{n} consecutive comps ahead of you. At this point it’s a trend line.',
        'That makes {n} in a row. I made you a graph. It only goes one way.'
      ],
      up: [
        'You’ve finished ahead of me {n} times running. I’m revising the model.',
        '{n} in a row. Either I’m wrong or you’re improving. Both are upsetting.'
      ],
      youWon: [
        'You won the day. I had you fourth. I’ll be speaking to my spreadsheet.',
        'Efficient flying. I found only six things to correct.',
        'Well flown. That’s not a compliment, it’s a measurement.'
      ],
      theyWon: [
        'I won by waiting. You may use that, free of charge.',
        'I topped out every climb. All of them. It’s rather simple if you don’t get excited.',
        'Slow is smooth, and smooth is, apparently, first.'
      ],
      youOut: [
        'You lost eleven minutes in weak climbs, and then you ran out of sky. I made you a chart.',
        'You left your last climb 400 feet early. I only mention it because of the field you’re standing in.'
      ],
      theyOut: [
        'I landed out. There was a 3 percent chance of that. I’d like to meet the 3 percent.',
        'An outlier. We shall not speak of it.'
      ],
      hurt: [
        'Are you hurt? Sit down. I have a first aid kit. I have two, actually.',
        'Please rest properly. I’ve printed the recovery schedule.'
      ],
      passed: [
        'I’ve moved ahead of you overall. Slowly. You could have watched the whole thing.',
        'The standings have corrected themselves.'
      ],
      overtaken: [
        'You’re past me overall. I had allowed for that. In the footnotes.',
        'I see you’ve gone ahead. I’ll be here, not panicking.'
      ],
      close: [
        'The gap between us is within the margin of error. I find that very exciting. This is my excited face.',
        'We’re nearly level. I’d suggest you take a risk. Please.'
      ],
      compWon: [
        'A well-earned win. I’ve updated your file. It has a gold tab now.',
        'First place. I’ve shaken my head for some time and must now shake your hand.'
      ],
      compLost: ['I won the comp without once raising my pulse. I have the data.', 'Victory. I’ll be celebrating with an early night.'],
      behind: [
        'I finished ahead of you. The difference was, in total, nine impatient decisions. I’ve numbered them.',
        'A solid effort. I particularly liked the parts where you waited.'
      ],
      ahead: [
        'You finished ahead of me. I’d congratulate you, but I’m still looking for the error.',
        'Ahead of me. Hm. I’ll need a bigger file.'
      ],
      season: ['Tour champion. It’s statistically significant. Congratulations.'],
      bet: ['I don’t normally bet. But ${bet} on finishing ahead of you isn’t a bet, it’s a transfer.'],
      betWon: ['Your winnings. I’ve deducted nothing. I did consider it.'],
      betLost: ['Thank you. I’ll file it under “expected income”.']
    },
    nina: {
      hello: ['Hi! I’m Nina. I follow people. You climb well, so I’m going to be right behind you. All season. Isn’t that nice?'],
      alps: [
        'I don’t know this place at all, so I’ll just go wherever you go. Hi!',
        'They have cable cars here! You can follow someone up the mountain, too.'
      ],
      before: [
        'Which way are you going today? No reason. Which way, though?',
        'I slept great. No plan to worry about. You’re the plan!',
        'If you find a good one, circle nice and wide. I like some room.',
        'I brought you a granola bar. Keep your strength up. We’re counting on you.',
        'Oskar offered to let me follow him. We both had a good laugh. I laughed longer.'
      ],
      final: [
        'Seven whole days together! I already know your favorite turn direction.',
        'The Final! Fly your best, please. I need you to fly your best.'
      ],
      lead: [
        'You’re leading the Tour! I knew I picked the right one to follow.',
        'You’re first! Then if I stay right behind you, I’m second. I love math.'
      ],
      champ: ['It’s the champion! Do I get a little bit of the trophy? I was there for all of it.'],
      down: [
        '{n} in a row ahead of you, and I got every one of those climbs from you. We make a great team!',
        'That’s {n} times now! Thank you, thank you, thank you.'
      ],
      up: [
        '{n} in a row you’ve lost me on the last glide. Rude. Impressive, but rude.',
        'You’ve been ahead {n} times running. I should follow closer.'
      ],
      youWon: [
        'You won the day! I saw it. From about sixty feet behind.',
        'We won! Well, you won. But I was in the picture.',
        'That last climb was gorgeous. Thanks for holding the door.'
      ],
      theyWon: [
        'I won?! I just followed everyone until there was nobody left in front!',
        'You marked every climb and I left each one a tiny bit sooner. Sorry! Not very sorry!'
      ],
      youOut: [
        'You went down and I had to pick someone else. It wasn’t the same.',
        'I was following you, then you were getting low, and I thought, no thank you.'
      ],
      theyOut: [
        'I followed the wrong person into the wrong field. We’re not going to discuss who. It was Oskar.',
        'I had to find my own thermal. It didn’t go well.'
      ],
      hurt: [
        'Oh no! Are you all right? I didn’t follow you there. That’s the one place I didn’t.',
        'Rest up. I’ll be lost without you. I mean that navigationally.'
      ],
      passed: [
        'I’m ahead of you! This feels wrong. Can you go first, please?',
        'Oops, I went past you in the standings. I can’t see where I’m going up here.'
      ],
      overtaken: ['Oh good, you’re in front again. I can relax.', 'You passed me! Perfect. Now I can see you.'],
      close: [
        'We’re right next to each other! In the air, in the standings, everywhere!',
        'It’s so close! Whatever you do tomorrow, I’m going to do it too.'
      ],
      compWon: ['You won! I’ve never been so close to first place in my life. About two wingspans.', 'I followed a WINNER!'],
      compLost: [
        'I won the comp! I’d like to thank everybody who found a thermal this week.',
        'First place! Turns out if you follow everybody, you end up everywhere!'
      ],
      behind: [
        'Thanks for finding that thermal. And the one before it. And, well, all of them.',
        'I finished ahead of you by ONE thermal. Yours.'
      ],
      ahead: [
        'You got away from me at the end! What did you do? Tell me exactly. Slowly.',
        'You were ahead, I was behind. The natural order.'
      ],
      season: ['Tour champion! I’m going to tell everyone I taught you to be followed.'],
      bet: ['A little bet? ${bet} says I finish ahead. I’ll be able to see the whole thing.'],
      betWon: ['Here you go! I followed the rules, too.'],
      betLost: ['Yay! I’ll buy us both granola bars.']
    },
    oskar: {
      hello: ['Oskar. If I seem slow, it’s the glider. If I seem loud, it’s the wind. If I seem great, that’s me.'],
      alps: [
        'The altitude is terrible for my gliding. And for my knee. And the cheese was too good.',
        'In case I lose: jet lag. I’m only saying it now to save time later.'
      ],
      before: [
        'I should warn you, I’m at about eighty percent today. The pillow. Don’t ask.',
        'My vario’s been lying to me. When it’s honest I’m unbeatable.',
        'If I win today it’s talent. If I don’t, look at the wind, just look at it.',
        'New battens. If they’re wrong, I’ll know by noon, and so will everybody.',
        'I’m going to go fast. Whether I also go up is between me and the sky.'
      ],
      final: [
        'Seven days. My back only does five. We’ll see who blinks, me or my back.',
        'The Final. They always hold it in the wrong weather.'
      ],
      lead: [
        'Leading the Tour, eh? Nice glider. That’s what that is. Nice glider.',
        'First! With those conditions? With YOUR launch position? Must be nice.'
      ],
      champ: ['Champion. Sure. I was ill for part of that season. The middle and both ends.'],
      down: ['{n} in a row over you. No excuses needed! I hardly know what to say.', 'That’s {n}. Funny, my glider’s working fine.'],
      up: [
        'You’ve been ahead {n} times running, and each time something was in my eye.',
        '{n} in a row. I’m not saying it’s the battens. I’m saying look at the battens.'
      ],
      youWon: [
        'You won. In that air? I had completely different air.',
        'Good for you. I’d have been right there, but my zipper was open. Very draggy.',
        'I’d have won, but my glider was tired.'
      ],
      theyWon: [
        'THAT’S what happens when nothing’s broken! Did everybody see? Who saw?',
        'Finally, fair conditions.',
        'I won. The wind was perfect, the glider was perfect, and I’ll take the credit.'
      ],
      youOut: [
        'Landed out? Battens. It’s always the battens. Mine are fine, by the way.',
        'Ah, the field. I know that field. Good field. I had an excuse, though. What’s yours?'
      ],
      theyOut: [
        'The thermal was there when I looked. Then I got there and somebody’d used it.',
        'I landed early on purpose. To check the grass.'
      ],
      hurt: [
        'Ooh. That one wasn’t the glider. Well, now it is. You all right?',
        'Take the time you need. I once sat out a week with a stiff neck. Two weeks. A month.'
      ],
      passed: [
        'I’ve gone past you overall. Please note there was no tailwind.',
        'Ahead of you! I’d like it recorded with the time and the temperature.'
      ],
      overtaken: ['You’re past me? Protest. I don’t know what about yet. Protest.', 'Sure, go past. I was adjusting something.'],
      close: ['We’re this close, and I’ve had a headwind all week. Work it out.', 'Side by side, eh? Only one of us has a cold.'],
      compWon: [
        'First place. Congratulations. Did you know the sun was in my eyes for five hours?',
        'You won. I’m happy for you. This is allergies.'
      ],
      compLost: ['I WON. No excuses. I had eleven ready, too.', 'First! Let the record show the glider was AVERAGE.'],
      behind: ['Ahead of you, with this glider! Imagine if it weren’t so tired.', 'I beat you with a cold. Think it over.'],
      ahead: ['You were ahead. My lunch was bad. The two are connected.', 'Congratulations. I’ll be filing a complaint about the clouds.'],
      season: ['Tour champion. Well flown. There, I said it, and nothing was wrong with my voice.'],
      bet: [
        '${bet} says I finish ahead of you. If the wind’s fair. And my knee. Just take the bet.',
        'I’m feeling healthy. That’s rare. ${bet}, quick, before it passes.'
      ],
      betWon: ['Here. I want it noted that my wallet was also not feeling well.'],
      betLost: ['HA! Paid in full. I’m buying battens.']
    }
  };
  /* Two of them, about each other. `first` finished the day in front of `second`: [first, second, what the first says, what the second says] */
  const BANTER = [
    ['mara', 'lia', 'Lia, luck isn’t a plan.', 'It’s not luck if I do it on purpose!'],
    ['lia', 'mara', 'Beat you, Mara! Straight line!', 'A stopped clock, Lia. Twice a day.'],
    ['jonas', 'mara', 'What’d your computer say about that one, Mara?', 'It said “sandwich”, Jonas. I didn’t believe it either.'],
    ['mara', 'jonas', 'Your ridge ended, Jonas. The race didn’t.', 'She’s a fine ridge. She just don’t like to be rushed.'],
    ['theo', 'lia', 'Lia, the odds of that glide working were nine percent.', 'So you’re saying it was POSSIBLE.'],
    ['lia', 'theo', 'Hey, Theo! What’s it like back there with the statistics?', 'Dry, warm, and near a road, thank you.'],
    ['nina', 'oskar', 'Oskar, I tried following you today. You went down.', 'I was showing you the scenery.'],
    ['oskar', 'nina', 'Nina! Behind me for once! Did you enjoy the view?', 'There was a lot of flapping. Is that on purpose?'],
    ['theo', 'oskar', 'Oskar, I reviewed your battens. They’re fine.', 'That’s exactly what a bad batten would want you to think.'],
    ['nina', 'mara', 'Thanks for the climbs, Mara!', 'I’m going to start circling the other way halfway through.']
  ];

  /* ---------- Who says what ---------- */
  const key = NAME => NAME.toLowerCase();
  const fill = (text, v) => text.replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? '' : v[k]));
  const REMEMBER = 120; // lines
  // A line of `who` for the moment: one not said yet, else the one said longest ago. s: the save, to be written
  function say(s, NAME, when, v = {}) {
    const { said } = T.of(s).told,
      all = LINES[key(NAME)][when],
      ids = all.map((_, i) => `${key(NAME)}.${when}.${i}`),
      fresh = ids.filter(id => !said.includes(id)),
      id = fresh.length
        ? fresh[Math.floor(Math.random() * fresh.length)]
        : ids.reduce((a, b) => (said.lastIndexOf(b) < said.lastIndexOf(a) ? b : a));
    const old = said.indexOf(id);
    if (old >= 0) said.splice(old, 1);
    said.push(id);
    if (said.length > REMEMBER) said.shift();
    T.of(s).told.last = NAME;
    return { who: key(NAME), text: fill(all[+id.split('.')[2]], v) };
  }
  // The first of a list of [NAME, when, values] that is not by who spoke last (one that must be said has true as its fourth)
  const pick = (s, list) => list.find(q => q[3] || q[0] !== T.of(s).told.last) || list[0];
  const shuffled = list =>
    list
      .map(q => [Math.random(), q])
      .sort((a, b) => a[0] - b[0])
      .map(q => q[1]);

  /* The one line on the page of a comp's first morning, { who, text, bet (what they offer, or missing) }, or null. The most telling of what fits; the days
     after it say nothing, because the evening before had its say */
  function before() {
    const e = T.event(),
      C = SW.career;
    if (!e || SW.comp.day > 0 || T.look().told.day === C.look().day) return null;
    return C.edit(s => {
      const t = T.of(s),
        cls = e.kind,
        out = SW.comp.out(),
        { stop } = e.tour;
      t.told.day = s.day;
      const offer = T.offer(s); // (nobody bets with a stranger)
      if (offer) return { ...say(s, offer.who, 'bet', { bet: offer.stake }), bet: offer };
      const here = shuffled(T.STARS.filter(n => !out.includes(n))),
        met = here.filter(n => t.told.met[n]),
        fresh = T.STARS.find(n => here.includes(n) && !t.told.met[n]),
        run = n => (t.vs[n] || { run: 0 }).run,
        any = met.includes(t.rival) ? t.rival : met[0],
        long = met.filter(n => Math.abs(run(n)) >= 3).sort((a, b) => Math.abs(run(b)) - Math.abs(run(a)))[0],
        list = [];
      if (any) {
        if (stop === 0 && t.past[0] && t.past[0].cls === cls && t.past[0].champ === 'YOU') list.push([any, 'champ', {}]);
        if (stop === T.STOPS.length - 1) list.push([any, 'final', {}]);
      }
      if (fresh) list.push([fresh, 'hello', {}, true]);
      if (long) list.push([long, run(long) > 0 ? 'up' : 'down', { n: Math.abs(run(long)) }]);
      if (any && stop > 0 && T.table(s, cls)[0].you) list.push([any, 'lead', {}]);
      list.push(...met.map(n => [n, 'before', {}]));
      if (!list.length) return null;
      const page = say(s, ...(list[0][1] === 'hello' ? list[0] : pick(s, list)));
      t.told.met[page.who.toUpperCase()] = 1;
      return page;
    });
  }

  /* ---------- When after a day ---------- */
  function afterDay(flew) {
    const e = T.event();
    if (!e || !SW.comp.days.length) return [];
    const days = SW.comp.days,
      // (the days you must miss are already written down after it)
      at = flew ? days.map(d => d.rows.some(r => r.name === 'YOU' && !r.sat)).lastIndexOf(true) : days.length - 1,
      rows = days[Math.max(0, at)].rows.slice().sort((a, b) => b.pts - a.pts),
      sums = upTo => {
        const m = {};
        for (const d of days.slice(0, upTo)) for (const r of d.rows) m[r.name] = (m[r.name] || 0) + r.pts;
        return m;
      },
      was = sums(at),
      now = sums(at + 1),
      order = Object.keys(now).sort((a, b) => now[b] - now[a]),
      made = n => /GOAL/.test((rows.find(r => r.name === n) || {}).status || ''),
      flying = n => rows.some(r => r.name === n && !r.sat),
      stars = shuffled(T.STARS.filter(flying));
    const gone = at > 0 ? stars.filter(n => was[n] < was.YOU && now[n] > now.YOU) : [],
      past = at > 0 ? stars.filter(n => was[n] > was.YOU && now[n] < now.YOU) : [];
    if (gone.length + past.length) T.passed([...gone, ...past]);
    const last = SW.comp.over(); // (the comp itself has more to say then)
    return SW.career.edit(s => {
      const t = T.of(s),
        rivalFirst = list => [...list].sort((a, b) => (b === t.rival) - (a === t.rival)),
        list = [],
        add = (names, when) => rivalFirst(names).forEach(n => list.push([n, when, {}]));
      if (flew && flew.hurt) add(stars, 'hurt');
      else {
        if (rows[0].name === 'YOU') add(stars, 'youWon');
        if (stars.includes(rows[0].name)) list.push([rows[0].name, 'theyWon', {}]);
        add(gone, 'passed');
        add(past, 'overtaken');
        if (flew && !flew.goal) add(stars.filter(made), 'youOut');
        if (flew && flew.goal)
          add(
            stars.filter(n => !made(n)),
            'theyOut'
          );
        const i = order.indexOf('YOU');
        add(
          [order[i - 1], order[i + 1]].filter(n => stars.includes(n)),
          'close'
        );
      }
      if (!list.length) return [];
      const pages = [say(s, ...pick(s, list))];
      if (!last && (!flew || !flew.hurt) && Math.random() < 0.25) {
        const place = n => rows.findIndex(r => r.name === key(n).toUpperCase()),
          met = n => t.told.met[n.toUpperCase()],
          said = t.told.banter || (t.told.banter = []), // (each of them once)
          two = shuffled(BANTER).find(([a, b]) => met(a) && met(b) && place(a) >= 0 && place(b) > place(a) && !said.includes(a + b));
        if (two) {
          said.push(two[0] + two[1]);
          pages.splice(0, 1, { who: two[0], text: `${two[2]} (${SW.talk.PEOPLE[two[1]].name}: \u201c${two[3]}\u201d)` });
        }
      }
      // (they have met you now, whoever spoke)
      for (const p of pages) t.told.met[p.who.toUpperCase()] = 1;
      return pages;
    });
  }

  function afterComp(r, totals) {
    if (!r) return [];
    return SW.career.edit(s => {
      const t = T.of(s),
        at = totals.findIndex(q => q.you),
        star = T.STARS.includes(totals[0].name) && totals[0].name,
        name = t.rival || shuffled(T.STARS)[0];
      // (one line, the most telling)
      const page =
        r.season && r.season.place === 1
          ? say(s, 'MARA', 'season')
          : r.bet
            ? say(s, r.bet.who, r.bet.won ? 'betWon' : 'betLost')
            : star
              ? say(s, star, 'compLost')
              : at === 0
                ? say(s, name, 'compWon')
                : say(s, name, totals.findIndex(q => q.name === name) < at ? 'behind' : 'ahead');
      t.told.met[page.who.toUpperCase()] = 1;
      return [page];
    });
  }
  /* ---------- In the Alps (the Jungfrau Cup, modes/career-alps.js) ---------- */
  // The evening of each of its days but the last. cup: as it stands
  function cupEvening(cup) {
    if (!T.on() || !cup.stars || cup.over) return [];
    const big = rows => rows.map(r => ({ ...r, name: r.name.toUpperCase() }));
    if (cup.days.length === 1) return SW.career.edit(s => [say(s, T.of(s).rival || shuffled(T.STARS)[0], 'alps')]);
    const rows = big(cup.days[cup.days.length - 1].rows),
      made = r => r.what.startsWith('goal'),
      mine = rows.find(r => r.you),
      stars = shuffled(rows.filter(r => T.STARS.includes(r.name)));
    return SW.career.edit(s => {
      const list = [];
      if (rows[0].you) list.push(...stars.map(r => [r.name, 'youWon', {}]));
      else if (T.STARS.includes(rows[0].name) && rows[0].name !== 'JONAS') list.push([rows[0].name, 'theyWon', {}]); // (his are about his own ridge)
      if (mine.what !== 'did not fly')
        list.push(...stars.filter(r => made(r) !== made(mine)).map(r => [r.name, made(r) ? 'youOut' : 'theyOut', {}]));
      return list.length ? [say(s, ...pick(s, list))] : [];
    });
  }
  SW.rivalWords = { LINES, BANTER, before, afterDay, afterComp, cupEvening };
})();
