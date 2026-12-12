/* Opening book: named lines with ideas and plans.
   n = name, m = moves (SAN), f = family (a lesson id in lessons.js), i = idea,
   w = plan for White, b = plan for Black, t = trap or tip, wt = how often the computer picks it (default 1). */
(function (G) {
  'use strict';
  const OPENINGS = [
    // ---------- 1.e4 ----------
    { n: "King's Pawn Opening", m: 'e4', f: 'op-e4', i: "White grabs the center with a pawn and opens lines for the queen and the light-squared bishop. The most popular first move at every level.", w: "Follow up with Nf3, Bc4/Bb5, d4 and castle quickly.", b: "Answer in the center: ...e5, ...c5 (Sicilian), ...e6 (French), ...c6 (Caro-Kann) or ...d5 (Scandinavian).", wt: 6 },
    { n: 'Open Game', m: 'e4 e5', f: 'op-e4e5', i: "Black mirrors White and claims an equal share of the center. Classical, logical and perfect for learning.", w: "Attack e5 with Nf3, develop the bishop to c4 or b5, and prepare d4.", b: "Defend e5 (usually ...Nc6), develop the kingside pieces and castle.", wt: 6 },
    { n: "King's Knight Opening", m: 'e4 e5 Nf3', f: 'op-e4e5', i: "The knight develops with a threat: it attacks the e5 pawn. Developing with a threat gains time (a 'tempo').", w: "Next: Bc4 (Italian), Bb5 (Ruy Lopez) or d4 (Scotch).", b: "Defend e5 with ...Nc6 (most flexible) or counter-attack with ...Nf6 (Petrov).", wt: 6 },
    { n: "King's Knight Opening: Normal Variation", m: 'e4 e5 Nf3 Nc6', f: 'op-e4e5', i: "Black defends e5 while developing a piece toward the center — the most natural reply.", w: "Choose your system: Bc4 Italian (fast attack on f7), Bb5 Ruy Lopez (long pressure), d4 Scotch (open center).", b: "Get ...Nf6 and ...Bc5/...Be7 in, then castle.", wt: 6 },

    // Italian
    { n: 'Italian Game', m: 'e4 e5 Nf3 Nc6 Bc4', f: 'op-italian', i: "The bishop goes to c4 and aims at f7 — the weakest square in Black's camp, defended only by the king.", w: "Plans: c3 + d4 to build a big center, or a quiet d3 setup; castle early. Watch for Ng5 ideas against f7.", b: "Develop with ...Bc5 (Giuoco Piano) or ...Nf6 (Two Knights). Don't forget f7!", t: "Black must not ignore f7: early Qh5/Qf3 + Bc4 ideas can lead to mate on f7.", wt: 5 },
    { n: 'Italian Game: Giuoco Piano', m: 'e4 e5 Nf3 Nc6 Bc4 Bc5', f: 'op-italian', i: "'Quiet game' in Italian. Both bishops aim at the opponent's weak f-pawn (f2/f7).", w: "c3 then d4 hits the bishop and center; or d3, O-O, Re1, and a slow Nbd2-f1-g3 maneuver.", b: "...Nf6, ...d6, ...O-O. Keep the bishop on the a7-g1 diagonal, maybe ...a6 and ...Ba7 to save it from d4/b4 attacks.", wt: 4 },
    { n: 'Giuoco Piano: Main Line', m: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', f: 'op-italian', i: "c3 prepares d4 to build a big pawn center and chase Black's bishop.", w: "d4 next. After ...exd4 cxd4 you have the ideal e4+d4 center.", b: "...Nf6 hits e4 right away and fights for the center before d4 is ready.", wt: 3 },
    { n: 'Giuoco Piano: Classical', m: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+', f: 'op-italian', i: "The bishop checks to gain time and trade off White's center defender.", w: "Bd2 or Nc3. The center is strong but can become a target; play actively.", b: "After ...Bxd2+ and ...d5 Black breaks the center and equalizes.", wt: 2 },
    { n: 'Giuoco Pianissimo', m: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', f: 'op-italian', i: "'Very quiet game'. White keeps everything protected and plays a slow, strategic game — the favourite of modern grandmasters.", w: "O-O, Re1, a4, Nbd2-f1-g3, h3; later d4 at the right moment.", b: "...d6, ...a6, ...Ba7, ...O-O, ...h6; aim for ...d5 when possible.", wt: 3 },
    { n: 'Evans Gambit', m: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', f: 'op-italian', i: "A romantic pawn sacrifice: White gives the b-pawn to win time for c3 and d4 and a fast attack.", w: "After ...Bxb4 play c3 (hitting the bishop) and d4, castle, and aim everything at f7.", b: "Take the pawn and return it at the right moment; develop fast and castle.", wt: 1 },
    { n: 'Two Knights Defense', m: 'e4 e5 Nf3 Nc6 Bc4 Nf6', f: 'op-italian', i: "Black counter-attacks e4 instead of defending. Sharper than the Giuoco Piano.", w: "d3 (calm), d4 (open) or the aggressive Ng5 attacking f7.", b: "If Ng5, play ...d5! (never ignore the f7 threat). In quiet lines, ...Be7/...Bc5 and castle.", wt: 3 },
    { n: 'Two Knights: Knight Attack', m: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', f: 'op-italian', i: "Knight and bishop both attack f7. Beginners' favourite — and Black has to know the answer.", w: "If Black plays ...Nxd5 after exd5, consider Nxf7! (Fried Liver) or d4.", b: "...d5! exd5 Na5! hits the bishop and gives a pawn for fast development.", t: "After ...d5 exd5, the natural ...Nxd5? allows the Fried Liver Attack (Nxf7!).", wt: 1 },
    { n: 'Two Knights: Polerio Defense', m: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5', f: 'op-italian', i: "Black gives a pawn but chases the bishop and gains lots of time and space.", w: "Bb5+ c6 dxc6 bxc6 Be2 — keep the extra pawn and survive the pressure.", b: "Use the lead in development: ...h6 kicks the knight, ...e4 gains space, attack!", wt: 1 },
    { n: 'Fried Liver Attack', m: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7', f: 'op-italian', i: "White sacrifices a knight on f7 to drag Black's king into the center (Kxf7 Qf3+ Ke6).", w: "Qf3+, Nc3, d4, O-O — bring every piece and hunt the king.", b: "Defend accurately; the king is exposed but Black is a piece up.", t: "This is why ...Nxd5 was risky: the knight on d5 is pinned to the king after Qf3+.", wt: 0.5 },
    { n: 'Italian: Two Knights, Modern (d3)', m: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3', f: 'op-italian', i: "White protects e4 and goes for a slow build-up, similar to the Giuoco Pianissimo.", w: "O-O, c3, Re1, Nbd2 and a later d4.", b: "...Be7 or ...Bc5, ...d6, ...O-O.", wt: 2 },
    { n: 'Hungarian Defense', m: 'e4 e5 Nf3 Nc6 Bc4 Be7', f: 'op-italian', i: "A very solid, passive choice: Black avoids all sharp lines.", w: "d4 grabs the center and space.", b: "...d6, ...Nf6, ...O-O and hold the center.", wt: 0.5 },
    { n: 'Blackburne Shilling Gambit', m: 'e4 e5 Nf3 Nc6 Bc4 Nd4', f: 'op-italian', i: "A trap opening: Black leaves e5 and hopes for Nxe5? Qg5! with a mating attack.", w: "Don't take e5! Simply Nxd4 exd4 O-O or c3 gives White a good game.", b: "It's dubious — it only works if White falls for the trap.", t: "After Nxe5? Qg5! Nxf7?? Qxg2 Rf1 Qxe4+ Be2 Nf3# — a famous smothered mate.", wt: 0.3 },

    // Ruy Lopez
    { n: 'Ruy Lopez (Spanish Game)', m: 'e4 e5 Nf3 Nc6 Bb5', f: 'op-ruy', i: "The bishop attacks the knight that defends e5. It's one of the oldest and deepest openings: long-term pressure on Black's center.", w: "O-O, Re1, c3 and d4. Pressure e5, keep the bishop (Ba4-b3) aimed at f7.", b: "...a6 to ask the bishop, ...Nf6, ...Be7, ...b5, ...d6, ...O-O.", t: "Bxc6 followed by Nxe5 doesn't win a pawn yet: ...Qd4! hits e5 and e4 and regains it.", wt: 5 },
    { n: 'Ruy Lopez: Morphy Defense', m: 'e4 e5 Nf3 Nc6 Bb5 a6', f: 'op-ruy', i: "Black questions the bishop at once. Retreat with Ba4 keeps the pin-like pressure; Bxc6 gives up the bishop pair for a better pawn structure.", w: "Ba4 (main line) or Bxc6 (Exchange Variation).", b: "After Ba4 continue ...Nf6, ...Be7, ...b5, ...d6, ...O-O.", wt: 4 },
    { n: 'Ruy Lopez: Exchange Variation', m: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', f: 'op-ruy', i: "White gives the bishop to double Black's c-pawns. The endgame plan: White's 4-vs-3 kingside majority can create a passed pawn; Black's doubled pawns cannot.", w: "d4 and trade into an endgame where your healthier pawns matter.", b: "Use the bishop pair: open the position, keep pieces active.", wt: 1 },
    { n: 'Ruy Lopez: Closed', m: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', f: 'op-ruy', i: "The classical main line. A long maneuvering battle around the e5 pawn.", w: "Re1, Bb3, c3, h3, d4 — then Nbd2-f1-g3 to bring the knight to the kingside.", b: "...b5, ...d6, ...O-O, then ...Na5/...c5 for queenside play or ...Re8/...Bf8 to hold e5.", wt: 3 },
    { n: 'Open Ruy Lopez', m: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4', f: 'op-ruy', i: "Black grabs the e4 pawn — temporarily. Lively piece play follows.", w: "d4! opens the center while Black's king is still there.", b: "...b5, ...d5 to stabilize the knight on e4.", wt: 1 },
    { n: 'Ruy Lopez: Berlin Defense', m: 'e4 e5 Nf3 Nc6 Bb5 Nf6', f: 'op-ruy', i: "The 'Berlin Wall'. Black counter-attacks e4 and often heads for a solid queenless middlegame.", w: "O-O, and after ...Nxe4 play d4 or Re1 to win the pawn back with initiative.", b: "Very solid: trade queens and rely on the bishop pair.", wt: 2 },

    // Scotch, Four Knights, others
    { n: 'Scotch Game', m: 'e4 e5 Nf3 Nc6 d4', f: 'op-scotch', i: "White opens the center immediately. Clear, active piece play — a great choice to learn open positions.", w: "After ...exd4 Nxd4: develop fast (Nc3, Be2/Bc4/Bd3, O-O) and use the e-pawn's space.", b: "...Bc5 or ...Nf6 to hit the centralized knight and e4.", wt: 3 },
    { n: 'Scotch Game: Main Line', m: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', f: 'op-scotch', i: "White's knight stands proudly in the center; Black must attack it.", w: "Answer ...Bc5 with Be3 or Nb3; answer ...Nf6 with Nxc6 and e5.", b: "...Bc5 (hit d4) or ...Nf6 (hit e4).", wt: 3 },
    { n: 'Scotch Gambit', m: 'e4 e5 Nf3 Nc6 d4 exd4 Bc4', f: 'op-scotch', i: "Instead of recapturing, White develops and aims at f7, offering a pawn for speed.", w: "O-O, c3, e5 — attack!", b: "...Nf6 or ...Bc5; return the pawn if needed to finish development.", wt: 1 },
    { n: 'Göring Gambit', m: 'e4 e5 Nf3 Nc6 d4 exd4 c3', f: 'op-scotch', i: "White offers one or two pawns for open lines and rapid development.", w: "After ...dxc3 Nxc3: Bc4, O-O, Qb3 — pile on f7.", b: "Declining with ...d5 is a safe, strong answer.", wt: 0.5 },
    { n: 'Four Knights Game', m: 'e4 e5 Nf3 Nc6 Nc3 Nf6', f: 'op-fourknights', i: "Both sides develop knights first — perfectly sound and symmetrical. Knights before bishops is a classical rule.", w: "Bb5 (Spanish Four Knights) or d4 (Scotch Four Knights).", b: "Mirror moves are fine for a while, but be careful: symmetry can be broken with a tactic.", wt: 2 },
    { n: 'Four Knights: Spanish', m: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5', f: 'op-fourknights', i: "Pressure on the knight that defends e5.", w: "O-O, d3, Bg5 — a calm, solid build-up.", b: "...Bb4 (symmetry) or ...Nd4 (Rubinstein) are main answers.", wt: 1 },
    { n: 'Three Knights / Four Knights: Scotch', m: 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4', f: 'op-fourknights', i: "Opening the center with all knights out.", w: "Nxd4 and centralize; Nxc6 + e5 ideas.", b: "...exd4 Nxd4 Bb4 pins the c3 knight.", wt: 1 },
    { n: 'Ponziani Opening', m: 'e4 e5 Nf3 Nc6 c3', f: 'op-e4e5', i: "White prepares d4 but takes the c3 square from the knight.", w: "d4 next to build a center.", b: "...Nf6! or ...d5! — hit the center immediately.", wt: 0.5 },
    { n: "Petrov's Defense", m: 'e4 e5 Nf3 Nf6', f: 'op-petrov', i: "Black ignores the attack on e5 and counter-attacks e4. Very solid and symmetrical.", w: "Nxe5 d6! Nf3 Nxe4 d4 — a calm, slightly better position.", b: "After Nxe5 always play ...d6 first before taking on e4!", t: "Copycat trap: 1.e4 e5 2.Nf3 Nf6 3.Nxe5 Nxe4? 4.Qe2! Nf6?? 5.Nc6+ wins the queen with a discovered attack.", wt: 1 },
    { n: 'Stafford Gambit', m: 'e4 e5 Nf3 Nf6 Nxe5 Nc6', f: 'op-petrov', i: "An internet trick opening: Black gives a pawn and sets traps.", w: "Nxc6 dxc6 d3 (not e5?) and develop calmly — then you're simply better.", b: "Hopes for traps on f2 and e4 with ...Bc5 and ...Ng4.", t: "After Nxc6 dxc6, the move e5? runs into ...Ne4 with tricks; d3 or Nc3 is safer.", wt: 0.3 },
    { n: 'Philidor Defense', m: 'e4 e5 Nf3 d6', f: 'op-philidor', i: "Black defends e5 with a pawn — solid but a little passive; the f8 bishop is blocked.", w: "d4! grab space and develop quickly; Black gets cramped.", b: "...Nf6, ...Nbd7, ...Be7, ...O-O and keep the e5 strong-point.", t: "Watch the Légal trap ideas when Black pins your f3 knight with ...Bg4.", wt: 1 },
    { n: 'Latvian Gambit', m: 'e4 e5 Nf3 f5', f: 'op-e4e5', i: "A very risky gambit: the f-pawn advance weakens Black's king.", w: "Nxe5! and the attack on the light squares (Qh5+, Bc4) is strong.", b: "Wild play only; objectively bad.", wt: 0.2 },
    { n: "King's Gambit", m: 'e4 e5 f4', f: 'op-kingsgambit', i: "The most romantic opening: White offers the f-pawn to deflect Black's e-pawn and open the f-file.", w: "Nf3, d4, Bc4, O-O; use the f-file and the center.", b: "Accept (...exf4) and hold the pawn with ...g5, or return it with ...d5.", wt: 1 },
    { n: "King's Gambit Accepted", m: 'e4 e5 f4 exf4', f: 'op-kingsgambit', i: "Black takes the pawn. Now Black must survive White's attack while keeping the extra material.", w: "Nf3 (stops ...Qh4+), then d4, Bc4 and recapture on f4.", b: "...d5 to free the game, or ...g5 to keep the pawn (but weakens the king).", wt: 1 },
    { n: "King's Gambit Declined", m: 'e4 e5 f4 Bc5', f: 'op-kingsgambit', i: "The bishop stops White from castling kingside easily (it controls g1).", w: "Nf3, c3 and d4 to kick the bishop.", b: "...d6, ...Nf6, ...Nc6 — easy development.", wt: 0.5 },
    { n: 'Vienna Game', m: 'e4 e5 Nc3', f: 'op-vienna', i: "White develops the queen's knight first, keeping the f-pawn free to advance (f4).", w: "Bc4 or f4 (Vienna Gambit).", b: "...Nf6 or ...Nc6 — develop and be ready for ...d5.", wt: 2 },
    { n: 'Vienna Gambit', m: 'e4 e5 Nc3 Nf6 f4', f: 'op-vienna', i: "Like a King's Gambit with a knight already out.", w: "After ...d5! fxe5 Nxe4 Nf3 — a rich fight.", b: "...d5! is the principled answer: strike the center.", wt: 1 },
    { n: "Bishop's Opening", m: 'e4 e5 Bc4', f: 'op-italian', i: "The bishop goes straight to c4 aiming at f7; it can transpose to the Italian or Vienna.", w: "Nf3, d3, Nc3 — flexible development.", b: "...Nf6 hits e4 — the most natural reply.", wt: 1 },
    { n: 'Center Game', m: 'e4 e5 d4 exd4', f: 'op-e4e5', i: "White opens the center at once, but after Qxd4 the queen can be chased.", w: "Qxd4 then Qe3, Nc3, Bd2, O-O-O — an aggressive setup.", b: "...Nc6 hits the queen with tempo — develop while attacking!", wt: 0.5 },
    { n: 'Danish Gambit', m: 'e4 e5 d4 exd4 c3', f: 'op-e4e5', i: "White offers up to two pawns for two strong bishops aiming at Black's king.", w: "Bc4 and Bb2 — the two bishops rake the board.", b: "...d5! gives back material and equalizes.", wt: 0.3 },
    { n: 'Wayward Queen Attack', m: 'e4 e5 Qh5', f: 'op-scholars', i: "The queen comes out early, threatening e5 and eyeing f7 (Scholar's Mate idea).", w: "Bc4 + Qxf7# is the trap; against good defense the queen gets chased.", b: "...Nc6 (defend e5), then ...g6 (or ...Qe7) to stop Qxf7, then ...Nf6 hits the queen with tempo.", t: "Never play ...Nf6?? while Qxf7# is possible! First block the threat with ...g6 or ...Qe7.", wt: 0.4 },
    { n: "Scholar's Mate Attempt", m: 'e4 e5 Qh5 Nc6 Bc4', f: 'op-scholars', i: "Queen and bishop both attack f7: Qxf7# is threatened!", w: "If Black misses it, Qxf7 is mate.", b: "...g6! (or ...Qe7) blocks the threat; then ...Nf6 attacks the queen and you get ahead in development.", wt: 0.4 },

    // Sicilian
    { n: 'Sicilian Defense', m: 'e4 c5', f: 'op-sicilian', i: "The most popular answer to 1.e4. Black fights for d4 from the side, creating an unbalanced game where both sides can win.", w: "Nf3 and d4 (Open Sicilian) for active piece play, or calmer systems (c3 Alapin, Nc3 Closed).", b: "Use the half-open c-file for queenside play; trade the c-pawn for White's d-pawn to have 2 center pawns vs 1.", wt: 5 },
    { n: 'Sicilian Defense: Open', m: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4', f: 'op-sicilian', i: "The main battle: White has more space and development; Black has an extra center pawn and the c-file.", w: "Nc3, Be3/Bg5, f3/f4, Qd2, O-O-O and a kingside pawn storm.", b: "...Nf6 hits e4, then a ...a6/...e5 or ...g6 setup; counterplay on the c-file.", wt: 3 },
    { n: 'Sicilian: Najdorf', m: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', f: 'op-sicilian', i: "Fischer's and Kasparov's weapon. ...a6 keeps knights and bishops off b5 and prepares ...e5 or ...b5.", w: "Be3, f3, Qd2, O-O-O, g4 (English Attack) or Bg5.", b: "...e5 or ...e6, ...b5, ...Bb7 — fast queenside counterplay.", wt: 2 },
    { n: 'Sicilian: Dragon', m: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', f: 'op-sicilian', i: "The bishop on g7 breathes fire down the long diagonal like a dragon.", w: "Yugoslav Attack: Be3, f3, Qd2, O-O-O, Bh6 to trade the dragon bishop, h4-h5 to open the h-file.", b: "...Bg7, ...O-O, ...Nc6, ...Bd7, ...Rc8 and attack on the c-file — often with an exchange sacrifice on c3.", wt: 1.5 },
    { n: 'Sicilian: Classical', m: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6', f: 'op-sicilian', i: "Natural development; Black keeps options open.", w: "Bg5 (Richter-Rauzer) or Bc4 (Sozin) to attack.", b: "...e6, ...Be7, ...O-O and queenside play.", wt: 1 },
    { n: 'Sicilian: Open (Nc6)', m: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4', f: 'op-sicilian', i: "Black develops a knight before committing pawns.", w: "Nc3 and natural development; Nxc6 at the right moment.", b: "...Nf6 (Classical), ...g6 (Accelerated Dragon) or ...e5 (Sveshnikov ideas).", wt: 2 },
    { n: 'Sicilian: Accelerated Dragon', m: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6', f: 'op-sicilian', i: "Black fianchettoes before ...d6, hoping to play ...d5 in one move later.", w: "c4 (Maróczy Bind) locks the center and squeezes.", b: "...Bg7, ...Nf6, ...O-O and the ...d5 break.", wt: 1 },
    { n: 'Sicilian: Kan/Taimanov (…e6)', m: 'e4 c5 Nf3 e6', f: 'op-sicilian', i: "A flexible setup: ...e6 controls d5 and opens the f8 bishop.", w: "d4 and Nxd4, then Nc3/Bd3/O-O.", b: "...a6, ...Qc7, ...Nc6 — flexible, solid structure.", wt: 1.5 },
    { n: 'Sicilian: Alapin', m: 'e4 c5 c3', f: 'op-sicilian', i: "White prepares d4 with a pawn so that after ...cxd4 cxd4 the center stays full.", w: "d4 next; Nf3, Bd3, O-O — a classical center.", b: "...d5! or ...Nf6! hit the center immediately.", wt: 1 },
    { n: 'Smith-Morra Gambit', m: 'e4 c5 d4 cxd4 c3', f: 'op-sicilian', i: "White gives a pawn for fast development and open files against Black's center.", w: "After ...dxc3 Nxc3: Nf3, Bc4, O-O, Qe2, Rd1 — pressure on d6/f7.", b: "Accept and develop carefully, or decline with ...d3 / ...Nf6.", wt: 0.5 },
    { n: 'Closed Sicilian', m: 'e4 c5 Nc3', f: 'op-sicilian', i: "White keeps the center closed and plans a kingside attack.", w: "g3, Bg2, d3, f4, Nf3 and a later f5 push.", b: "...Nc6, ...g6, ...Bg7 and queenside expansion with ...Rb8, ...b5.", wt: 1 },
    { n: 'Sicilian: Rossolimo', m: 'e4 c5 Nf3 Nc6 Bb5', f: 'op-sicilian', i: "Like a Ruy Lopez inside the Sicilian: White can double Black's pawns with Bxc6.", w: "O-O, Re1, c3/d4; Bxc6 when it damages Black's structure.", b: "...g6 + ...Bg7, or ...e6; don't fear the doubled pawns — they control the center.", wt: 1 },
    { n: 'Sicilian: Moscow', m: 'e4 c5 Nf3 d6 Bb5+', f: 'op-sicilian', i: "A check that leads to trades and a calmer game.", w: "Trade bishops, play c4 and build a Maróczy-like bind.", b: "...Bd7 or ...Nd7, accept trades and play for the center.", wt: 1 },
    { n: 'Sicilian: Grand Prix Attack', m: 'e4 c5 Nc3 Nc6 f4', f: 'op-sicilian', i: "An aggressive setup aimed at a direct kingside attack.", w: "Nf3, Bb5 or Bc4, O-O, then f5 / Qe1-h4.", b: "...g6, ...Bg7, ...d6/...e6 and play in the center.", wt: 0.5 },

    // French
    { n: 'French Defense', m: 'e4 e6', f: 'op-french', i: "Black prepares ...d5 to challenge e4. Solid, with a clear pawn structure. Downside: the c8 bishop can get stuck behind the e6 pawn.", w: "d4, then Nc3, Nd2, e5 or exd5.", b: "...d5, then break the white chain with ...c5 and ...f6.", wt: 2.5 },
    { n: 'French Defense: Normal', m: 'e4 e6 d4 d5', f: 'op-french', i: "Black attacks e4. White must defend (Nc3/Nd2), advance (e5) or exchange (exd5).", w: "Choose: Nc3 (Classical/Winawer), Nd2 (Tarrasch), e5 (Advance), exd5 (Exchange).", b: "Against e5, strike the chain base with ...c5 and then ...f6.", wt: 2.5 },
    { n: 'French: Advance Variation', m: 'e4 e6 d4 d5 e5', f: 'op-french', i: "White gains space and builds a pawn chain d4-e5 pointing at the kingside.", w: "c3, Nf3, Bd3 — attack on the kingside where your chain points. Keep d4 protected.", b: "...c5! hits the base of the chain (d4); ...Nc6, ...Qb6 pile on d4; later ...f6.", wt: 2 },
    { n: 'French: Exchange Variation', m: 'e4 e6 d4 d5 exd5 exd5', f: 'op-french', i: "Symmetrical pawns; the bad bishop problem disappears. Calm, equal position.", w: "Bd3, Nf3, O-O, c4 or Re1 — play for piece activity.", b: "Develop freely: ...Bd6, ...Nf6, ...O-O, ...Bg4.", wt: 1 },
    { n: 'French: Classical / Winawer', m: 'e4 e6 d4 d5 Nc3', f: 'op-french', i: "White defends e4 with a knight. Black can pin it with ...Bb4 (Winawer) or play ...Nf6 (Classical).", w: "e5 at the right moment, kingside play.", b: "...Bb4 (pin) or ...Nf6; then ...c5.", wt: 1.5 },
    { n: 'French: Winawer', m: 'e4 e6 d4 d5 Nc3 Bb4', f: 'op-french', i: "Black pins the knight. After e5 c5 a3 Bxc3+ bxc3 White has the bishop pair but doubled pawns.", w: "Use the bishops and attack the kingside (Qg4 hitting g7).", b: "Play on the queenside against the doubled c-pawns.", wt: 1 },
    { n: 'French: Tarrasch', m: 'e4 e6 d4 d5 Nd2', f: 'op-french', i: "The knight defends e4 without being pinned by ...Bb4.", w: "Ngf3, Bd3, c3 — solid; sometimes an isolated pawn fight after ...c5.", b: "...c5 or ...Nf6; free the game with central breaks.", wt: 1 },

    // Caro-Kann
    { n: 'Caro-Kann Defense', m: 'e4 c6', f: 'op-carokann', i: "Like the French, Black prepares ...d5 — but keeps the c8 bishop free to develop outside the pawn chain.", w: "d4 and then Nc3, e5 or exd5.", b: "...d5, then develop the bishop to f5 or g4 before ...e6.", wt: 2.5 },
    { n: 'Caro-Kann: Main Line', m: 'e4 c6 d4 d5', f: 'op-carokann', i: "Black challenges e4 with pawn support from c6.", w: "Nc3/Nd2 (Classical), e5 (Advance) or exd5 (Exchange/Panov).", b: "Get the light bishop out (…Bf5/…Bg4) before closing it in with ...e6.", wt: 2.5 },
    { n: 'Caro-Kann: Classical', m: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', f: 'op-carokann', i: "Black develops the bishop with tempo on the knight. Very solid structure.", w: "Ng3 hits the bishop, h4-h5 gains kingside space, then O-O-O.", b: "...Bg6, ...Nd7, ...e6, ...Ngf6 and castle; very solid.", wt: 1.5 },
    { n: 'Caro-Kann: Advance', m: 'e4 c6 d4 d5 e5', f: 'op-carokann', i: "White gains space. Black develops the bishop to f5 before playing ...e6.", w: "Nf3, Be2, O-O, c3 — or aggressive g4 to chase the bishop.", b: "...Bf5, ...e6, ...c5 — hit the d4 base.", wt: 1.5 },
    { n: 'Caro-Kann: Exchange', m: 'e4 c6 d4 d5 exd5 cxd5', f: 'op-carokann', i: "A symmetrical structure; White often plays for a kingside attack with Bd3, c3, Bf4.", w: "Bd3, c3, Bf4, Nf3, Qc2 — aim at h7.", b: "...Nc6, ...Bg4, ...e6 and a minority attack with ...b5-b4.", wt: 1 },
    { n: 'Caro-Kann: Panov Attack', m: 'e4 c6 d4 d5 exd5 cxd5 c4', f: 'op-carokann', i: "White attacks d5 and often ends up with an isolated queen's pawn (IQP) — active pieces vs a weak pawn.", w: "Nc3, Nf3, Bd3/Be2, O-O; attack using the IQP's activity.", b: "...Nf6, ...e6, ...Be7 and blockade d5/d4.", wt: 0.7 },

    // Other e4 defenses
    { n: 'Scandinavian Defense', m: 'e4 d5', f: 'op-scandi', i: "Black attacks e4 immediately. After exd5 Qxd5 the queen comes out early but White's center pawn is gone.", w: "exd5 then Nc3 with tempo on the queen; d4, Nf3, Bc4.", b: "...Qxd5 then ...Qa5 or ...Qd6; ...Nf6, ...Bf5/...Bg4, ...c6, ...e6.", wt: 1.5 },
    { n: 'Scandinavian: Main Line', m: 'e4 d5 exd5 Qxd5 Nc3', f: 'op-scandi', i: "White develops with tempo — the queen must move again. That's the price of an early queen.", w: "d4, Nf3, Bc4/Bd2 — use the extra tempo.", b: "...Qa5 (pin on c3) or ...Qd6; a solid c6-e6 setup.", wt: 1.5 },
    { n: 'Scandinavian: Modern (…Nf6)', m: 'e4 d5 exd5 Nf6', f: 'op-scandi', i: "Black recaptures with the knight later, avoiding an exposed queen.", w: "d4 and c4 or Nf3 — keep or return the pawn sensibly.", b: "...Nxd5 then develop smoothly.", wt: 0.7 },
    { n: 'Pirc Defense', m: 'e4 d6 d4 Nf6 Nc3 g6', f: 'op-pirc', i: "A hypermodern defense: Black lets White build a center, then attacks it with pieces and pawn breaks.", w: "f4 (Austrian Attack) or Be3+Qd2+f3 — use the space advantage.", b: "...Bg7, ...O-O, then ...c5 or ...e5 to hit the center.", wt: 1 },
    { n: 'Modern Defense', m: 'e4 g6', f: 'op-pirc', i: "Black fianchettoes first and stays flexible.", w: "d4, Nc3, Be3, Qd2 — take the center.", b: "...Bg7, ...d6, ...c6/...a6 setups and central counter-strikes.", wt: 1 },
    { n: "Alekhine's Defense", m: 'e4 Nf6', f: 'op-alekhine', i: "Black invites White's pawns forward to make them targets.", w: "e5 then d4, c4, f4 (Four Pawns) or a calm Nf3.", b: "The knight jumps to d5/b6, then ...d6 to undermine the pawn chain.", wt: 0.7 },
    { n: 'Nimzowitsch Defense', m: 'e4 Nc6', f: 'op-e4', i: "An unusual knight development; Black plans ...e5 or ...d5.", w: "d4 grabs the full center.", b: "...d5 or ...e5 to challenge.", wt: 0.3 },
    { n: 'Owen Defense', m: 'e4 b6', f: 'op-e4', i: "Black fianchettoes the queen's bishop to attack e4.", w: "d4, Bd3 — defend e4 and develop.", b: "...Bb7, ...e6, ...c5.", wt: 0.2 },

    // ---------- 1.d4 ----------
    { n: "Queen's Pawn Opening", m: 'd4', f: 'op-d4', i: "White takes the center with the d-pawn, which is already defended by the queen. Leads to more strategic games than 1.e4.", w: "c4 (Queen's Gambit), Nf3, Bf4 (London).", b: "...d5 (classical) or ...Nf6 (Indian defenses).", wt: 4 },
    { n: 'Closed Game', m: 'd4 d5', f: 'op-d4', i: "Black claims an equal share of the center.", w: "c4 (Queen's Gambit), Bf4 (London), Nf3/e3 (Colle).", b: "Develop calmly: ...Nf6, ...e6 or ...c6, ...Bf5 when possible.", wt: 4 },
    { n: "Queen's Gambit", m: 'd4 d5 c4', f: 'op-qg', i: "White offers the c-pawn to deflect Black's d5 pawn from the center. It's not a real gambit: the pawn is usually won back.", w: "Nc3, Nf3, Bg5, e3 — pressure on d5.", b: "Decline with ...e6 (QGD) or ...c6 (Slav), or accept with ...dxc4 (QGA).", wt: 3 },
    { n: "Queen's Gambit Accepted", m: 'd4 d5 c4 dxc4', f: 'op-qg', i: "Black takes the pawn but gives up the center. Don't try to keep the pawn!", w: "e3/e4 and Bxc4 — take it back and enjoy the center.", b: "...Nf6, ...e6, ...c5 and develop; free play for the pieces.", t: "Holding the pawn with ...b5? fails to a4! and the queenside collapses.", wt: 1.5 },
    { n: "Queen's Gambit Declined", m: 'd4 d5 c4 e6', f: 'op-qg', i: "Black keeps the strong point on d5. Rock solid, but the c8 bishop is temporarily blocked.", w: "Nc3, Bg5, e3, Nf3; minority attack (b4-b5) in the Carlsbad structure.", b: "...Nf6, ...Be7, ...O-O, ...Nbd7, then free the game with ...c5 or ...dxc4+...e5.", wt: 2 },
    { n: 'QGD: Orthodox', m: 'd4 d5 c4 e6 Nc3 Nf6 Bg5', f: 'op-qg', i: "The bishop pins the f6 knight, increasing pressure on d5.", w: "e3, Nf3, Rc1, Bd3 — classical development.", b: "...Be7, ...O-O, ...h6, ...Nbd7; look for ...c5 or ...dxc4 & ...e5.", wt: 1 },
    { n: 'QGD: Exchange (Carlsbad)', m: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5', f: 'op-qg', i: "The Carlsbad structure: White's typical plan is the minority attack (b4-b5) on the queenside.", w: "Bg5, e3, Bd3, Qc2, then b4-b5 to create a weak c-pawn.", b: "Kingside play: ...Ne4, ...f5, piece attack against White's king.", wt: 1 },
    { n: 'Slav Defense', m: 'd4 d5 c4 c6', f: 'op-slav', i: "Black supports d5 with the c-pawn and keeps the c8 bishop free.", w: "Nf3, Nc3, e3 — and a4 to stop ...b5 in the ...dxc4 lines.", b: "...Nf6, ...dxc4 and ...Bf5, or the Semi-Slav with ...e6.", wt: 1.5 },
    { n: 'Semi-Slav', m: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6', f: 'op-slav', i: "A super-solid triangle (c6-d5-e6) — with options for ...dxc4 and ...b5.", w: "e3 (Meran) or Bg5 (sharp Botvinnik/Moscow lines).", b: "...Nbd7, ...Bd6, ...O-O; or ...dxc4 + ...b5.", wt: 1 },
    { n: 'Chigorin Defense', m: 'd4 d5 c4 Nc6', f: 'op-qg', i: "Piece play instead of pawn structure: Black develops fast and pressures d4.", w: "Nc3 or Nf3, take space with d5 at the right time.", b: "...Bg4, ...e5 — active pieces.", wt: 0.4 },
    { n: 'Albin Countergambit', m: 'd4 d5 c4 e5', f: 'op-qg', i: "Black strikes back with a pawn sacrifice.", w: "dxe5 d4 then Nf3, g3, Bg2 — return pawn wisely.", b: "The d4 pawn cramps White; watch the Lasker trap (...Bb4+ and ...dxe3 ... fxg1=N+).", wt: 0.3 },
    { n: 'London System', m: 'd4 d5 Bf4', f: 'op-london', i: "A system: White sets up d4, Bf4, e3, Nf3, c3, Bd3, Nbd2 against almost anything. Easy to learn and solid.", w: "Build the pyramid, castle, then Ne5 and kingside attack (Qf3/Qh5, g4 ideas).", b: "...c5 hitting d4 and ...Qb6 hitting b2 are the most testing.", wt: 2 },
    { n: 'London System (…Nf6)', m: 'd4 Nf6 Bf4', f: 'op-london', i: "The London against the Indian setups.", w: "e3, Nf3, c3, Be2/Bd3, h3 (keeps the bishop safe), O-O.", b: "...c5, ...Qb6 or a King's Indian setup.", wt: 1 },
    { n: 'London System: Classical', m: 'd4 d5 Nf3 Nf6 Bf4', f: 'op-london', i: "Same London setup after knights developed.", w: "e3, c3, Bd3, Nbd2, O-O, Ne5.", b: "...c5, ...Nc6, ...Qb6 or ...Bf5 copying.", wt: 1 },
    { n: 'Colle System', m: 'd4 d5 Nf3 Nf6 e3', f: 'op-london', i: "A solid system: White prepares e4 with Bd3, Nbd2, O-O, c3.", w: "e4 break, then a kingside attack.", b: "...c5, ...Nc6 and develop the c8 bishop before ...e6 if possible.", wt: 1 },
    { n: 'Veresov Attack', m: 'd4 d5 Nc3 Nf6 Bg5', f: 'op-d4', i: "Quick development and a possible f3 + e4 center.", w: "f3 and e4, Qd2, O-O-O.", b: "...Nbd7, ...c5, ...e6 — solid central play.", wt: 0.4 },
    { n: 'Indian Defense', m: 'd4 Nf6', f: 'op-d4', i: "Black controls e4 with a piece instead of a pawn — flexible and hypermodern.", w: "c4 (main lines), Nf3, Bf4 (London) or Bg5 (Trompowsky).", b: "Choose: ...g6 (King's Indian/Grünfeld), ...e6 (Nimzo/Queen's Indian), ...c5 (Benoni/Benko).", wt: 3 },
    { n: 'Indian Defense: Normal', m: 'd4 Nf6 c4', f: 'op-d4', i: "White grabs more central space with c4.", w: "Nc3 and e4 if allowed; or Nf3/g3.", b: "...e6, ...g6 or ...c5.", wt: 3 },
    { n: "King's Indian Defense", m: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', f: 'op-kid', i: "Black lets White build a big center, castles, then attacks it with ...e5 (or ...c5). A fighting opening: often White attacks on the queenside, Black on the kingside.", w: "Nf3, Be2, O-O, then d5 and the queenside push c5.", b: "...O-O, ...e5, and after d5: ...Ne8, ...f5, ...f4, ...g5 — a kingside pawn storm.", wt: 1.5 },
    { n: 'Grünfeld Defense', m: 'd4 Nf6 c4 g6 Nc3 d5', f: 'op-grunfeld', i: "Black hits the center immediately. After cxd5 Nxd5 e4 Nxc3 bxc3 White has a big center that Black attacks with ...c5 and ...Bg7.", w: "A strong center; keep it protected and push d5 at the right time.", b: "Pressure d4 with ...Bg7, ...c5, ...Nc6, ...Qa5.", wt: 1 },
    { n: 'Nimzo-Indian Defense', m: 'd4 Nf6 c4 e6 Nc3 Bb4', f: 'op-nimzo', i: "The bishop pins the knight to stop e4. Black is willing to give the bishop for the knight to double White's pawns.", w: "Qc2, e3 or a3 — avoid doubled pawns or accept them for the bishop pair.", b: "...O-O, ...d5/...c5 or ...b6 + ...Bb7 controlling e4.", wt: 1.5 },
    { n: "Queen's Indian Defense", m: 'd4 Nf6 c4 e6 Nf3 b6', f: 'op-nimzo', i: "Black fights for e4 from the side with ...Bb7.", w: "g3 + Bg2 to neutralize the b7 bishop.", b: "...Bb7 (or ...Ba6), ...Be7, ...O-O, ...d5/...c5.", wt: 1 },
    { n: 'Catalan Opening', m: 'd4 Nf6 c4 e6 g3', f: 'op-catalan', i: "White combines the Queen's Gambit with a fianchettoed bishop on g2 that x-rays Black's queenside.", w: "Bg2, Nf3, O-O, Qc2 — long-term pressure on the long diagonal.", b: "...d5, ...Be7, ...O-O; ...dxc4 and try to hold or return the pawn.", wt: 1 },
    { n: 'Benoni Defense', m: 'd4 Nf6 c4 c5 d5 e6', f: 'op-benoni', i: "Black accepts less space for a dynamic queenside majority and active pieces.", w: "Nc3, e4, Nf3, Be2 — use the space and push e5 at the right moment.", b: "...exd5, ...d6, ...g6, ...Bg7 and play ...a6/...b5.", wt: 0.7 },
    { n: 'Benko Gambit', m: 'd4 Nf6 c4 c5 d5 b5', f: 'op-benoni', i: "Black gives a pawn for long-lasting pressure on the a- and b-files.", w: "Take the pawn and consolidate — then your extra pawn wins endgames.", b: "...a6, ...Bxa6, ...g6, ...Bg7, rooks to a8/b8 — pressure forever.", wt: 0.5 },
    { n: 'Budapest Gambit', m: 'd4 Nf6 c4 e5', f: 'op-d4', i: "A surprise pawn sacrifice aimed at quick piece play.", w: "dxe5 Ng4 then Bf4/Nf3 — keep or return the pawn calmly.", b: "...Ng4, ...Nc6, ...Bb4+ — regain the e5 pawn with activity.", wt: 0.3 },
    { n: 'Trompowsky Attack', m: 'd4 Nf6 Bg5', f: 'op-d4', i: "White threatens to double Black's pawns with Bxf6.", w: "Bxf6 or e3/Nd2 — avoid theory, play the position.", b: "...Ne4 or ...e6 or ...d5 — all fine.", wt: 0.5 },
    { n: 'Dutch Defense', m: 'd4 f5', f: 'op-dutch', i: "Black controls e4 with a pawn and prepares a kingside attack — at the cost of a slightly weaker king.", w: "g3 + Bg2 (fianchetto) is the main plan; or the sharp Staunton Gambit e4.", b: "Stonewall (...e6, ...d5, ...c6) or Leningrad (...g6, ...Bg7) setups.", wt: 0.5 },

    // ---------- Flank openings ----------
    { n: 'English Opening', m: 'c4', f: 'op-english', i: "White controls d5 from the side. Often leads to a reversed Sicilian with an extra tempo.", w: "Nc3, g3, Bg2 — control the light squares, then a queenside expansion.", b: "...e5 (Reversed Sicilian), ...c5 (Symmetrical) or ...Nf6.", wt: 1.5 },
    { n: 'English: Reversed Sicilian', m: 'c4 e5', f: 'op-english', i: "Black takes the center; White plays a Sicilian with an extra move.", w: "Nc3, g3, Bg2, d3 — pressure on the light squares.", b: "...Nf6, ...Nc6, ...Bb4/...d5 — central play.", wt: 1 },
    { n: 'English: Symmetrical', m: 'c4 c5', f: 'op-english', i: "Black mirrors White. A strategic, maneuvering game.", w: "Nc3, g3, Bg2, Nf3 and d4 at the right moment.", b: "Copy for a while, but be the first to strike in the center.", wt: 0.7 },
    { n: 'Réti Opening', m: 'Nf3 d5 c4', f: 'op-english', i: "White attacks the center from the flanks with a knight and the c-pawn.", w: "g3, Bg2, O-O, b3 — flexible pressure.", b: "...e6, ...Nf6, ...Be7 or ...d4 to grab space.", wt: 1 },
    { n: 'Zukertort Opening', m: 'Nf3', f: 'op-english', i: "A flexible developing move that keeps all options open.", w: "Transpose to d4 or c4 openings, or play g3 + Bg2.", b: "...d5, ...Nf6 or ...c5 — anything classical works.", wt: 1.5 },
    { n: "Bird's Opening", m: 'f4', f: 'op-english', i: "White controls e5 with a pawn, like a reversed Dutch.", w: "Nf3, e3, b3 + Bb2 aimed at the kingside.", b: "...d5 and ...g6, or the From's Gambit ...e5!?", wt: 0.3 },
    { n: "King's Fianchetto Opening", m: 'g3', f: 'op-english', i: "White puts the bishop on the long diagonal first.", w: "Bg2, Nf3, O-O, d3/c4 — flexible.", b: "Take the center: ...d5, ...e5.", wt: 0.5 },
    { n: 'Nimzo-Larsen Attack', m: 'b3', f: 'op-english', i: "The queen's bishop goes to b2 to control the long diagonal and e5.", w: "Bb2, e3, Nf3 — pressure on e5 and the kingside.", b: "...e5 + ...Nc6 or ...d5 — simple central play.", wt: 0.3 }
  ];

  // Build a lookup: sequence string -> entries, continuation map.
  function seqKey(arr) { return arr.join(' '); }

  const Book = {
    list: OPENINGS,
    // Deepest named opening matching the start of the game
    identify(sans) {
      let best = null;
      for (const o of OPENINGS) {
        const mv = o.m.split(' ');
        if (mv.length > sans.length) continue;
        let ok = true;
        for (let i = 0; i < mv.length; i++) if (mv[i] !== sans[i]) { ok = false; break; }
        if (ok && (!best || mv.length > best.m.split(' ').length)) best = o;
      }
      return best;
    },
    // Is the exact sequence still "theory" (a prefix of some book line)?
    inBook(sans) {
      const k = seqKey(sans);
      if (!sans.length) return true;
      return OPENINGS.some(o => o.m === k || o.m.startsWith(k + ' '));
    },
    // Book moves from here: [{san, weight, names:[...]}]
    continuations(sans) {
      const k = seqKey(sans), map = {};
      for (const o of OPENINGS) {
        const mv = o.m.split(' ');
        if (mv.length <= sans.length) continue;
        if (sans.length && !o.m.startsWith(k + ' ')) continue;
        const next = mv[sans.length];
        if (!map[next]) map[next] = { san: next, weight: 0, names: [], best: null };
        const e = map[next];
        e.weight += (o.wt == null ? 1 : o.wt);
        // name of the opening reached soonest after this move
        if (!e.best || mv.length < e.best.m.split(' ').length) e.best = o;
        e.names.push(o.n);
      }
      return Object.values(map).sort((a, b) => b.weight - a.weight);
    },
    // Exact entry that ends at this move (if the last move created a new named line)
    exact(sans) { const k = seqKey(sans); return OPENINGS.find(o => o.m === k) || null; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Book;
  G.Book = Book;
})(typeof self !== 'undefined' ? self : globalThis);
