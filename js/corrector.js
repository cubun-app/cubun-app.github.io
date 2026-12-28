// Errores típicos de hispanohablantes, reconocidos con reglas: sin red, sin modelos y sin inventar.
// Solo entran patrones que casi nunca son inglés correcto. Lo que no reconoce, no lo menciona.
const S = '(?:he|she|it)', P = '(?:i|you|we|they|people)', NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?';
const BE = { i: 'am', you: 'are', we: 'are', they: 'are', he: 'is', she: 'is', it: 'is' };
const PASADOS = { went: 'go', saw: 'see', bought: 'buy', had: 'have', did: 'do', came: 'come', took: 'take', gave: 'give', got: 'get', made: 'make', knew: 'know', thought: 'think', found: 'find', told: 'tell', said: 'say', ate: 'eat', slept: 'sleep', left: 'leave', felt: 'feel', wrote: 'write', brought: 'bring', met: 'meet', paid: 'pay', spoke: 'speak', forgot: 'forget', broke: 'break', understood: 'understand', began: 'begin', lost: 'lose', sent: 'send', worked: 'work', liked: 'like', wanted: 'want', needed: 'need', called: 'call', finished: 'finish', started: 'start', arrived: 'arrive', played: 'play', studied: 'study', lived: 'live', learned: 'learn', helped: 'help', watched: 'watch', tried: 'try', used: 'use' };
const PARTICIPIOS = { went: 'gone', saw: 'seen', did: 'done', came: 'come', took: 'taken', gave: 'given', knew: 'known', ate: 'eaten', wrote: 'written', spoke: 'spoken', forgot: 'forgotten', broke: 'broken', began: 'begun', drank: 'drunk', swam: 'swum', drove: 'driven', flew: 'flown', wore: 'worn', chose: 'chosen' };
const TERCERA = { like: 'likes', want: 'wants', need: 'needs', work: 'works', live: 'lives', think: 'thinks', know: 'knows', have: 'has', go: 'goes', do: 'does', say: 'says', play: 'plays', make: 'makes', love: 'loves', speak: 'speaks', study: 'studies', help: 'helps', come: 'comes', look: 'looks', feel: 'feels', eat: 'eats', use: 'uses', take: 'takes', get: 'gets', give: 'gives', call: 'calls', prefer: 'prefers', believe: 'believes', enjoy: 'enjoys', teach: 'teaches', travel: 'travels', sleep: 'sleeps', run: 'runs', seem: 'seems' };
const GERUNDIOS = { go: 'going', walk: 'walking', run: 'running', swim: 'swimming', play: 'playing', read: 'reading', cook: 'cooking', work: 'working', travel: 'traveling', watch: 'watching', learn: 'learning', study: 'studying', eat: 'eating', drive: 'driving', listen: 'listening', talk: 'talking', speak: 'speaking', make: 'making', do: 'doing', meet: 'meeting', see: 'seeing', practice: 'practicing', write: 'writing', dance: 'dancing', ride: 'riding', spend: 'spending', be: 'being', get: 'getting', buy: 'buying', use: 'using', help: 'helping', live: 'living', visit: 'visiting', solve: 'solving' };
const alt = (o) => `(?:${Object.keys(o).join('|')})`;
const ADJ_TENER = { hungry: 'hungry', hunger: 'hungry', thirst: 'thirsty', thirsty: 'thirsty', sleepy: 'sleepy', fear: 'afraid', afraid: 'afraid', reason: 'right', lucky: 'lucky' };
const INCONTABLES = { advices: 'advice', informations: 'information', furnitures: 'furniture', equipments: 'equipment', luggages: 'luggage', homeworks: 'homework', knowledges: 'knowledge', softwares: 'software', musics: 'music', researches: 'research', feedbacks: 'feedback', traffics: 'traffic' };

// [patrón, corrección, tipo de error, explicación]. La corrección reemplaza solo lo encontrado.
const AYER = { go: 'went', goes: 'went', see: 'saw', eat: 'ate', buy: 'bought', make: 'made', take: 'took', meet: 'met', come: 'came', wake: 'woke', work: 'worked', play: 'played' };
const REGLAS = [
  [`\\b(i|you|we|they|he|she)(?: have| has|'ve|'s got) (${NUM}) years(?: old\\b|(?=[.!?,]|$| (?:and|but|now|because|so)\\b))`, (m, s, n) => `${s} ${BE[s.toLowerCase()]} ${n} years old`, 'word choice', 'Use be for age: I am 30 years old.'],
  [`\\b(i|you|we|they|he|she) (?:have|has|had) (?:a lot of |much |very )?(hunger|hungry|thirst|thirsty|sleepy|fear|afraid|reason|lucky)\\b(?! (?:of nothing))(?=[.!?,]|$| (?:and|but|now|because|so|of|that|today|when|after)\\b)`, (m, s, a) => `${s} ${/had/i.test(m) ? (/^(i|he|she)$/i.test(s) ? 'was' : 'were') : BE[s.toLowerCase()]} ${ADJ_TENER[a.toLowerCase()]}`, 'word choice', 'Use be, not have: I am hungry, you are right.'],
  [`\\b(i|you|we|they) (?:am|are|'m|'re) (not )?agree\\b`, (m, s, n) => `${s} ${n ? "don't " : ''}agree`, 'word choice', 'Agree is a verb: I agree, not I am agree.'],
  [`\\b(i|you|we|they|he|she)(?:'m|'re|'s) (not )?agree\\b`, (m, s, n) => `${s} ${n ? "don't " : ''}agree${/^s?he$/i.test(s) && !n ? 's' : ''}`, 'word choice', 'Agree is a verb: I agree, not I am agree.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so|that|if|when|think|know) )(${S}) don't\\b(?! (?:you|we|they|i)\\b)`, (m, s) => `${s} doesn't`, 'agreement', 'With he, she or it use doesn\'t.'],
  [`(?<=^|[.!?,;] |\\b(?:and|because|so) )(${P}) doesn't\\b`, (m, s) => `${s} don't`, 'agreement', 'With I, you, we or they use don\'t.'],
  [`\\b(doesn't|does (?:he|she|it)) (${Object.values(TERCERA).join('|')})\\b`, (m, d, v) => `${d} ${Object.entries(TERCERA).find(([, x]) => x === v.toLowerCase())[0]}`, 'agreement', 'After does or doesn\'t the verb has no -s.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so|if|when|think) )(?<!\\b(?:you|he|she|i|it|they|we|[a-z]+s|her|him|me|us|them) and )(${S}) (${alt(TERCERA)})\\b(?! (?:be|been)\\b)`, (m, s, v) => `${s} ${TERCERA[v.toLowerCase()]}`, 'agreement', 'With he, she or it the verb takes -s.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )((?:the|many|some|most|these|those|other|young|old) )?people (is|was|has|likes|thinks|wants|needs|says|goes|works|lives|knows|makes)\\b`, (m, d, v) => `${d ?? ''}people ${({ is: 'are', was: 'were', has: 'have', goes: 'go', says: 'say' })[v.toLowerCase()] ?? v.replace(/s$/, '')}`, 'agreement', 'People is plural: people are.'],
  [`\\b(didn't|did (?:you|he|she|it|we|they|i)) (?!left\\b|found(?:ed)? (?:a|the) (?:company|school|charity))(${alt(PASADOS)})\\b`, (m, d, v) => `${d} ${PASADOS[v.toLowerCase()]}`, 'verb tense', 'After did or didn\'t use the base form.'],
  [`(?<!\\b(?:the|that|all|everything) (?:[a-z]+ )?(?:i|we|he|she|they|you) )\\b(have|has|had|haven't|hasn't|'ve) (never |ever |already |just )?(${alt(PARTICIPIOS)})\\b(?<!came|come)`, (m, h, a, v) => `${h} ${a ?? ''}${PARTICIPIOS[v.toLowerCase()]}`, 'verb tense', 'After have use the past participle.'],
  [`\\b(i|we|they|you|he|she) (?:have|has) (gone|been|seen|bought|done|eaten|made|visited|finished|worked|met|talked|called) ((?:(?!,|\\b(?:and|but|i|we|he|she|they|you|that|because|since|than|who|which)\\b).){0,40}?)(?<!\\b(?:over|for|from|about|on|of|the|in|during|since) )\\b(yesterday|last (?:night|week|month|year|weekend)|(?:${NUM}) (?:days|weeks|months|years) ago)\\b`, (m, s, v, medio, cuando) => `${s} ${({ gone: 'went', been: /^to\b/i.test(medio) ? 'went' : /^(he|she|i)$/i.test(s) ? 'was' : 'were', seen: 'saw', done: 'did', eaten: 'ate' })[v.toLowerCase()] ?? v} ${medio}${cuando}`, 'verb tense', 'With a finished time use the past simple.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so|that) )(i|you|we|they|he|she|it) (can|could|should|must|will|would|might) to (?=[a-z])`, (m, q, v) => `${q} ${v} `, 'verb pattern', 'After can, should or will there is no to.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(i|you|we|they|he|she) (can|could|should|must|will|would) (${Object.values(TERCERA).join('|')})\\b`, (m, s, v, x) => `${s} ${v} ${Object.entries(TERCERA).find(([, y]) => y === x.toLowerCase())[0]}`, 'agreement', 'After a modal verb use the base form.'],
  [`\\b(enjoy|enjoys|enjoyed|finish|finished|avoid|avoids|avoided) to (${alt(GERUNDIOS)})\\b`, (m, v, x) => `${v} ${GERUNDIOS[x.toLowerCase()]}`, 'verb pattern', 'Enjoy, finish and avoid are followed by -ing.'],
  [`\\b(enjoy|enjoys|enjoyed|avoid|interested in|good at|bad at|tired of|instead of|without|thinking about|think about|before|after)(?<!^(?:before|after)) (${['go', 'walk', 'run', 'swim', 'cook', 'learn', 'eat', 'drive', 'listen', 'speak', 'make', 'do', 'meet', 'see', 'ride', 'spend', 'be', 'get', 'buy', 'solve'].join('|')})\\b(?! (?:it|and|time|pray)|,|-)`, (m, v, x) => `${v} ${GERUNDIOS[x.toLowerCase()]}`, 'verb pattern', 'Use -ing after this word: enjoy walking, good at cooking.'],
  [`(?<!would )(?<!'d )\\b(like|likes|love|loves|liked|loved|prefer|hate) (go|walk|run|swim|cook|learn|listen|speak|make|meet|ride|spend|buy|visit|eat|drive|watch)\\b(?! (?:up|and|cards?)|-)`, (m, v, x) => `${v} ${GERUNDIOS[x.toLowerCase()]}`, 'verb pattern', 'Say like going or like to go.'],
  [`\\b(want|wants|wanted|need|needs|decided|hope|plan) (${['go', 'buy', 'learn', 'make', 'see', 'eat', 'speak', 'travel', 'know', 'improve', 'be', 'do', 'get', 'live', 'have', 'visit', 'take', 'start', 'finish'].join('|')})\\b(?=(?: (?:a|an|the|my|to|in|it|that|more|with|new|better|about|at|english)\\b|[.!?,]|$))`, (m, v, x) => `${v} to ${x}`, 'verb pattern', 'Want, need, decide and hope take to: I want to go.'],
  [`(?<=^|\\b(?:i|you|we|they|he|she|don't|doesn't|also|really|and|but) )(want|wants|wanted|need|needs) that (i|you|he|she|we|they)\\b(?! (?:never|know what|should|can|will|would|all))(?: (${Object.values(TERCERA).join('|')})\\b)?`, (m, v, s, x) => `${v} ${({ i: 'me', you: 'you', he: 'him', she: 'her', we: 'us', they: 'them' })[s.toLowerCase()]} to${x ? ` ${Object.entries(TERCERA).find(([, y]) => y === x.toLowerCase())[0]}` : ''}`, 'verb pattern', 'Say want + person + to: I want you to come.'],
  [`\\b(explain|explained|explains|suggest|suggested) me ((?:the|this|that|my|his|her|our|a|an) [a-z]+)(?=[.!?,]|$)`, (m, v, o) => `${v} ${o} to me`, 'verb pattern', 'Explain something to someone.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(i|you|we|they) have much (stress|work|time|money|energy|experience|fun|homework|traffic|patience|noise)\\b`, (m, s, x) => `${s} have a lot of ${x}`, 'word choice', 'In positive sentences say a lot of, not much.'],
  [`\\b(lose|lost) (the|my) (bus|flight)\\b(?=[.!?,]|$| (?:because|and|but|so|again|yesterday|today|this)\\b)`, (m, v, d, x) => `${v.toLowerCase() === 'lose' ? 'miss' : 'missed'} ${d} ${x}`, 'word choice', 'You miss a bus or a flight.'],
  [`(?<=^|[.!?;] |\\b(?:and|but|so) )yesterday,? (i|you|we|they|he|she) (${Object.keys(AYER).join('|')})\\b`, (m, s, v) => m.replace(new RegExp(`${v}$`, 'i'), AYER[v.toLowerCase()]), 'verb tense', 'With yesterday use the past: yesterday I went.'],
  [`\\b(explain|explained|explains|suggest|suggested) me\\b`, (m, v) => `${v} to me`, 'verb pattern', 'Explain something to someone.'],
  [`\\b(said|say|says) (me|him|us|them(?= that\\b))\\b(?! (?:and|or|two|three|all|both))`, (m, v, q) => `${({ said: 'told', say: 'tell', says: 'tells' })[v.toLowerCase()]} ${q}`, 'word choice', 'With a person use tell: he told me.'],
  [`\\b(?<!\\b(?:was|were|been|am|is|are|be|being|'m|'re|'s) )(?<!will |'ll |can )(told|tell|tells) that\\b(?= (?:i|you|he|she|it|we|they|the|my|his|her)\\b)`, (m, v) => `${({ told: 'said', tell: 'say', tells: 'says' })[v.toLowerCase()]} that`, 'word choice', 'Without a person use say: he said that.'],
  [`\\b(depend|depends|depended|depending) (?:of|from|in)\\b(?! [a-z]+ to\\b)(?! (?:part|person|day|year|time|one|place|case|large)\\b)`, (m, v) => `${v} on`, 'preposition', 'The phrase is depend on.'],
  [`\\b(listen|listens|listened|listening) (music|podcasts?|the|my|a|you|him|her|them|me|songs?|this|that)\\b`, (m, v, o) => `${v} to ${o}`, 'preposition', 'Listen needs to: listen to music.'],
  [`\\b(discuss|discussed|discussing) about\\b`, (m, v) => v, 'preposition', 'Discuss takes no preposition.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so|when) )(i|he|she|we|they) married with\\b(?= (?:an?|him|her|my|the|his)\\b)(?! an? (?:\\w+ )?(?:son|daughter|baby|child|kid|big|small|party|ceremony)\\b)`, (m, s) => `${s} married`, 'preposition', 'Marry takes the person directly: she married him.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so|when) )(we|you|they) was\\b`, (m, s) => `${s} were`, 'agreement', 'With you, we or they use were.'],
  // El dictado oye «I no understand» como «I know understand». Con otros verbos podría invertir el sentido («I know speak English»).
  [`(?<=^|[.!?,;] )(i|we|they) know understand\\b`, (m, s) => `${s} don't understand`, 'verb pattern', 'Make negatives with don\'t: I don\'t understand.'],
  [`\\b(don't|didn't|doesn't) have no (money|time|idea|problems?|friends|work|car|children|energy)\\b`, (m, v, x) => `${v} have any ${x}`, 'other', 'Two negatives: use any after don\'t.'],
  [`\\b(i'm|i am|he's|she's|we're|they're) in the (bus|train|plane)\\b(?! (?:station|stop|business|line|driver)\\b)`, (m, s, x) => `${s} on the ${x}`, 'preposition', 'Use on for a bus, a train or a plane.'],
  [`\\b(look(?:s|ing)? forward to) (see|hear|meet|go|work|learn|visit|travel|start)\\b`, (m, a, v) => `${a} ${({ see: 'seeing', hear: 'hearing', meet: 'meeting', visit: 'visiting', start: 'starting' })[v.toLowerCase()] ?? GERUNDIOS[v.toLowerCase()]}`, 'verb pattern', 'Look forward to is followed by -ing.'],
  [`\\b(i'm|i am|we're|we are|i'm not|you're) used to (wake|get|${alt(GERUNDIOS)})\\b(?! used)`, (m, s, v) => `${s} used to ${({ wake: 'waking', get: 'getting' })[v.toLowerCase()] ?? GERUNDIOS[v.toLowerCase()]}`, 'verb pattern', 'Be used to is followed by -ing.'],
  [`\\b(does (?:your|my|his|her) (?:sister|brother|mother|father|mom|dad|wife|husband|girlfriend|boyfriend|friend|boss|son|daughter)) (${Object.values(TERCERA).join('|')})\\b`, (m, d, v) => `${d} ${Object.entries(TERCERA).find(([, x]) => x === v.toLowerCase())[0]}`, 'agreement', 'After does the verb has no -s.'],
  [`\\b(married|engaged) with\\b(?= (?:an?|him|her|me|you|my (?:girlfriend|boyfriend|wife|husband|partner)|(?:my|the|his) [a-z]+ (?:for|since|in|last))\\b)(?! an? (?:big|small|party|ceremony|beautiful|simple|(?:\\w+ )?(?:son|daughter|baby|child|kid|dog))\\b)`, (m, v) => `${v} to`, 'preposition', 'Say married to.'],
  [`\\b(dream|dreamed|dreamt|dreams) with\\b(?! (?:my|his|her|your|their|open|both) (?:eyes|head|mouth))`, (m, v) => `${v} about`, 'preposition', 'Say dream about.'],
  [`\\b(think|thinks|thinking|thought) in\\b(?= (?:you|him|her|them)\\b)`, (m, v) => `${v} about`, 'preposition', 'Pensar en is think about.'],
  [`\\b(arrive|arrived|arrives|arriving) to (?=(?:bogota|medellin|cali|colombia|peru|mexico|spain|london|paris|madrid|lima|new york|miami|the (?:city|country|united states)|my (?:city|country|town))\\b)`, (m, v) => `${v} in `, 'preposition', 'Say arrive in a city or country, arrive at a place.'],
  [`\\b(arrive|arrived|arrives|arriving) to (?=(?:the|my|our|his|her|their|this) (?!home\\b|warm|cold)[a-z]+|work\\b|school\\b)`, (m, v) => `${v} at `, 'preposition', 'Say arrive at a place, or arrive in a city or country.'],
  [`\\b(go|goes|went|going|come|came|coming|arrive|arrived|get|got) to (?:my |the )?home\\b(?! (?:depot|of|town|office|where|that|page|screen|button|team|for|we|i|he|she|they)\\b)`, (m, v) => `${v} home`, 'preposition', 'Go home has no to.'],
  [`\\b(in) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\\b(?! nights|')`, (m, i, d) => m.replace(/^in/i, 'on'), 'preposition', 'Days take on: on Monday.'],
  [`\\b(on) the (next|last) (week|month|year)(?=[.!?,]|$)(?<!\\b(?:has|have|'ve|been)\\b.*)`, (m, p, a, b) => `${a} ${b}`, 'preposition', 'Say next week or last week, with no preposition.'],
  [`(?<=^|[,.!?] |\\b(?:and|but|because|so) )(?!.*\\b(?:was|were|is|has|have)\\b.*\\b(?:was|were|is|the|hard|amazing)\\b)the last (week|month|year|night)\\b(?= (?:i|we|he|she|they) (?:went|had|saw|bought|visited|played|ate|watched|traveled|got|made|took|met|started|finished)\\b)`, (m, x) => `last ${x}`, 'article', 'Say last week, without the.'],
  [`\\b(i'm|i am|he's|he is|she's|she is|(?:father|mother|brother|sister|wife|husband|girlfriend|boyfriend|friend|son|daughter) is) (engineer|doctor|teacher|student|nurse|lawyer|architect|designer|developer|electrician|programmer|dentist|artist|economist|accountant)\\b(?! (?:at the|council|to the|of the))(?=[.!?,]|$| (?:and|but|in|at|for|with|because|now)\\b)`, (m, a, b) => `${a} ${/^[aeio]/i.test(b) ? 'an' : 'a'} ${b}`, 'article', 'Jobs need a or an: I am an engineer.'],
  [`\\ban? (${Object.keys(INCONTABLES).join('|')}|advice|information|furniture|equipment|luggage|homework|news)\\b(?=[.!?,]|$| (?:and|but|so|because|for|to|in|at|on|with|about|from|of|that|when|last|this|every|today|yesterday|now|again)\\b)`, (m, x) => `some ${INCONTABLES[x.toLowerCase()] ?? x}`, 'plural', 'This noun has no plural and no a.'],
  [`\\bmany (${Object.keys(INCONTABLES).join('|')}|advice|information|furniture|equipment|luggage|homework|music)\\b`, (m, x) => `a lot of ${INCONTABLES[x.toLowerCase()] ?? x}`, 'plural', 'Use a lot of or much: this noun has no plural.'],
  [`(?<!\\b(?:he|she|it|who|company) )\\b(an? new |an? )?(?!researches [a-z])(${Object.keys(INCONTABLES).join('|')})\\b`, (m, a, x) => `${a ? (/new/i.test(a) ? 'new ' : 'some ') : ''}${INCONTABLES[x.toLowerCase()]}`, 'plural', 'This noun has no plural in English.'],
  [`\\b((?:my|his|her|your|our) (?:brother|sister|mother|father|mom|dad|son|daughter|friend|boss|girlfriend|boyfriend|wife|husband|cousin|nephew|niece|neighbor)) has (${NUM}) years(?: old)?(?=[.!?,]|$| (?:and|but|now)\\b)`, (m, s, n) => `${s} is ${n} years old`, 'word choice', 'Use be for age: he is 30 years old.'],
  [`\\b((?:my|his|her|your|our) (?:brother|sister|mother|father|mom|dad|son|daughter|friend|boss|girlfriend|boyfriend|wife|husband|cousin|neighbor|team|company)) don't\\b`, (m, s) => `${s} doesn't`, 'agreement', 'With one person or thing use doesn\'t.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(everybody|everyone|nobody|somebody|someone) (are|were|have)\\b`, (m, s, v) => `${s} ${({ are: 'is', were: 'was', have: 'has' })[v.toLowerCase()]}`, 'agreement', 'Everybody and nobody take a singular verb.'],
  [`\\bthere (is|was) (many|several|two|three|four|five|a lot of (?:people|things|places|cars|problems|friends|restaurants))\\b`, (m, v, x) => `there ${/is/i.test(v) ? 'are' : 'were'} ${x}`, 'agreement', 'Use there are with plurals.'],
  [`(?<=^|[.!?] |\\b(?:and|but|because|so) )(is|was) (raining|snowing|a (?:good|great|bad|nice|big) (?:idea|day|problem|place|question|movie|book))\\b(?!.*\\?)`, (m, v, x) => `it ${v} ${x}`, 'pronoun', 'English needs a subject: it is raining.'],
  [`(?<!\\b(?:visa|permit|documents?|insurance|money|clothes) )\\bfor (buy|see|learn|make|cook|eat|play|travel|visit|speak|improve|find|pay)\\b(?= (?:a|an|the|my|some|more|english|food|it|to|with|better|in|milk|bread|clothes|things)\\b|[.!?,]|$)`, (m, v) => `to ${v}`, 'verb pattern', 'Use to, not for, to give a purpose: to buy food.'],
  [`\\bfor to (?=[a-z])`, () => 'to ', 'verb pattern', 'Use to, not for, to give a purpose.'],
  [`(?<=^|[.!?,] )what means (this|that|it|the word \\w+|\\w+)(?=[?.!]|$)`, (m, x) => `what does ${x} mean`, 'word order', 'Questions need does: what does it mean?'],
  [`(?<=^|[.!?,] )(where|when|why|how|what) (you|they|we) (live|work|study|want|like|think|do|go|need|know|play|eat)(?=(?: (?:in|on|here|now|every \\w+))?(?:\\?|$))`, (m, q, s, v) => `${q} do ${s} ${v}`, 'word order', 'Questions need do: where do you live?'],
  [`\\b(i'm|i am) (work|live|study|go|like|want|need|have|know)\\b(?! (?:and|out|in progress|mode|on|now)\\b)`, (m, s, v) => `I ${v}`, 'verb tense', 'Use I work or I am working, not both.'],
  [`\\b(waiting|wait|waited) (?=(?:my|the|a|you|him|her|them|me) ?(?:friend|bus|brother|sister|girlfriend|boyfriend|wife|husband|train|taxi|results?|answer)?\\b(?=[.!?,]|$| (?:at|in|for|to|and)\\b))`, (m, v) => `${v} for `, 'preposition', 'Wait needs for: wait for my friend.'],
  [`\\bresponsible of\\b`, () => 'responsible for', 'preposition', 'The phrase is responsible for.'],
  [`(?<!\\b(?:make|makes|made|making) )\\bthe most of (?:the )?(people|time|times|days|cases)\\b`, (m, x) => `most ${/time/i.test(x) ? `of the ${x}` : x}`, 'article', 'Say most people, without the.'],
  [`\\b(i|we|they) have (cold|hot)(?=[.!?,]|$| (?:now|and|because|today)\\b)(?! and (?:cold|hot)\\b)`, (m, s, a) => `${s} ${BE[s.toLowerCase()]} ${a}`, 'word choice', 'Use be, not have: I am cold.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(he|she|it) not (work|like|want|know|have|understand|speak|need|live|think|go|eat|play)\\b`, (m, s, v) => `${s} doesn't ${v}`, 'verb tense', 'Negatives need don\'t or doesn\'t.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(he|she|it) have (been|gone|done|seen|finished|worked|lived|a|to|two|three|many)\\b`, (m, s, v) => `${s} has ${v}`, 'agreement', 'With he, she or it use has.'],
  [`\\b(i|we|they|you) (?:am|are|'m|'re) ([a-z]+ing) (.{0,25}?)since (${NUM}) (years|months|weeks|days)\\b`, (m, s, v, medio, n, u) => `${s} have been ${v} ${medio}for ${n} ${u}`, 'verb tense', 'Use have been + -ing with for and a period.'],
  [`\\b(i|we|they|you) know (him|her|them|it|each other|this \\w+) since (${NUM}) (years|months|weeks|days)\\b`, (m, s, o, n, u) => `${s} have known ${o} for ${n} ${u}`, 'verb tense', 'Use have known with for and a period.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )if (i|he|she|we|they|you) would be\\b(?! (?:so|kind)\\b)(?=.*\\b(?:would|could|'d)\\b)`, (m, s) => `if ${s} were`, 'verb tense', 'After if use the past: if I were rich.'],
  [`\\b(i|we|they|you) (?:am|are|'m|'re) (married|here|together) since (${NUM}) (years|months|weeks|days)\\b`, (m, s, a, n, u) => `${s} have been ${a} for ${n} ${u}`, 'verb tense', 'Use have been with for and a period.'],
  [`\\b(he|she) (lives|works|studies|is) (.{0,25}?)since (${NUM}) (years|months|weeks|days)\\b`, (m, s, v, medio, n, u) => `${s} has ${({ lives: 'lived', works: 'worked', studies: 'studied', is: 'been' })[v.toLowerCase()]} ${medio}for ${n} ${u}`, 'verb tense', 'Use has + participle with for and a period.'],
  [`(?<=^|[.!?,;] |\\b(?:but|because|so) )((?:my|his|her|your|our) (?:brother|sister|mother|father|mom|dad|son|daughter|friend|boss|girlfriend|boyfriend|wife|husband|cousin|neighbor)) (${alt(TERCERA)})\\b(?= (?:in|at|to|a|the|with|football|soccer|music|english|very|every|here|there)\\b|[.!?,]|$)`, (m, s, v) => `${s} ${TERCERA[v.toLowerCase()]}`, 'agreement', 'With one person the verb takes -s.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )((?:my|his|her|your|our) (?:parents|friends|brothers|sisters|children|kids|colleagues|neighbors)) (lives|works|likes|wants|goes|has|is|was|needs|thinks)\\b`, (m, s, v) => `${s} ${({ lives: 'live', works: 'work', likes: 'like', wants: 'want', goes: 'go', has: 'have', is: 'are', was: 'were', needs: 'need', thinks: 'think' })[v.toLowerCase()]}`, 'agreement', 'With plurals the verb has no -s.'],
  [`(?<=^|[.!?,] |\\b(?:where|when|why|how|what|and|but) )do (he|she|it(?= (?:work|cost|have|look|matter|mean|take|rain|snow|make|need)s?\\b)) (?!and |or )(?=[a-z])`, (m, s) => `does ${s} `, 'agreement', 'Questions with he, she or it use does.'],
  [`(?<=^|[.!?] )(why|where|how) (you|they|we) are( here| there| late| sad| tired| going| today)?(?=\\?)`, (m, q, s, x) => `${q} are ${s}${x ?? ''}`, 'word order', 'In questions the verb goes before the subject.'],
  [`\\bwas borned\\b`, () => 'was born', 'verb tense', 'The phrase is I was born.'],
  [`\\bin the weekends?\\b(?=[.!?,]|$| (?:i|we|he|she|they)\\b)`, () => 'on the weekend', 'preposition', 'Say on the weekend.'],
  [`\\b(called|call|calls|phoned) to (my (?:mother|father|mom|dad|brother|sister|friend|boss|wife|husband|girlfriend|boyfriend)|him|her|them)\\b`, (m, v, x) => `${v} ${x}`, 'preposition', 'Call takes no to: I called my mother.'],
  [`\\b(helps?|helped) to (me|him|her|us|them)\\b`, (m, v, x) => `${v} ${x}`, 'preposition', 'Help takes no to: he helps me.'],
  [`\\bask(s|ed)? to (my (?:mother|father|mom|dad|brother|sister|friend|boss|wife|husband|girlfriend|boyfriend|teacher)|him|her|them)\\b`, (m, v, x) => `ask${v ?? ''} ${x}`, 'preposition', 'Ask takes no to: I asked my boss.'],
  [`(?<!\\b(?:what|which|who|that|do|one|thing|things|film|movie) )\\b(i|we|they) (think|believe) is (good|bad|important|difficult|easy|better|true|possible|necessary|a good|a bad|very|too|really)\\b`, (m, s, v, x) => `${s} ${v} it is ${x}`, 'pronoun', 'English needs a subject: I think it is good.'],
  [`\\b(before|after) (?:to )?(go to (?:bed|sleep|work|school))\\b(?= (?:i|we|he|she|they)\\b|[.!?,]|$)`, (m, a, b) => `${a} ${b.replace(/^go/i, 'going')}`, 'verb pattern', 'After before and after use -ing: before going to bed.'],
  [`\\b(before|after|without|for) to (${alt(GERUNDIOS)})\\b(?= (?:i|we|he|she|they|a|the|my)\\b|[.!?,]|$)`, (m, a, v) => (/for/i.test(a) ? `to ${v}` : `${a} ${GERUNDIOS[v.toLowerCase()]}`), 'verb pattern', 'After before, after or without use -ing.'],
  [`\\b(would like|'d like|prefer) (stay|travel|go|visit|learn|buy|live|study|be|have|eat|work|speak|improve|know)\\b(?= (?:to|at|in|a|the|my|more|with|there|here|home|english)\\b|[.!?,]|$)`, (m, a, v) => `${a} to ${v}`, 'verb pattern', 'Say would like to go, prefer to stay.'],
  [`\\b(like|likes|love|loves|enjoy|enjoys) play (?=(?:football|soccer|tennis|basketball|chess|cards|the|with|video|volleyball)\\b)`, (m, v) => `${v} playing `, 'verb pattern', 'Say like playing or like to play.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )(always|never) (i|we|they) (?!have|had|did|do\\b)([a-z]+)\\b`, (m, a, s, v) => `${s} ${a.toLowerCase()} ${v}`, 'word order', 'Always and usually go between the subject and the verb.'],
  [`\\b(i|we|they|you) (go|eat|drink|play|work|study|watch|get|wake) (always|usually|never)\\b`, (m, s, v, a) => `${s} ${a} ${v}`, 'word order', 'Always and usually go before the verb.'],
  [`\\b(he|she)(?: is|'s) (not )?agree\\b`, (m, s, n) => `${s} ${n ? "doesn't agree" : 'agrees'}`, 'word choice', 'Agree is a verb: he agrees.'],
  [`\\b(i'm|i am|he is|she is|he's|she's|we are|they are) interesting in\\b`, (m, s) => `${s} interested in`, 'word choice', 'Interested is how you feel: interested in music.'],
  [`\\bthe most (big|small|old|cheap|easy|fast|tall|young)\\b`, (m, a) => `the ${({ big: 'biggest', easy: 'easiest' })[a.toLowerCase()] ?? `${a}est`}`, 'other', 'Short adjectives take -est: the biggest.'],
  [`\\ban other\\b`, () => 'another', 'other', 'Another is one word.'],
  [`\\bwhat are the news\\b`, () => 'what is the news', 'agreement', 'News is singular.'],
  [`\\b(?<!bad |the good )(news) are\\b`, () => 'news is', 'agreement', 'News is singular.'],
  [`\\b(childs|mans|womans|childrens|womens|mens)\\b(?!')`, (m, x) => ({ childs: 'children', mans: 'men', womans: 'women', childrens: 'children', womens: 'women', mens: 'men' })[x.toLowerCase()], 'plural', 'This plural is irregular.'],
  [`(?<!\\b(?:a|an|my|the|this|our|every|one) )\\b(many|two|three|four|five|six|seven|eight|nine|ten|some|several|few) (year|month|week|day|hour|friend|person|brother|sister|child|project|problem|car|book|country|city|dog|cat)\\b(?=[.!?,]|$| (?:and|but|or|in|at|from|ago|who|that|for|with|because|here|there|on|every|since|so|when|now|today|yesterday|last|is|are)\\b)`, (m, n, x) => (/some/i.test(n) ? m : `${n} ${({ person: 'people', child: 'children', country: 'countries', city: 'cities' })[x.toLowerCase()] ?? `${x}s`}`), 'plural', 'Use the plural after a number or many.'],
  [`\\b(different|important|beautiful|interesting|big|small|good|new|difficult|favorite|expensive)s (people|things|places|countries|cities|ideas|projects|problems|friends|movies|books|languages)\\b`, (m, a, b) => `${a} ${b}`, 'plural', 'Adjectives have no plural.'],
  [`(?<!\\b(?:need|want|are|have) )\\bmore (better|worse|easier|bigger|cheaper|faster|smaller|older|younger|happier|taller|stronger|safer|harder|higher)\\b(?=[.!?,]|$| (?:than|and|for|to|in|now)\\b)(?! than before is| is)`, (m, a) => a, 'other', 'Better is already a comparison: no more.'],
  [`\\bmore (easy|cheap|big|small|fast|old|young|tall|strong|safe|hard|high|cold|hot|happy)\\b(?= than\\b|[.!?]|$)`, (m, a) => ({ easy: 'easier', big: 'bigger', happy: 'happier', hot: 'hotter', safe: 'safer' })[a.toLowerCase()] ?? `${a}er`, 'other', 'Short adjectives take -er: easier, cheaper.'],
  [`\\bmost (best|worst|easiest|biggest|cheapest|fastest)\\b`, (m, a) => a, 'other', 'Best is already the maximum: no most.'],
  [`(?<!\\b(?:it's|it is|be|a) )\\b(better|bigger|cheaper|faster|easier|older|younger|smaller|worse|taller|more (?:expensive|important|interesting|difficult|beautiful|comfortable)) that (?=(?:me|him|her|us|them|before|(?:the|my|a|this) (?:other|old|new|last|first)(?: \\w+| one)?(?=[.!?,]|$)|(?:my|the|this|a) \\w+(?=[.!?,]|$)))`, (m, a) => `${a} than `, 'other', 'Comparisons use than.'],
  [`\\b(i|we|they|you) (very|too much) (like|love|enjoy)\\b`, (m, s, x, v) => `${s} really ${v}`, 'word order', 'Very does not go before a verb: use really.'],
  [`\\b(like|likes|love|loves|enjoy|enjoys) (very much|a lot) ((?:the |my |this |your |to )?[a-z]+)(?=[.!?,]|$)`, (m, v, a, o) => `${v} ${o} ${a}`, 'word order', 'Very much and a lot go at the end: I like it very much.'],
  [`(?<=^|[.!?,;] |\\b(?:because|think) )(is|was) (very |really |so )?(important|difficult|easy|possible|necessary|good|better|nice|true|hard|interesting|beautiful|expensive|cold|hot|late) (to|for|that|because|when|and|but)\\b(?!.*\\?)`, (m, v, a, b, c) => `it ${v} ${a ?? ''}${b} ${c}`, 'pronoun', 'English needs a subject: it is important.'],
  [`(?<=^(?:in|near) (?:my|the|this) [a-z]+,? |\\bbecause )(?:have|has) (a|an|many|a lot of|two|three|some) (problems?|people|things?|places?|restaurants?|cars?|parks?)\\b(?= (?:in|here|there|on|at|near)\\b)`, (m, a, b) => `there ${/s$|people/i.test(b) ? 'are' : 'is'} ${a} ${b}`, 'agreement', 'Hay is there is or there are.'],
  [`(?<=^|[.!?,;] |\\b(?:and|but|because|so) )if (i|you|he|she|we|they) (?:would have|would)\\b(?=(?: (?:the|more|money|time|to|be(?! so| kind)|go)\\b).*\\b(?:would|could|will|i'd)\\b)`, (m, s) => `if ${s} ${/would have/i.test(m) ? 'had' : 'could'}`, 'verb tense', 'After if use the past, not would.'],
  [`\\bif i was you\\b`, () => 'if I were you', 'verb tense', 'The fixed phrase is if I were you.'],
  [`\\b(actually|currently) i (live|work|study) (?:since)\\b`, (m, a, v) => `${a} I have ${({ live: 'lived', work: 'worked', study: 'studied' })[v.toLowerCase()]} since`, 'verb tense', 'With since use the present perfect.'],
  [`\\b(i|we|they|you) (live|work|study|know|am|are) ((?:(?!\\b(?:has|have|had|is|was|were|a lot|nothing|everything|she|he|they|we|friends)\\b).){0,30}?)\\bsince (?=\\d|last|yesterday|monday|january|march|may|june|then\\b)`, (m, s, v, medio) => `${s} have ${({ live: 'lived', work: 'worked', study: 'studied', know: 'known', am: 'been', are: 'been' })[v.toLowerCase()]} ${medio}since `, 'verb tense', 'With since use the present perfect.'],
  [`\\b(i|we|they) (live|work|study) (.{0,30}?)\\bsince (${NUM}) (years|months|weeks|days)\\b`, (m, s, v, medio, n, u) => `${s} have ${({ live: 'lived', work: 'worked', study: 'studied' })[v.toLowerCase()]} ${medio}for ${n} ${u}`, 'verb tense', 'Use have + participle with for and a period.'],
  [`\\bsince (${NUM}) (years|months|weeks|days|hours)(?! ago)\\b`, (m, n, u) => `for ${n} ${u}`, 'preposition', 'Use for with a period of time.'],
  [`\\b(make|makes|made|making) (exercise|sport|homework|yoga|a favor)\\b(?=[.!?,]|$| (?:and|but|or|in|at|from|ago|who|that|for|with|because|here|there|on|every|since|so|when|now|today|yesterday|last|is|are)\\b)`, (m, v, o) => `${({ make: 'do', makes: 'does', made: 'did', making: 'doing' })[v.toLowerCase()]} ${o}`, 'word choice', 'Activities use do: do exercise, do homework.'],
  [`(?<=\\b(?:i|you|we|they|he|she|to|and|not|didn't|don't) )(do|does|did|doing) (a mistake|mistakes|a decision|decisions|a phone call|noise|friends|money)\\b(?=[.!?,]|$| (?:and|but|or|in|at|from|ago|who|that|for|with|because|here|there|on|every|since|so|when|now|today|yesterday|last|is|are)\\b)`, (m, v, o) => `${({ do: 'make', does: 'makes', did: 'made', doing: 'making' })[v.toLowerCase()]} ${o}`, 'word choice', 'Say make a mistake, make a decision.'],
  [`\\b(take|took|taking|takes) (a decision|decisions)\\b`, (m, v, o) => `${({ take: 'make', took: 'made', taking: 'making', takes: 'makes' })[v.toLowerCase()]} ${o}`, 'word choice', 'The usual phrase is make a decision.'],
  [`\\b(have|had|having|take|took) conversation\\b(?=[.,!?]|$| (?:with|about)\\b)`, (m, v) => `${({ have: 'have', had: 'had', having: 'having', take: 'have', took: 'had' })[v.toLowerCase()]} a conversation`, 'word choice', 'The phrase is have a conversation.'],
  [`\\b(assist|assisted|assisting) to (?=(?:the|a|an|my|this|that|class|classes)\\b)`, (m, v) => ({ assist: 'attend', assisted: 'attended', assisting: 'attending' })[v.toLowerCase()] + ' ', 'word choice', 'Asistir a is attend.'],
  [`\\b(i'm|i am) (so |very |really )?boring\\b(?= (?:in|with|of) (?:this|the|my) (?:class|job|work|movie|meeting|routine|city|party)\\b| now\\b)`, (m, a, b) => `${a} ${b ?? ''}bored`, 'word choice', 'Bored is how you feel. Boring is what causes it.'],
  [`\\b(i|we|they|he|she) (was|were) born (?:at|on) (january|february|march|april|may|june|july|august|september|october|november|december)\\b(?! \\d| the | (?:first|second|third|[a-z]+th)\\b)`, (m, s, v, x) => `${s} ${v} born in ${x}`, 'preposition', 'Months take in.'],
  [`\\bi born\\b`, () => 'I was born', 'verb tense', 'Nacer is be born: I was born.'],
  [`\\b(how) (?:do you call) (this|that|it)(?=[?.!,]|$| in (?:english|spanish)\\b)`, (m, a, b) => `what do you call ${b}`, 'word choice', 'Say what do you call this.'],
  [`\\b(the) (?:united states|netherlands|philippines)\\b`, (m) => m, '', ''],
  [`\\b(in|to|from) united states\\b`, (m, p) => `${p} the United States`, 'article', 'Say the United States.'],
  [`\\ba lot (people|things|work|time|money|friends|places|problems|projects)\\b(?= (?:in|at|here|there|on|to|from|with|and)\\b|[.!?,]|$)`, (m, x) => `a lot of ${x}`, 'other', 'Say a lot of.'],
  [`(?<!\\bhow )\\bmuch (people|things|friends|places|problems|projects|cars|hours|days|years|times)\\b`, (m, x) => `many ${x}`, 'other', 'Use many with things you can count.'],
  [`\\b(every|each) (days|weeks|months|years|mornings|nights|people|persons)\\b(?! (?:has its|ago))`, (m, e, x) => `${e} ${({ people: 'person', persons: 'person' })[x.toLowerCase()] ?? x.slice(0, -1)}`, 'plural', 'Every is followed by a singular noun.'],
  [`\\b(another) (people|things|places|friends|countries|projects|persons)\\b`, (m, a, x) => `other ${x === 'persons' ? 'people' : x}`, 'plural', 'Another is singular. Use other with plurals.'],
  [`\\b(i|we|they|he|she) no (have|like|want|know|understand|need|work|go|speak|think|can)\\b`, (m, s, v) => (/can/i.test(v) ? `${s} can't` : `${s} ${/^s?he$/i.test(s) ? "doesn't" : "don't"} ${v}`), 'verb tense', 'Negatives need don\'t or doesn\'t.'],
  [`\\b(don't|doesn't|didn't|can't|won't|never) ((?!say |think |thought |believe |sure )\\w+ )?(nothing|nobody|no one|nowhere)\\b(?=[.!?,]|$| (?:about|to|in|at|for|from|else|because|and|but|here|there|with)\\b)`, (m, n, v, x) => `${n} ${v ?? ''}${({ nothing: 'anything', nobody: 'anybody', 'no one': 'anyone', nowhere: 'anywhere' })[x.toLowerCase()]}`, 'other', 'Use only one negative in a sentence.'],
];
const LISTAS = REGLAS.filter((r) => r[2]).map(([p, f, tipo, nota]) => ({ re: new RegExp(p, 'gi'), f, tipo, nota }));

/** El dictado no pone puntos: de un texto largo solo se muestra la parte corregida, con unas palabras alrededor. */
function recortar(antes, despues) {
  const a = antes.split(' '), b = despues.split(' ');
  if (a.length <= 16) return [antes, despues];
  let i = 0, j = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const desde = Math.max(0, i - 4), tras = Math.max(0, j - 4);
  const trozo = (x) => `${desde ? '… ' : ''}${x.slice(desde, x.length - tras).join(' ')}${tras ? ' …' : ''}`;
  return [trozo(a), trozo(b)];
}
const mayuscula = (t, como) => (/^[A-Z]/.test(como) ? t[0].toUpperCase() + t.slice(1) : t);
let ignoradas = new Set();
/** Reglas que la persona descartó con «No era un error». Se identifican por su explicación. */
export const ignorar = (notas) => { ignoradas = new Set(notas ?? []); };
export const esRegla = (nota) => LISTAS.some((r) => nota?.startsWith(r.nota));
function arreglarFrase(f) {
  let mejor = f;
  const notas = [];
  for (const { re, f: arreglar, tipo, nota } of LISTAS) {
    if (ignoradas.has(nota)) continue;
    const nuevo = mejor.replace(re, (...a) => { const r = arreglar(...a); return mayuscula(r.startsWith('it ') || r.startsWith('there ') ? r.toLowerCase() : r, a[0]); });
    if (nuevo.toLowerCase() === mejor.toLowerCase()) continue;
    mejor = nuevo.replace(/\bi\b/g, 'I');
    if (!notas.some((n) => n.nota === nota)) notas.push({ tipo, nota });
  }
  return { mejor, notas };
}
const frases = (texto) => (String(texto).replace(/[\u2018\u2019]/g, "'").match(/[^.!?]+[.!?]*/g) ?? []).map((x) => x.trim()).filter(Boolean);
/** La parte de la frase donde estaba el error. El resto puede tener otro error que las reglas no ven: no se presenta como ejemplo correcto. */
export function nucleo(said, better) {
  const partes = (t) => t.split(/(?<=[,;]) | (?=(?:and|but|because|so) (?:i|you|he|she|it|we|they|the|my|there)\b)/i);
  const a = partes(said), b = partes(better);
  if (a.length !== b.length || a.length < 2) return { said, better };
  const i = a.findIndex((x, k) => x !== b[k]), j = a.findLastIndex((x, k) => x !== b[k]);
  if (i < 0) return { said, better };
  const unir = (xs) => xs.slice(i, j + 1).join(' ').replace(/^(?:and|but|because|so) /i, '').replace(/[,;]$/, '.').replace(/^./, (l) => l.toUpperCase());
  const s = unir(b);                                   // un trozo de una condición o de dos palabras no sirve de ejemplo
  return /\b(?:if|when|although|unless|because|after|before|while)\b/i.test(b.slice(i, j + 1).join(' ')) || s.split(' ').length < 3 ? { said, better } : { said: unir(a), better: s };
}
/** El texto completo ya corregido: es lo que recibe el asistente, para que responda a la idea y no al error. */
export const arreglado = (texto) => frases(texto).map((f) => arreglarFrase(f).mejor).join(' ');
/** Devuelve hasta `tope` errores de lo que dijiste: {said, better, nota, tipo}. said y better son la frase completa. */
export function corregir(texto, tope = 3) {
  const salida = [];
  for (const f of frases(texto)) {
    const { mejor, notas } = arreglarFrase(f);
    if (!notas.length) continue;
    const [said, better] = recortar(f, mejor);
    salida.push({ said, better, tipo: notas[0].tipo, nota: notas.slice(0, 2).map((n) => n.nota).join(' '), reglas: notas.map((n) => n.nota) });
    if (salida.length === tope) break;
  }
  return salida;
}
