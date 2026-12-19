/* Labirynt Sokobana — 20 ręcznie zaprojektowanych i zweryfikowanych (BFS) poziomów + zdjęcia w bramie */
(function () {
  "use strict";

  window.SOKOBAN_GATE_PHOTOS = [
    { id: 1, src: "assets/photos/photo1.jpg", focalX: 0.5, focalY: 0.38 },
    { id: 2, src: "assets/photos/photo2.jpg", focalX: 0.5, focalY: 0.20 },
    { id: 3, src: "assets/photos/photo3.jpg", focalX: 0.5, focalY: 0.42 },
    { id: 4, src: "assets/photos/photo4.jpg", focalX: 0.5, focalY: 0.42 },
    { id: 5, src: "assets/photos/photo5.jpg", focalX: 0.5, focalY: 0.22 },
    { id: 6, src: "assets/photos/photo6.jpg", focalX: 0.5, focalY: 0.45 },
    { id: 7, src: "assets/photos/photo7.jpg", focalX: 0.5, focalY: 0.42 },
    { id: 8, src: "assets/photos/photo8.png", focalX: 0.5, focalY: 0.35 },
    { id: 9, src: "assets/photos/photo9.jpg", focalX: 0.5, focalY: 0.32 },
    { id: 10, src: "assets/photos/photo10.jpg", focalX: 0.5, focalY: 0.52 },
    { id: 11, src: "assets/photos/photo11.jpg", focalX: 0.5, focalY: 0.52 }
  ];

  window.SOKOBAN_LEVELS = [
    {
      id: 1,
      name: "Ciasna Śluza",
      difficulty: "Średni",
      optimalMoves: 15,
      optimalPushes: 8,
      clue: "Korytarze są ciasne — przesuwaj skrzynie w odpowiedniej kolejności, aby nie zablokować sobie wyjścia.",
      grid: [
        "###########",
        "#@  #     #",
        "# BB# BB  #",
        "#  B#  B# #",
        "##B ##B#  #",
        "#  B   B# #",
        "#   #  B  #",
        "#  ### #B #",
        "#     #  E#",
        "###########"
      ]
    },
    {
      id: 2,
      name: "Pierwszy Rygiel",
      difficulty: "Średni",
      optimalMoves: 24,
      optimalPushes: 3,
      clue: "Dociśnij przełącznik skrzynią, aby otworzyć bramę wyjściową, i obejdź labirynt dookoła.",
      grid: [
        "##########",
        "#   ##  E#",
        "#@B B  #B#",
        "# # ## B #",
        "#  O   # #",
        "# ### ## #",
        "#        #",
        "##########"
      ]
    },
    {
      id: 3,
      name: "Zamek Boczny",
      difficulty: "Średni",
      optimalMoves: 28,
      optimalPushes: 10,
      clue: "Dwa przełączniki leżą blisko siebie — nie wepchnij skrzyni w ślepy zaułek, zanim oczyścisz środek.",
      grid: [
        "##########",
        "#   #   E#",
        "#@B B # ##",
        "# # # #  #",
        "#  OBO   #",
        "# # # ## #",
        "#   B    #",
        "##########"
      ]
    },
    {
      id: 4,
      name: "Strażnik Bramy",
      difficulty: "Średni+",
      optimalMoves: 31,
      optimalPushes: 7,
      clue: "Aktywuj oba przełączniki i zachowaj wolne przejście w stronę wyjścia.",
      grid: [
        "#########",
        "#  #   E#",
        "#@B B #B#",
        "# #O# B #",
        "#   #O  #",
        "#  B  # #",
        "#     # #",
        "#########"
      ]
    },
    {
      id: 5,
      name: "Dwie Zapadki",
      difficulty: "Trudny",
      optimalMoves: 33,
      optimalPushes: 7,
      clue: "Masz tylko trzy skrzynie i wąskie przejścia — zaplanuj, którą skrzynię posłać na dół.",
      grid: [
        "#########",
        "#  ### E#",
        "#@ B   ##",
        "# #B# B #",
        "#  O  # #",
        "### #   #",
        "#   O   #",
        "#########"
      ]
    },
    {
      id: 6,
      name: "Wąska Śluza",
      difficulty: "Trudny",
      optimalMoves: 34,
      optimalPushes: 9,
      clue: "Dolny korytarz pozwala zawrócić — wykorzystaj go, by podejść do skrzyń z właściwej strony.",
      grid: [
        "##########",
        "#   #   E#",
        "#@B # B ##",
        "# #B#B#  #",
        "#  O  O  #",
        "## # ### #",
        "#  B     #",
        "##########"
      ]
    },
    {
      id: 7,
      name: "Skarbiec Trzech",
      difficulty: "Trudny",
      optimalMoves: 38,
      optimalPushes: 10,
      clue: "Trzy przełączniki wymagają dokładnej kolejności — zostaw sobie drogę powrotną do bramy.",
      grid: [
        "##########",
        "#  #    E#",
        "#@B B B ##",
        "# #O#O#  #",
        "#   B   ##",
        "# # #O#  #",
        "#        #",
        "##########"
      ]
    },
    {
      id: 8,
      name: "Kręty Labirynt",
      difficulty: "Trudny+",
      optimalMoves: 43,
      optimalPushes: 8,
      clue: "Każda z trzech skrzyń musi trafić na przełącznik — ani jedna nie może utknąć przy ścianie.",
      grid: [
        "###########",
        "#   ##   E#",
        "#@B  B # ##",
        "# #O##   ##",
        "#   B O# ##",
        "# ## #O# ##",
        "#        ##",
        "###########"
      ]
    },
    {
      id: 9,
      name: "Filary Labiryntu",
      difficulty: "Ekspert",
      optimalMoves: 64,
      optimalPushes: 17,
      clue: "Wykorzystuj filary jako punkty manewrowe i uważaj, by nie zatarasować prawego przejścia.",
      grid: [
        "##########",
        "#   ##  E#",
        "#@B B  #B#",
        "# #O##   #",
        "#  B  O# #",
        "# ## #O  #",
        "#   B    #",
        "##########"
      ]
    },
    {
      id: 10,
      name: "Wielka Ucieczka",
      difficulty: "Ekspert",
      optimalMoves: 72,
      optimalPushes: 12,
      clue: "Ostatnia próba z podstawowej serii: trzy skrzynie, trzy zamki i długi manewr wokół kolumn.",
      grid: [
        "##########",
        "#   ##  E#",
        "#@B B  # #",
        "# #O## # #",
        "#  B  O# #",
        "# ## #O  #",
        "#        #",
        "##########"
      ]
    },
    {
      id: 11,
      name: "Podziemna Galeria",
      difficulty: "Trudny",
      optimalMoves: 50,
      optimalPushes: 10,
      clue: "Długa galeria z trzema zamkami — zaplanuj kolejność, zanim odetniesz przejście na wschód.",
      grid: [
        "############",
        "#   ##    E#",
        "#@B   B ## #",
        "# #O## B # #",
        "#  # O   # #",
        "# ## #O### #",
        "#    #     #",
        "############"
      ]
    },
    {
      id: 12,
      name: "Katakumby",
      difficulty: "Trudny",
      optimalMoves: 56,
      optimalPushes: 9,
      clue: "Wyjście kryje się po przeciwnej stronie — uważaj, by nie zablokować lewej komnaty.",
      grid: [
        "############",
        "#E #    #  #",
        "#O # ## B @#",
        "#B B #  ## #",
        "# ##   #   #",
        "#   O#   #O#",
        "# ##   #   #",
        "############"
      ]
    },
    {
      id: 13,
      name: "Labirynt Krzyża",
      difficulty: "Trudny",
      optimalMoves: 61,
      optimalPushes: 17,
      clue: "Centralne skrzyżowanie jest kluczem — przeprowadź skrzynie wokół filarów bez utknięcia.",
      grid: [
        "############",
        "#E O#  BO  #",
        "#   # ## # #",
        "# #     B# #",
        "#   ## #   #",
        "# #   B# #@#",
        "#   # O    #",
        "############"
      ]
    },
    {
      id: 14,
      name: "Kryjówka Rygli",
      difficulty: "Trudny",
      optimalMoves: 62,
      optimalPushes: 9,
      clue: "Cztery skrzynie i cztery przełączniki — każdy narożnik bez płyty to pułapka.",
      grid: [
        "###########",
        "#E  ##    #",
        "# #  BO#B #",
        "#  O##   @#",
        "# # B  ## #",
        "#B  ##    #",
        "#O     # O#",
        "###########"
      ]
    },
    {
      id: 15,
      name: "Królewski Skarbiec",
      difficulty: "Bardzo trudny",
      optimalMoves: 66,
      optimalPushes: 10,
      clue: "Cztery rygle w ciasnych niszach — najpierw uporządkuj środek, zanim domkniesz boki.",
      grid: [
        "###########",
        "#@  ##   E#",
        "# #    ## #",
        "#B B## OB #",
        "# #O   ## #",
        "#OB ##    #",
        "#    O #  #",
        "###########"
      ]
    },
    {
      id: 16,
      name: "Bastion Kolumn",
      difficulty: "Bardzo trudny",
      optimalMoves: 67,
      optimalPushes: 11,
      clue: "Dolne skrzynie muszą pokonać długą drogę wokół filarów, zanim dotrzesz do bramy.",
      grid: [
        "###########",
        "#E #   #  #",
        "#  # #   @#",
        "#    # ## #",
        "## #BO   B#",
        "#  # ##B# #",
        "#     O #O#",
        "###########"
      ]
    },
    {
      id: 17,
      name: "Korytarz Cieni",
      difficulty: "Bardzo trudny",
      optimalMoves: 67,
      optimalPushes: 11,
      clue: "Symetryczne korytarze mylą — pilnuj kolejności odblokowywania dolnego przełącznika.",
      grid: [
        "############",
        "#@   ##   E#",
        "# ##    ## #",
        "#  B ##B   #",
        "# ##   O## #",
        "#    #B   O#",
        "### O#  ####",
        "############"
      ]
    },
    {
      id: 18,
      name: "Cztery Komory",
      difficulty: "Bardzo trudny",
      optimalMoves: 70,
      optimalPushes: 18,
      clue: "Cztery połączone sale i aż 18 koniecznych pchnięć — nie marnuj miejsca manewrowego.",
      grid: [
        "###########",
        "#@   #   E#",
        "# ##B# ##O#",
        "#       O #",
        "# ## # ## #",
        "#   B# B  #",
        "#O #   #  #",
        "###########"
      ]
    },
    {
      id: 19,
      name: "Cytadela",
      difficulty: "Bardzo trudny",
      optimalMoves: 73,
      optimalPushes: 16,
      clue: "Dwa przełączniki leżą obok siebie w prawym dolnym rogu — zaplanuj kolejność ich zajmowania.",
      grid: [
        "###########",
        "#   #    E#",
        "#@  # # # #",
        "# ##OB  # #",
        "# B  ##   #",
        "# ## B  # #",
        "#    #  OO#",
        "###########"
      ]
    },
    {
      id: 20,
      name: "Ostateczna Próba",
      difficulty: "Bardzo trudny",
      optimalMoves: 93,
      optimalPushes: 17,
      clue: "Finałowe wyzwanie: cztery skrzynie, cztery rygle i niemal sto ruchów do wolności.",
      grid: [
        "############",
        "#@  ##   OE#",
        "# #O  O# # #",
        "# B ##   # #",
        "# #B   # B #",
        "#   ## B # #",
        "# #O   #   #",
        "############"
      ]
    }
  ];
})();
