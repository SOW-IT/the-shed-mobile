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
      "Job", "Isaiah", "Jeremiah", "Nehemiah", "Mary", "Deborah", "John the Baptist", "Peter", "Andrew", "Matthew",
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
    id: "bible-stories",
    title: "Bible stories",
    blurb: "What happened, from Creation to Pentecost.",
    words: [
      "Creation", "The forbidden fruit", "Cain and Abel", "The flood", "Jacob's ladder", "Joseph's colourful coat", "Moses in the basket", "The burning bush", "The ten plagues", "Parting of the sea",
      "Manna from heaven", "The golden calf", "The Ten Commandments", "The talking donkey", "Crossing the Jordan", "Walls falling down", "David and Goliath", "Samson's hair", "Chariot of fire", "Writing on the wall",
      "Jonah and the big fish", "Pillar of salt", "Rebuilding the wall", "Solomon and the baby", "Jesus in the temple", "Jesus is baptised", "Water into wine", "The great catch of fish", "Sermon on the mount", "Calming the storm",
      "Walking on water", "Feeding the five thousand", "Healing the blind man", "Lowered through the roof", "Raising Lazarus", "The good Samaritan", "The prodigal son", "The lost sheep", "House on the rock", "Sowing seeds",
      "Zacchaeus in the tree", "Palm Sunday", "Washing feet", "The Last Supper", "The kiss of Judas", "The rooster crows", "The crucifixion", "The resurrection", "Doubting Thomas", "Jesus goes up to heaven",
      "Pentecost", "Singing in prison", "Shipwreck", "Elijah and the ravens", "Fire from heaven", "Escape from Egypt", "Hannah's prayer", "David the shepherd boy", "The widow's offering", "Esther saves her people",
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
    id: "christmas",
    title: "Christmas",
    blurb: "Carols, cricket and the first Christmas.",
    words: [
      "Wise men", "Shepherds", "Star of Bethlehem", "Christmas tree", "Tinsel", "Bon-bon", "Stocking", "Gingerbread house", "Boxing Day", "Advent calendar",
      "Angel", "No room at the inn", "Baby Jesus", "Frankincense", "Christmas lights", "Candy cane", "Wrapping paper", "Christmas lunch", "Prawns on the barbie", "Christmas pudding",
      "Mince pie", "Secret Santa", "Santa's sleigh", "Reindeer", "Elf", "Snow globe", "Carols by Candlelight", "Christmas Eve", "Christmas Day", "Wreath",
      "Bauble", "Nutcracker", "Glazed ham", "Cherries", "Christmas in July", "Backyard cricket", "Gift tag", "Christmas jumper", "Rudolph", "Swaddling clothes",
      "Journey to Bethlehem", "Silent Night", "Jingle Bells", "Away in a Manger", "Paper crown", "Leftovers", "Wish list", "Gold", "Myrrh", "Christmas card",
      "Summer holidays", "Christmas at the beach", "Unwrapping presents", "Mary and Joseph", "Pine cone", "Holly", "Christmas party", "Last-minute shopping", "Santa's workshop", "Family photo",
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
      "Cat", "Dog", "Mouse", "Hamster", "Goldfish", "Bear", "Echidna", "Fox", "Wolf", "Deer",
      "Hippo", "Rhino", "Cheetah", "Ostrich", "Swan", "Seagull", "Pelican", "Lizard", "Starfish", "Ladybird",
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
      "Brushing your teeth", "Riding a bike", "Skipping rope", "Juggling", "Fishing", "Playing guitar", "Playing drums", "Conducting an orchestra", "Painting a wall", "Mowing the lawn",
      "Washing the dishes", "Ironing", "Taking a selfie", "Sneezing", "Yawning", "Snoring", "Crying", "Laughing", "Dancing", "Ballet",
      "Rowing a boat", "Climbing a ladder", "Walking a dog", "Milking a cow", "Flying a kite", "Blowing bubbles", "Typing", "Texting", "Driving a car", "Changing a nappy",
      "Making the bed", "Baking a cake", "Chopping wood", "Hula hoop", "Limbo", "Lifting weights", "Slipping on a banana", "Coughing", "Sleeping", "Hiccuping",
      "Stretching", "Shivering", "Clapping", "Whistling", "Waving", "Hugging", "Tiptoeing", "Crawling", "Jumping", "Hopping",
      "Marching", "Sneaking", "Eating spaghetti", "Drinking through a straw", "Blowing out candles", "Opening a present", "Brushing your hair", "Tying your shoelaces", "Reading a book", "Praying",
      "Singing", "Whispering", "Sweeping the floor", "Hanging out the washing", "Climbing a tree", "Getting a haircut", "Taking a shower", "Putting on a jumper", "Walking on ice", "Carrying a heavy box",
    ],
  },
  {
    id: "sports",
    title: "Sports",
    blurb: "From the backyard to the Olympics.",
    words: [
      "Swimming", "Surfing", "Skiing", "Golf", "Bowling", "Basketball", "Soccer", "Tennis", "Boxing", "Karate",
      "Figure skating", "Ice hockey", "Cricket", "AFL", "Rugby", "Netball", "Volleyball", "Baseball", "Badminton", "Lacrosse",
      "Gymnastics", "Diving", "Water polo", "Snowboarding", "Skateboarding", "Rock climbing", "Archery", "Fencing", "Horse riding", "BMX",
      "Marathon", "High jump", "Long jump", "Pole vault", "Hurdles", "Relay race", "Javelin", "Shot put", "Wrestling", "Judo",
      "Taekwondo", "Cycling", "Kayaking", "Sailing", "Squash", "Triathlon", "Darts", "Lawn bowls", "Dodgeball", "Ultimate frisbee",
      "Touch football", "Curling", "Bobsleigh", "Ski jumping", "Tug of war", "Egg-and-spoon race", "Sack race", "Softball", "Speed skating", "Bodyboarding",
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
  {
    id: "everyday-life",
    title: "Everyday life",
    blurb: "Places, people and moments from a normal week.",
    words: [
      "Supermarket", "Checkout", "Shopping trolley", "Bus stop", "Train station", "Traffic jam", "Traffic lights", "Petrol station", "Car wash", "Post office",
      "Library", "Playground", "Swimming pool", "Hospital", "Dentist", "Doctor", "Hairdresser", "Bakery", "Café", "Food court",
      "Shopping centre", "Cinema", "Park", "Backyard", "Kitchen", "Bathroom", "Garage", "Classroom", "School bell", "Homework",
      "Lunchbox", "School uniform", "Teacher", "Bus driver", "Police officer", "Firefighter", "Postie", "Chef", "Nurse", "Lifeguard",
      "Delivery driver", "Barbecue", "Picnic", "Birthday party", "Sleepover", "Road trip", "Family dinner", "Shopping list", "Bin night", "Laundry basket",
      "Rainy day", "Heatwave", "Blackout", "Flat tyre", "Wi-Fi password", "Group chat", "Video call", "Monday morning", "Weekend", "Public holiday",
    ],
  },
  {
    id: "jobs",
    title: "Jobs",
    blurb: "Who does what, from the farm to outer space.",
    words: [
      "Plumber", "Electrician", "Farmer", "Pilot", "Vet", "Builder", "Astronaut", "Barista", "Zookeeper", "Magician",
      "Carpenter", "Mechanic", "Scientist", "Lawyer", "Judge", "Librarian", "Pharmacist", "Paramedic", "Surgeon", "Baker",
      "Butcher", "Gardener", "Cleaner", "Waiter", "Cashier", "Receptionist", "Tour guide", "Photographer", "Journalist", "Newsreader",
      "Architect", "Engineer", "Soldier", "Flight attendant", "Train driver", "Taxi driver", "Crane operator", "Miner", "Shearer", "Jockey",
      "Referee", "Personal trainer", "Dog groomer", "Locksmith", "Beekeeper", "Crossing guard", "Florist", "Tailor", "Optometrist", "Physio",
      "Actor", "Comedian", "Missionary", "Detective", "Security guard", "Real estate agent", "Accountant", "Park ranger", "Air traffic controller", "Game designer",
    ],
  },
  {
    id: "music",
    title: "Music",
    blurb: "Instruments, songs and the people who play them.",
    words: [
      "Piano", "Violin", "Trumpet", "Saxophone", "Didgeridoo", "Ukulele", "Harp", "Tambourine", "Xylophone", "Karaoke",
      "Cello", "Double bass", "Flute", "Clarinet", "Trombone", "Tuba", "French horn", "Bagpipes", "Accordion", "Harmonica",
      "Banjo", "Electric guitar", "Recorder", "Triangle", "Maracas", "Cymbals", "Bongos", "Pipe organ", "Conductor", "Rock star",
      "Opera", "Rapping", "Beatboxing", "Air guitar", "Metronome", "Sheet music", "Music stand", "Encore", "Standing ovation", "Busker",
      "Duet", "Lullaby", "National anthem", "Talent show", "DJ", "Record player", "Radio", "Music video", "Marching band", "Steel drum",
      "Glockenspiel", "Kazoo", "Music box", "Playlist", "Out of tune", "Music festival", "Orchestra", "Barbershop quartet", "Yodelling", "Drumsticks",
    ],
  },
  {
    id: "weather-nature",
    title: "Weather and nature",
    blurb: "Storms, seasons and the great outdoors.",
    words: [
      "Thunderstorm", "Hailstorm", "Tornado", "Fog", "Sunset", "Waterfall", "Bushfire", "Snowflake", "Earthquake", "Cave",
      "Sunrise", "Drizzle", "Flash flood", "Drought", "Cyclone", "Tsunami", "Icicle", "Frost", "Puddle", "Mud",
      "Gust of wind", "Avalanche", "Spring", "Summer", "Autumn", "Winter", "Falling leaves", "Forest", "Desert", "Ocean",
      "Waves", "Tide", "Coral reef", "Lake", "Pond", "Valley", "Cliff", "Gum tree", "Wildflowers", "Full moon",
      "Shooting star", "Milky Way", "Eclipse", "Aurora", "Geyser", "Sand dune", "Rock pool", "Glacier", "Iceberg", "Seashell",
      "Raincoat", "Gumboots", "Starry night", "Campfire", "Dust storm", "Weather forecast", "Bushwalk", "Sunshine", "Hill", "Blossom",
    ],
  },
  {
    id: "australian-things",
    title: "Australian things",
    blurb: "Thongs, utes and everything true blue.",
    words: [
      "Thongs", "Esky", "Ute", "Vegemite", "Hills Hoist", "Slip slop slap", "Drop bear", "Lolly bag", "Tim Tam", "Akubra",
      "Cork hat", "Boomerang", "Billycan", "Swag", "Outback", "Road train", "Bush dance", "Damper", "Pie floater", "Vanilla slice",
      "Snag", "Democracy sausage", "Footy tipping", "Grand final", "State of Origin", "Bathers", "G'day mate", "No worries", "She'll be right", "Arvo",
      "Mozzie", "Cane toad", "Swooping magpie", "Redback", "Huntsman", "Galah", "Bin chicken", "Zinc cream", "Between the flags", "Anzac Day",
      "Easter Show", "Milo", "Weet-Bix", "Ugg boots", "Opal", "Gold rush", "Daylight saving", "Wet season", "Big Banana", "Big Pineapple",
      "Roo crossing", "Flat white", "Smashed avo", "Aussie salute", "Bushranger", "Billabong", "Dunny", "Wattle", "Fair dinkum", "Cockatoo",
    ],
  },
  {
    id: "easy-words",
    title: "Easy words",
    blurb: "Short and simple, for kids and first-timers.",
    words: [
      "Aeroplane", "Boat", "Car", "Bus", "Train", "Truck", "Bicycle", "Helicopter", "Rocket", "Tractor",
      "Key", "Ambulance", "House", "Tree", "Flower", "Sun", "Star", "Rainbow", "Cloud", "Snowman",
      "Ball", "Kite", "Book", "Chair", "Table", "Bed", "Door", "Window", "Hat", "Shoe",
      "Cup", "Spoon", "Fork", "Bread", "Egg", "Balloon", "Teddy bear", "Robot", "Castle", "Crown",
      "Baby", "Pirate", "Clown", "Swing", "Slide", "Sandcastle", "Bridge", "Mountain", "Beach", "River",
      "Bath", "Bell", "Drum", "Present", "Lamp", "Lightning", "Volcano", "Island", "Fire", "Glasses",
    ],
  },
] as const satisfies readonly GuessDeck[];

type GuessDeckId = (typeof GUESS_DECKS)[number]["id"];

export const isGuessDeckId = (value: unknown): value is GuessDeckId => GUESS_DECKS.some((deck) => deck.id === value);

export const guessDeck = (id: GuessDeckId): GuessDeck => GUESS_DECKS.find((deck) => deck.id === id) ?? GUESS_DECKS[0];
