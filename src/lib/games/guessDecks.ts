// Guess!'s decks: the words a round draws from. Every word here is our own,
// written for SOW: no other game's cards. Bundled with the app, so a round
// needs no connection.

type GuessDeck = {
  id: string;
  title: string;
  /** One line under the title, on the deck's tile. */
  blurb: string;
  words: readonly string[];
};

export const GUESS_DECKS = [
  {
    id: "bible-people",
    title: "Bible people",
    blurb: "From Adam to Paul.",
    words: [
      "Adam", "Eve", "Noah", "Abraham", "Sarah", "Isaac", "Jacob", "Joseph", "Moses", "Aaron",
      "Miriam", "Joshua", "Rahab", "Gideon", "Samson", "Ruth", "Naomi", "Boaz", "Hannah", "Samuel",
      "King Saul", "King David", "Goliath", "Jonathan", "Solomon", "Elijah", "Elisha", "Jonah", "Daniel", "Esther",
      "Job", "Isaiah", "Jeremiah", "Nehemiah", "Mary", "Mary Magdalene", "John the Baptist", "Peter", "Andrew", "Matthew",
      "Thomas", "Judas", "Zacchaeus", "Lazarus", "Martha", "Nicodemus", "Paul", "Barnabas", "Timothy", "Lydia",
      "Stephen", "Pontius Pilate",
    ],
  },
  {
    id: "bible-places",
    title: "Bible places",
    blurb: "Gardens, seas, cities and mountains.",
    words: [
      "Garden of Eden", "Tower of Babel", "Mount Ararat", "Canaan", "Egypt", "Red Sea", "Mount Sinai", "Jericho", "Jordan River", "Jerusalem",
      "Bethlehem", "Nazareth", "Sea of Galilee", "Capernaum", "Bethany", "Samaria", "Mount of Olives", "Gethsemane", "Golgotha", "Emmaus",
      "Road to Damascus", "Antioch", "Corinth", "Ephesus", "Rome", "Philippi", "Athens", "Patmos", "Nineveh", "Babylon",
      "Mount Carmel", "Bethel", "Hebron", "Goshen", "Sodom", "Joppa", "Cana", "The upper room", "The temple", "The lions' den",
      "The empty tomb", "The fiery furnace", "Noah's ark", "The manger", "The wilderness",
    ],
  },
  {
    id: "church-life",
    title: "Church life",
    blurb: "Sundays, small groups and camp.",
    words: [
      "Sunday service", "Offering bag", "Communion", "Baptism", "Worship band", "Worship leader", "Choir", "Hymn book", "Bible study", "Small group",
      "Prayer meeting", "Youth group", "Kids' church", "Church camp", "Retreat", "Sermon", "Pastor", "Usher", "Welcome team", "Name tag",
      "Projector", "Lyrics on the screen", "Microphone", "Drum kit", "Acoustic guitar", "Keyboard", "Morning tea", "Sausage sizzle", "Potluck", "Church car park",
      "Mission trip", "Testimony", "Benediction", "Amen", "Hallelujah", "Christmas carols", "Easter egg hunt", "Nativity play", "Memory verse", "Quiet time",
      "Devotional", "Prayer request", "Sound desk", "Stacking chairs", "Church newsletter", "Coffee after church",
    ],
  },
  {
    id: "animals",
    title: "Animals",
    blurb: "Act them, make the noise, describe them.",
    words: [
      "Elephant", "Giraffe", "Kangaroo", "Koala", "Platypus", "Wombat", "Emu", "Kookaburra", "Crocodile", "Penguin",
      "Dolphin", "Shark", "Octopus", "Jellyfish", "Lion", "Tiger", "Zebra", "Monkey", "Gorilla", "Sloth",
      "Panda", "Camel", "Horse", "Donkey", "Sheep", "Goat", "Pig", "Cow", "Chicken", "Duck",
      "Owl", "Eagle", "Parrot", "Flamingo", "Peacock", "Snake", "Frog", "Turtle", "Snail", "Butterfly",
      "Bee", "Spider", "Ant", "Rabbit", "Hedgehog", "Squirrel", "Bat", "Whale", "Seal", "Crab",
    ],
  },
  {
    id: "food",
    title: "Food",
    blurb: "Breakfast, lunch, dinner and dessert.",
    words: [
      "Pizza", "Sushi", "Spaghetti", "Hamburger", "Hot dog", "Meat pie", "Sausage roll", "Lamington", "Pavlova", "Fairy bread",
      "Anzac biscuit", "Fish and chips", "Fried rice", "Dumplings", "Ramen", "Kimchi", "Tacos", "Burrito", "Pancakes", "Waffles",
      "Toast", "Boiled egg", "Bacon", "Cereal", "Porridge", "Banana", "Watermelon", "Mango", "Pineapple", "Strawberry",
      "Apple", "Lemon", "Avocado", "Corn on the cob", "Popcorn", "Ice cream", "Chocolate", "Cupcake", "Birthday cake", "Doughnut",
      "Croissant", "Cheese", "Milkshake", "Bubble tea", "Hot chips", "Salad", "Soup", "Curry",
    ],
  },
  {
    id: "act-it-out",
    title: "Act it out",
    blurb: "No talking for the clue-givers.",
    words: [
      "Swimming", "Brushing your teeth", "Riding a bike", "Skipping rope", "Juggling", "Fishing", "Surfing", "Skiing", "Playing guitar", "Playing drums",
      "Conducting an orchestra", "Painting a wall", "Mowing the lawn", "Washing the dishes", "Ironing", "Taking a selfie", "Sneezing", "Yawning", "Snoring", "Crying",
      "Laughing", "Dancing", "Ballet", "Karate", "Boxing", "Golf", "Bowling", "Basketball", "Soccer", "Tennis",
      "Rowing a boat", "Climbing a ladder", "Walking a dog", "Milking a cow", "Flying a kite", "Blowing bubbles", "Typing", "Texting", "Driving a car", "Changing a nappy",
      "Making the bed", "Baking a cake", "Chopping wood", "Hula hoop", "Limbo", "Lifting weights", "Slipping on a banana",
    ],
  },
  {
    id: "famous-places",
    title: "Famous places",
    blurb: "Landmarks, cities and wonders.",
    words: [
      "Sydney Opera House", "Harbour Bridge", "Uluru", "Great Barrier Reef", "Bondi Beach", "Eiffel Tower", "Big Ben", "Statue of Liberty", "Great Wall of China", "The pyramids",
      "Taj Mahal", "Colosseum", "Leaning Tower of Pisa", "Mount Everest", "Niagara Falls", "Grand Canyon", "Golden Gate Bridge", "Times Square", "Hollywood", "Machu Picchu",
      "Stonehenge", "Buckingham Palace", "Mount Fuji", "Antarctica", "Amazon rainforest", "Sahara Desert", "North Pole", "Venice", "Paris", "London",
      "New York", "Tokyo", "Seoul", "Hong Kong", "Singapore", "Petra", "Angkor Wat", "Hawaii", "Las Vegas", "Dubai",
      "The Moon", "Bali", "Twelve Apostles", "Mount Kosciuszko", "Rio de Janeiro",
    ],
  },
  {
    id: "everyday-objects",
    title: "Everyday things",
    blurb: "Around the house and in your bag.",
    words: [
      "Toothbrush", "Umbrella", "Scissors", "Stapler", "Remote control", "Phone charger", "Backpack", "Sunglasses", "Wallet", "Keys",
      "Pillow", "Blanket", "Alarm clock", "Kettle", "Toaster", "Microwave", "Fridge", "Washing machine", "Vacuum cleaner", "Broom",
      "Bucket", "Ladder", "Hammer", "Torch", "Candle", "Mirror", "Hairdryer", "Comb", "Sock", "Shoelace",
      "Teapot", "Mug", "Chopsticks", "Plate", "Rubbish bin", "Light bulb", "Ceiling fan", "Clothes peg", "Coat hanger", "Paper clip",
      "Rubber band", "Sticky tape", "Pencil", "Eraser", "Calculator", "Headphones", "Laptop", "Television", "Doorbell", "Letterbox",
      "Trampoline", "Wheelbarrow",
    ],
  },
] as const satisfies readonly GuessDeck[];

export type GuessDeckId = (typeof GUESS_DECKS)[number]["id"];

export const isGuessDeckId = (value: unknown): value is GuessDeckId => GUESS_DECKS.some((deck) => deck.id === value);

export const guessDeck = (id: GuessDeckId): GuessDeck => GUESS_DECKS.find((deck) => deck.id === id) ?? GUESS_DECKS[0];
