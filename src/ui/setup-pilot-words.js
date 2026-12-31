/* What the other pilots at the set-up area say (src/ui/setup-pilots.js): ten people, each with a way of talking and things on their mind. The first six are the
   stars of the Tour (ui/rival-words.js) and are the same people here; the other four never get that far.

     SW.setupPilotWords[NAME] = {
       trait                 under their name on the card
       hello                 the first time you meet them
       chat     [...]        what is on their mind, one each time you talk to them
       rig      [...]        instead of that while they set up their glider
       flown                 after a flight today: {mins} "12 minutes"
       wind     { tow, back, blown, calm, cross, punchy, good }   the wind at launch now: {wind} "9 mph", {side} "left" or "right"
       sky      { grey, grown, glass, both, thermal, ridge, early, none }   the lift now: {where} "about half a mile out to the left"
       plan     { tow, week, done, watch, now, later, again }   what they do next: {time} "1:30 PM"
     }
   Which of them is said comes from the day under way (setup-pilots.js air(), plan()): a line may joke, but it has to stay true for its kind.
     tow: the wind is from the north and people are towed up. back: from behind. blown: too strong or too far across to launch. both: a thermal and the ridge.
     grey: overdeveloped, no lift. grown: the clouds get too big. early: before noon, nothing yet.
   One page has their chat, the next wind + sky + plan together, so keep those under some 75 characters each. They joke about flying and nothing else.
   Used by: ui/setup-pilots.js. Test: npm run setup-pilots (every line of everybody is there). */
'use strict';
SW.setupPilotWords = {
  MARA: {
    trait: 'The one to beat',
    hello: 'Mara. You’re standing where I usually think. It’s fine. Stay.',
    chat: [
      'I walk the ramp every morning before anybody’s up. It’s the only launch where nobody asks me for advice.',
      'Jonas says the mountain talks to him. I checked. It’s the drinks machine by the office.',
      'People ask how I win. I leave weak climbs early. Then they nod, and go circle in a weak climb.',
      'I sewed that patch on my harness myself. It’s crooked. I think about it at every launch.',
      'Oskar once blamed a loss on his left shoe. I asked about the right one. He’d thought about that, too.'
    ],
    rig: [
      'Eleven battens a side. I count them out loud. The day I don’t is the day there are ten.',
      'I set up slowly. It’s the last slow thing I do all day.'
    ],
    flown: 'I had {mins}. Two of my turns were good. I’ll be working on the others.',
    wind: {
      tow: 'North wind. The hill’s closed. Pretend you’re not disappointed.',
      back: '{wind} over the back. Anyone who runs into that has my sympathy.',
      blown: '{wind}, and not in a way I’d launch. I’ve got nothing to prove at the ramp.',
      calm: 'No wind at all. So run. People forget the running.',
      cross: '{wind} across from the {side}. Keep that wing down and mean it.',
      punchy: '{wind} and punchy. Pick your moment. Don’t let it pick you.',
      good: '{wind}, straight in. Even Oskar would struggle to blame that.'
    },
    sky: {
      grey: 'The sky’s shut. No sun, no climbs.',
      grown: 'Those clouds are growing up too fast. I’d keep well clear.',
      glass: 'It’s glassed off. Smooth all along the ridge. Enjoy it, I won’t tell anyone.',
      both: 'One climb {where}, and the ridge works. There are no excuses today.',
      thermal: 'There’s a climb {where}. I’d be in it already.',
      ridge: 'The ridge holds. Stay close to the cliff and be patient.',
      early: 'Nothing’s climbing yet. Drink some water.',
      none: 'I see nothing going up. I’ve been looking.'
    },
    plan: {
      tow: 'I’ll sharpen my pencils.',
      week: 'You go, we all go. I’ll be behind you. Briefly.',
      done: 'I’m done for today. I like to stop while it’s right.',
      watch: 'I’m not flying today. Rest is training. That’s what I tell myself.',
      now: 'I go as soon as it’s right. Not before, not after.',
      later: 'I launch at {time}. You can set your watch by it.',
      again: 'I go again at {time}. The first one annoyed me.'
    }
  },
  JONAS: {
    trait: 'King of the ridge',
    hello: 'Jonas. Pull up some grass. Best seat in the county and nobody’s chargin’ for it yet.',
    chat: [
      'My granddad thought we were all nuts up here. Came to watch every Sunday, mind you. Brought his own chair.',
      'There’s a hawk by the north point, I call him Dennis. Dennis has never once waited for me.',
      'Got a thermos of coffee so old it’s got opinions. Want some? No? Smart.',
      'Theo tried to explain glide ratios to me. I told him mine: I go till I’m hungry.',
      'I had pancakes with Rafe this mornin’. That boy puts hot sauce on ’em. I ain’t slept right since.'
    ],
    rig: [
      'Don’t rush a set-up. She’s like a mule: go round her slow and talk nice.',
      'Lost a batten in this grass in the spring. If you step on it, it’s mine.'
    ],
    flown: 'Had me {mins} up there. Dennis was out too. We nodded.',
    wind: {
      tow: 'Wind’s from the north. Mountain’s facin’ the wrong way, and she won’t turn round, I asked.',
      back: '{wind} down the back of my neck. Wrong side of a fella to blow on.',
      blown: '{wind} and ornery. Even my hat’s stayin’ down today.',
      calm: 'Ain’t enough wind to bother a dandelion.',
      cross: '{wind}, sneakin’ in from the {side}. Keep an eye on that wing.',
      punchy: '{wind} and she’s got elbows. Wait for a nice one.',
      good: '{wind} straight up the hill. That’s her sayin’ good mornin’.'
    },
    sky: {
      grey: 'Sun’s gone in and took the lift with it.',
      grown: 'Them clouds are gettin’ too big for their britches. I’d stay out from under.',
      glass: 'And she’s glassed off! Smooth as butter, whole ridge. This is what I live for.',
      both: 'Ridge is workin’, and there’s a bubble {where} if you like goin’ round and round.',
      thermal: 'Lia’d tell you there’s a good one {where}. She’d be right, this once.',
      ridge: 'Ridge is workin’. Cozy up to the cliff and put your feet up.',
      early: 'Mountain ain’t awake yet. Me neither.',
      none: 'Nothin’ goin’ up but my blood pressure.'
    },
    plan: {
      tow: 'So I’m gonna sit right here and judge folks’ landings.',
      week: 'When you go, I go. Holler if you see Dennis.',
      done: 'I’m done. Got a porch to sit on.',
      watch: 'Not flyin’ today. My knee said no, and it’s the boss.',
      now: 'I’m next, soon as she smiles at me.',
      later: 'I’m goin’ round {time}. Ridge time. Could be five minutes either way.',
      again: 'I’m goin’ again round {time}. Forgot somethin’ up there. The view.'
    }
  },
  LIA: {
    trait: 'All or nothing',
    hello: 'Lia! Quick, tell me something reckless you did this week. I’ll go after you.',
    chat: [
      'I landed at a wedding once. An actual wedding. I was in two of the photos. Best cake of my life.',
      'My retrieve driver has a loyalty card for me. The tenth cornfield is free.',
      'I raced Nina down to the car park. On foot. In harnesses. We both lost.',
      'Mara says I should have a plan B. I do have one! It’s plan A, but lower.',
      'I’ve got a dollar that says you can’t stand still for one minute. See? You blinked. Pay up.'
    ],
    rig: [
      'My record for setting up is eleven minutes. My record for finding what I forgot is forty.',
      'Talk to me while I do this or I’ll skip a step. Joke! Mostly. Watch me do the nose wires.'
    ],
    flown: 'I had {mins}! I went left where everybody goes right. Now I know why they go right!',
    wind: {
      tow: 'North wind! No ramp today. It’s the tug or nothing, and I hate nothing.',
      back: '{wind} from BEHIND. Even I’m not that keen.',
      blown: '{wind} and nasty. I bet on a lot of things. Not on that.',
      calm: 'Zero wind. You’ll have to sprint. I love sprinting!',
      cross: '{wind} from the {side}. Spicy! Keep the wing down.',
      punchy: '{wind} and punchy. It’s like the hill’s had too much coffee.',
      good: '{wind} right in your face. What are you still doing here?'
    },
    sky: {
      grey: 'And the sun’s gone. Ugh. I can’t gamble on nothing.',
      grown: 'See those huge clouds? I leave those alone. Yes, me. That’s how bad they are.',
      glass: 'It’s glassed off, you can’t even lose! It’s almost boring. Go!',
      both: 'There’s a big one {where} AND the ridge works. It’s like cheating.',
      thermal: 'There’s one {where}. Go straight at it, don’t look down.',
      ridge: 'The ridge works. It’s Jonas’s thing, but I won’t tell if you won’t.',
      early: 'No lift yet. Waiting is the only part of this sport I’m bad at.',
      none: 'I can’t find any lift to bet on. That never stopped me before.'
    },
    plan: {
      tow: 'I’ll be here, bothering people.',
      week: 'You’re first and I’m right behind you. Run faster than that.',
      done: 'I’m done for today. My legs have filed a complaint.',
      watch: 'I’m grounded today. By me! I’m being sensible. It’s awful.',
      now: 'I’m going the second it lets me. Move!',
      later: 'I’m off at {time}. If I’m not back by dark, check the cornfields.',
      again: 'I go again at {time}. Double or nothing.'
    }
  },
  THEO: {
    trait: 'Runs the numbers',
    hello: 'Theo. Good to meet you. You arrived with your left foot first. I’m only noting it.',
    chat: [
      'I log every launch. Did you know that 71 percent of bad ones begin with the words “watch this”?',
      'Jonas forecasts with his knee. I kept score for a year. The knee is ahead of the weather service.',
      'I once took a slide rule on a flight. I dropped it. It had a glide of about one to one.',
      'I estimate that Lia has walked farther than she has flown. She asked me for a certificate.',
      'I’ve timed the coffee machine in the office. If you go now, you’ll be second in line.'
    ],
    rig: [
      'Step fourteen of thirty-one. Please don’t say any numbers out loud.',
      'I check everything twice. Then once more, in case I miscounted the checks.'
    ],
    flown: 'I logged {mins}. I had forecast one more. I’ll be speaking to the forecast.',
    wind: {
      tow: 'Wind from the north. The chance of a hill launch is zero. I rounded up.',
      back: '{wind} from behind. The correct run for that is toward the car.',
      blown: '{wind}. That is outside my limits, and mine are written down.',
      calm: 'Practically no wind. Add several brisk steps to your run.',
      cross: '{wind} from the {side}. Lower that wing slightly. Slightly, not Lia-slightly.',
      punchy: '{wind}, with gusts. I count two cycles, then go in the third.',
      good: '{wind}, straight in. I have no remarks. That’s rare.'
    },
    sky: {
      grey: 'The sun is gone and so is the lift. The correlation is excellent.',
      grown: 'Those clouds have passed the size I’m comfortable with. I’d keep my distance.',
      glass: 'The glass-off is on. Lift along the entire ridge, and hardly a bump. Remarkable.',
      both: 'There’s a climb {where}, and the ridge works as a reserve. Very tidy.',
      thermal: 'I have a climb {where}. I’d go there first.',
      ridge: 'Ridge lift only. Stay near the cliff and the sums work out.',
      early: 'No climbs yet. The ground needs more sun first.',
      none: 'I’m measuring a great deal of nothing going up.'
    },
    plan: {
      tow: 'I’ll use the time to clean my spreadsheet.',
      week: 'We follow you, five seconds apart. Kindly don’t be late.',
      done: 'I’m finished for today. The numbers are in.',
      watch: 'I’m observing today. Somebody has to write it down.',
      now: 'I go in the next good cycle. I have a list, and it’s complete.',
      later: 'I launch at {time}, give or take what the wind thinks of it.',
      again: 'My second launch is at {time}. One flight is not a sample.'
    }
  },
  NINA: {
    trait: 'Your shadow',
    hello: 'Nina. We’ve met. Well, I’ve met you. I was right behind you.',
    chat: [
      'You always look at the windsock twice. I do that now too. It’s good.',
      'I follow people because it works. Last year I followed Mara to goal. Then to the restaurant. She noticed at the restaurant.',
      'I know everyone’s coffee order. Nobody’s ever told me one. Is that strange?',
      'Lia went left, so I went left. We shared a cornfield. She’s a very good field-picker.',
      'If you ever feel like you’re being watched up there, that’s me. Wave!'
    ],
    rig: [
      'I set mine up the way you do yours. I moved one thing. You’ll never guess which.',
      'Paula taught me to do the tips last. Or I watched her do it. From over there.'
    ],
    flown: 'I had {mins}. I followed a hawk the whole way. It got annoyed.',
    wind: {
      tow: 'It’s a north wind. Nobody’s going off the hill, so there’s nobody to follow.',
      back: '{wind} from behind. I like being behind, but not like that.',
      blown: '{wind}. Nobody’s launching in that, and I’m with nobody.',
      calm: 'There’s no wind. Mara takes three extra steps on days like this. I counted.',
      cross: '{wind} from the {side}. Watch what the others do with that wing. I did.',
      punchy: '{wind}, a bit punchy. I’d let somebody else go first. I always do.',
      good: '{wind} straight in. Everybody’s smiling. That’s how I can tell.'
    },
    sky: {
      grey: 'And no sun, so no lift. Even the birds are sitting.',
      grown: 'Those clouds are getting too big. Theo’s frowning at them, and that’s enough for me.',
      glass: 'It’s glassed off. You can follow anyone along the ridge now, they’re all going up.',
      both: 'There’s a climb {where}, and the ridge works. I might share it with you.',
      thermal: 'I’ve been watching one {where}. It’s a good one. I haven’t told the others.',
      ridge: 'The ridge works. Jonas goes along the cliff, so I would too.',
      early: 'Nobody’s going up yet. I’ve been checking everybody.',
      none: 'I can’t see anyone finding lift right now.'
    },
    plan: {
      tow: 'I’ll stay here. I’m good at that.',
      week: 'I go when you go. As usual.',
      done: 'I’m done for today. You could tell me about yours, though.',
      watch: 'I’m just watching today. I’m very good at it.',
      now: 'I go as soon as somebody shows me it’s fine.',
      later: 'I’m launching around {time}. Unless you go. Then right after you.',
      again: 'I’ll go again around {time}. I saw how the others did it.'
    }
  },
  OSKAR: {
    trait: 'Never at fault',
    hello: 'Oskar. If you’ve heard about the fence, that fence was moved.',
    chat: [
      'I’d have won last week, but the sun was in my eyes. At noon. It happens.',
      'This glider pulls to the left. The factory says no. The factory hasn’t met my neighbor. He looks at it.',
      'I didn’t land short. The field was too far away. Completely different thing.',
      'Theo has a chart of my excuses. It’s wrong, of course. His pen was leaking.',
      'I never forget a checklist. I was interrupted. By a goose. You can ask Paula.'
    ],
    rig: [
      'This’d go quicker if they printed left and right on the battens. They did? Well, small.',
      'If a wing nut’s missing, it was like that when I got here.'
    ],
    flown: 'I had {mins}. It would’ve been double, but a cloud leaned on me.',
    wind: {
      tow: 'North wind! On the one day I was going to be brilliant.',
      back: '{wind} from behind. Nobody could launch in that. Write down that I said nobody.',
      blown: '{wind}. Too much. For once it really is the wind’s fault.',
      calm: 'No wind at all. If I’m slow off the ramp, you know why.',
      cross: '{wind} from the {side}. My bad side. They’re both my bad side.',
      punchy: '{wind} and jumpy. If I wobble, that was the air.',
      good: '{wind} straight in. Hm. That leaves me with very little to work with.'
    },
    sky: {
      grey: 'And they’ve switched the sun off. No lift. Typical.',
      grown: 'Those clouds are getting too big. I stay away from them. They’ve got something against me.',
      glass: 'It’s glassed off, lift all along the ridge. If I sink now, it’s the glider.',
      both: 'There’s one {where}, and the ridge works. I’ll need a really good excuse today.',
      thermal: 'There’s lift {where}. It’ll have moved when I get there. It always does.',
      ridge: 'The ridge works, if you stay by the cliff. The cliff’s never where I left it.',
      early: 'No lift yet. I came too early. The alarm clock did, I mean.',
      none: 'No lift anywhere. I’d like that on record before I fly.'
    },
    plan: {
      tow: 'So I’m undefeated today.',
      week: 'I’m behind you in the line. If I’m late, somebody was in front of me.',
      done: 'I’m done. My harness is tired.',
      watch: 'I’m not flying. My helmet’s at home. It hid.',
      now: 'I’m going now. If it goes wrong, you distracted me.',
      later: 'I go at {time}. If I don’t, it’s this conversation.',
      again: 'I go again at {time}. That first one doesn’t count.'
    }
  },
  PAULA: {
    trait: 'Knows every bolt',
    hello: 'Paula. Hold this. Thanks. Now we’ve met.',
    chat: [
      'I fix tractors all week. A glider’s the same, just with more consequences.',
      'Oskar’s glider doesn’t pull left. Oskar pulls left. I’ve checked them both.',
      'There’s nothing on this mountain I can’t mend with tape, a cable tie and bad language.',
      'I found a bird’s nest in my glider bag in May. I flew the old wing for six weeks. They were nice neighbors.',
      'You can tell everything about a pilot from how they pack a bag. I saw yours. We’ll talk.'
    ],
    rig: [
      'Hear that click? That’s the only sound I trust. No click, no flying.',
      'Thumb along every wire, every time. You find the bad one with your thumb or with your face.'
    ],
    flown: 'I had {mins}. Nothing rattled. That’s my idea of a perfect flight.',
    wind: {
      tow: 'Wind’s north. Hill’s shut. Somebody hand me something to repair.',
      back: '{wind} from behind. No. That’s the whole sentence.',
      blown: '{wind}. I straighten enough tubes as it is. Stay on the ground.',
      calm: 'No wind. Run until your feet are off the ground, then run some more.',
      cross: '{wind} from the {side}. Hold that wing down or I’ll be fixing it tonight.',
      punchy: '{wind} with some kick. Good grip, wait for a smooth bit.',
      good: '{wind} straight in. Nothing to fix there.'
    },
    sky: {
      grey: 'Sun’s off. No lift. It’s not broken, it’s just finished.',
      grown: 'Those clouds are over their load limit. Stay well away.',
      glass: 'It’s glassed off. The whole ridge is running like a new engine.',
      both: 'There’s a climb {where}, and the ridge runs too. Everything works. Suspicious.',
      thermal: 'There’s a solid one {where}. Good build quality.',
      ridge: 'The ridge does the work. Stay by the cliff and don’t fiddle.',
      early: 'Not warmed up yet. Don’t rev it cold.',
      none: 'Nothing’s going up. I’d wait.'
    },
    plan: {
      tow: 'I’ll be under somebody’s glider.',
      week: 'I follow you off the ramp. Check your hook-in. I will too.',
      done: 'That’s me done. Now I get to clean it. Best part.',
      watch: 'I’m not flying. I’m waiting for a part. It’s a very small part.',
      now: 'I’m checked, hooked in soon, and gone.',
      later: 'I fly at {time}. That gives me time to check it all again.',
      again: 'I go again at {time}. It’s warm now, it’d be a waste.'
    }
  },
  RAFE: {
    trait: 'Here for the tricks',
    hello: 'Yo, I’m Rafe. Did you see my last wingover? No? Okay. It was huge. You can’t prove it wasn’t.',
    chat: [
      'I name all my tricks. That last one’s called the Angry Pancake. Jonas gave me the idea.',
      'Joe says my wingovers have “a lot of feeling”. That’s good, right? He was holding his head.',
      'I practice in the kitchen. On a chair. Don’t do that. The chair’s in two flights now, both down.',
      'I’m making a video of my best landing. I just need the landing.',
      'Suki asked me if it’s scary upside down. I said I’ll tell her when I’ve kept my eyes open.'
    ],
    rig: [
      'I put stickers on the keel for speed. Paula says they weigh something. Paula’s no fun.',
      'I double-check everything I’m going to hang upside down from. I’m wild, not dumb.'
    ],
    flown: 'I had {mins}, and at least one turn I’m telling my kids about. When I have kids.',
    wind: {
      tow: 'North wind, no hill. My fans will be crushed. Both of them.',
      back: '{wind} from behind? That’s not a trick, that’s a hospital.',
      blown: '{wind}, no way. I throw it around, I don’t get thrown.',
      calm: 'No wind. Smooth as glass for tricks, but run like you stole something.',
      cross: '{wind} from the {side}. Wing down on that side and send it. Gently.',
      punchy: '{wind} and lumpy. No tricks in that, man.',
      good: '{wind} dead straight. That’s like a red carpet.'
    },
    sky: {
      grey: 'No sun, no lift. Mood.',
      grown: 'Those clouds are turning into monsters. I don’t do monsters.',
      glass: 'And it’s glassed off! Lift everywhere, zero bumps. Trick heaven!',
      both: 'There’s one {where}, and the ridge is on. Unlimited height! Unlimited tricks!',
      thermal: 'There’s an elevator {where}. Ride it up, then have fun down.',
      ridge: 'The ridge works, so get height by the cliff. Then go play away from it.',
      early: 'No lift yet, so one trick and you’re at the bottom. Make it a good one.',
      none: 'Nothing going up. What a waste of my hair.'
    },
    plan: {
      tow: 'I’ll be doing cartwheels. Badly.',
      week: 'I’m behind you! If you hear whooping, that’s me.',
      done: 'I’m done for today. Always leave them wanting more.',
      watch: 'I’m not flying. I bent something. Not me this time.',
      now: 'I’m up! Watch this. Don’t tell Theo I said that.',
      later: 'My show’s at {time}. Bring somebody who claps.',
      again: 'Second show at {time}. It’s got a better ending.'
    }
  },
  SUKI: {
    trait: 'New and wide-eyed',
    hello: 'Hi! I’m Suki. This is my ninth flight day. I’ve got a notebook. Can I write down that I met you?',
    chat: [
      'I still can’t believe they let us DO this. We just run off! And everyone says good job!',
      'I told my grandma I fly. She thinks I’m a pilot on a plane. I haven’t fixed it yet.',
      'Mara said “not bad” about my landing. I wrote it down, and the date, and what I was wearing.',
      'Do you also hum when you’re nervous? I hum. Ben says I can be heard from the field.',
      'Dusty said the first hundred landings are the hard ones. I’ve got eighty-six left!'
    ],
    rig: [
      'Bag, frame, wings, battens, nose. Bag, frame, wings... Don’t tell me! I know this!',
      'I’ve got one piece left over. No, wait. That’s my sandwich.'
    ],
    flown: 'I flew for {mins}! I forgot to breathe for one of them!',
    wind: {
      tow: 'It’s a north wind, so no hill today. I learned that one last week!',
      back: '{wind} from behind. That’s a no! Page one of my notebook.',
      blown: '{wind}, and not for launching. It’s too much for me. Is it for you? It is, right?',
      calm: 'There’s hardly any wind. Dusty says run, run, run, and then run.',
      cross: '{wind} from the {side}. So that wing goes down a little. I practiced it with my arms!',
      punchy: '{wind}, and it’s bumpy. My tummy knew it before the windsock did.',
      good: '{wind} straight up the hill! It’s like the picture in the book!'
    },
    sky: {
      grey: 'And no sun means no lift. It still looks pretty.',
      grown: 'Those clouds are getting really big. Dusty says to stay far away from those.',
      glass: 'And there’s lift all along the ridge, and it’s smooth! It’s called a glass-off! I love that word!',
      both: 'There’s a thermal {where}, and the ridge works too! It’s everything at once!',
      thermal: 'I think there’s a thermal {where}. I checked it with two people!',
      ridge: 'The ridge works. You stay near the cliff and it just holds you up. Like magic!',
      early: 'There’s no lift yet. So it’s nice and gentle. I like gentle.',
      none: 'I don’t see any lift. But I don’t always see it when it’s there, either.'
    },
    plan: {
      tow: 'I’m going to draw the tug.',
      week: 'I’m in line behind you all. I’ll wave! No, I’ll hold on. I’ll wave after.',
      done: 'I’m done for today. I’m going to tell everybody about it.',
      watch: 'I’m only watching today. I’ve got a whole page of questions.',
      now: 'I’m going in a minute! Okay. Okay okay okay.',
      later: 'I’m flying around {time}. Will you watch my landing? Or not. Whichever’s luckier.',
      again: 'I get to go AGAIN around {time}!'
    }
  },
  BEN: {
    trait: 'Expects the worst',
    hello: 'I’m Ben. I’m fine. Why, do I look not fine?',
    chat: [
      'I’ve read the whole accident handbook. It’s very calming. Everything in it has already happened.',
      'My mother packs me two lunches. One for up here, one for the tree she thinks I’ll land in.',
      'Suki hums all the way down. I count. We’re quite a noise together.',
      'I checked under the bed at the lodge for spiders. There was a Jonas. He’d dropped his boot.',
      'People say the drive up is the dangerous part. So I walked. Now my feet hurt.'
    ],
    rig: [
      'I’ve done this wire four times. It’s fine. I’m going to do it a fifth time.',
      'The manual says “firmly”. How firm is firmly? There should be a number.'
    ],
    flown: 'I flew for {mins} and nothing happened. I’m still waiting for it.',
    wind: {
      tow: 'North wind, so the hill’s closed. I’m trying to look sad about it.',
      back: '{wind} from behind. I knew it. I had a feeling at breakfast.',
      blown: '{wind}. That’s too much. I’m not being nervous this time, it really is.',
      calm: 'There’s no wind. So it’s all down to my legs. Oh no.',
      cross: '{wind} from the {side}. Why is it never just from the front?',
      punchy: '{wind}, in lumps. I don’t like lumps in anything.',
      good: '{wind} straight in. It’s perfect. What’s wrong with it?'
    },
    sky: {
      grey: 'And it’s all clouded over, so no lift. That’s oddly relaxing.',
      grown: 'Have you seen those clouds? They’re growing! I’d stay down. I’m good at it.',
      glass: 'It’s glassed off. Lift all along the ridge, no bumps. Even I’m not worried. That worries me.',
      both: 'There’s a thermal {where}, and the ridge works. How do people ever come down?',
      thermal: 'They say there’s a strong bit {where}. I’m going to go round it.',
      ridge: 'The ridge works. You have to stay near the cliff, though. The CLIFF.',
      early: 'Nothing’s going up yet. That’s exactly how I like it.',
      none: 'There’s no lift. Straight down to the field, then. Good. Fine.'
    },
    plan: {
      tow: 'I’ll just read the handbook again.',
      week: 'I’ll be last in line. Take your time. Really.',
      done: 'I’m finished for today. In one piece! I counted.',
      watch: 'I’m not flying today. I had a dream about a fence.',
      now: 'I’m going soon. If I say “after you”, please say no.',
      later: 'I’m down for {time}. Unless there’s a reason. Do you see a reason?',
      again: 'I’m going again around {time}. I don’t know who said yes. It was me.'
    }
  }
};
