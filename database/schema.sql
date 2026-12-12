-- CinePulse v7: BookMyShow + IMDb + MakeMyTrip/RedBus Premium Template, Real Google/IMDb Ratings & Real Movie Thumbnails
DROP DATABASE IF EXISTS cinepulse_db;
CREATE DATABASE cinepulse_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cinepulse_db;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20) DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  status ENUM('ACTIVE', 'BLOCKED') NOT NULL DEFAULT 'ACTIVE',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE otp_verifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(150) NOT NULL,
  otp_code VARCHAR(6) NOT NULL,
  purpose ENUM('REGISTER', 'PAYMENT') NOT NULL DEFAULT 'REGISTER',
  expires_at DATETIME NOT NULL,
  is_used TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_email_purpose (email, purpose)
) ENGINE=InnoDB;

CREATE TABLE halls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hall_name VARCHAR(120) NOT NULL,
  city_name VARCHAR(80) NOT NULL,
  location_address VARCHAR(255) NOT NULL,
  latitude DECIMAL(10, 6) NOT NULL,
  longitude DECIMAL(10, 6) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE movies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  cast_info VARCHAR(200) DEFAULT '',
  genre VARCHAR(80) NOT NULL,
  duration_mins INT NOT NULL,
  release_year YEAR NOT NULL,
  imdb_rating DECIMAL(3, 1) DEFAULT 7.5,
  google_liked_pct TINYINT DEFAULT 85,
  box_office VARCHAR(60) DEFAULT '',
  synopsis TEXT NOT NULL,
  storyline TEXT NOT NULL,
  script_excerpt TEXT NOT NULL,
  thumbnail_url VARCHAR(255) NOT NULL,
  youtube_trailer_url VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE showtimes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  movie_id INT NOT NULL,
  hall_id INT NOT NULL,
  screen_name VARCHAR(60) NOT NULL,
  show_time DATETIME NOT NULL,
  total_seats INT NOT NULL DEFAULT 32,
  available_seats INT NOT NULL DEFAULT 32,
  ticket_price DECIMAL(8, 2) NOT NULL DEFAULT 250.00,
  CONSTRAINT fk_showtime_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  CONSTRAINT fk_showtime_hall FOREIGN KEY (hall_id) REFERENCES halls(id) ON DELETE CASCADE,
  CONSTRAINT chk_available_non_negative CHECK (available_seats >= 0)
) ENGINE=InnoDB;

CREATE TABLE reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  movie_id INT NOT NULL,
  user_id INT NOT NULL,
  review_type ENUM('movie', 'trailer') NOT NULL,
  rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_review_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
  CONSTRAINT fk_review_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_user_movie_review_type (user_id, movie_id, review_type)
) ENGINE=InnoDB;

CREATE TABLE bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL UNIQUE,
  payment_ref VARCHAR(40) NOT NULL,
  payment_method ENUM('UPI', 'CARD', 'NETBANKING') NOT NULL DEFAULT 'UPI',
  payment_status ENUM('PAID', 'REFUNDED') NOT NULL DEFAULT 'PAID',
  booking_status ENUM('CONFIRMED', 'CANCELLED') NOT NULL DEFAULT 'CONFIRMED',
  amount_paid DECIMAL(8, 2) NOT NULL,
  user_id INT NOT NULL,
  showtime_id INT NOT NULL,
  seat_number VARCHAR(10) NOT NULL,
  booked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_booking_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_showtime FOREIGN KEY (showtime_id) REFERENCES showtimes(id) ON DELETE CASCADE,
  UNIQUE KEY uq_showtime_seat (showtime_id, seat_number)
) ENGINE=InnoDB;

INSERT INTO halls (hall_name, city_name, location_address, latitude, longitude) VALUES
('INOX South City Mall', 'Kolkata', 'Prince Anwar Shah Rd, Jadavpur, Kolkata, WB', 22.501500, 88.361600),
('PVR Mani Square', 'Kolkata', '164/1 Maniktala Main Rd, EM Bypass, Kolkata, WB', 22.577600, 88.401400),
('SVF Cinemas Barasat', 'Kolkata', 'Jessore Rd, Champadali More, Barasat, WB', 22.722400, 88.481000),
('PVR ICON: Phoenix Palladium', 'Mumbai', 'Senapati Bapat Marg, Lower Parel, Mumbai, MH', 18.994900, 72.824600),
('INOX R-City Mall', 'Mumbai', 'LBS Marg, Ghatkopar West, Mumbai, MH', 19.099600, 72.916500),
('PVR Director''s Cut Ambience', 'Delhi', 'Nelson Mandela Marg, Vasant Kunj, New Delhi', 28.541900, 77.155300),
('PVR Orion Mall', 'Bengaluru', 'Dr Rajkumar Rd, Rajajinagar, Bengaluru, KA', 13.011000, 77.555000),
('AMB Cinemas Gachibowli', 'Hyderabad', 'Kothaguda Junction, Gachibowli, Hyderabad, TS', 17.458900, 78.363700);

INSERT INTO movies (title, cast_info, genre, duration_mins, release_year, imdb_rating, google_liked_pct, box_office, synopsis, storyline, script_excerpt, thumbnail_url, youtube_trailer_url) VALUES
(
  'Jawan',
  'Shah Rukh Khan, Nayanthara, Vijay Sethupathi',
  'Action / Thriller',
  169,
  2023,
  7.0,
  89,
  '₹1,148 Cr Worldwide',
  'A prison warden sets out on a high-octane mission with a team of fierce women to rectify wrongs in society.',
  'Azad, the charismatic jailer of a women''s prison, leads a covert vigilante squad of six wronged inmates to expose systemic corruption—from farmer debt traps to broken public hospitals. As elite officer Narmada tracks him down, Azad''s quest collides with Kaali, a ruthless arms dealer linked to Azad''s long-lost father, Captain Vikram Rathore.',
  'INT. MUMBAI METRO COACH - NIGHT

Emergency brakes SCREECH. Lights flicker.
AZAD (bandaged face, calm voice) picks up the intercom.

AZAD
I don''t want ransom. I want the Agriculture Minister
to clear every farmer''s debt before sunrise.

NARMADA (V.O. ON RADIO)
Who are you? What do you want?

AZAD (smiling)
Chahiye toh Alia Bhatt... par filhaal insaaf chahiye.',
  'https://i.ytimg.com/vi/COv52Qyctws/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=COv52Qyctws'
),
(
  'Pathaan',
  'Shah Rukh Khan, Deepika Padukone, John Abraham',
  'Action / Spy',
  146,
  2023,
  5.8,
  84,
  '₹1,050 Cr Worldwide',
  'An exiled Indian RAW agent races against time to stop a rogue mercenary group from unleashing a deadly threat.',
  'When Jim, a decorated former RAW operative turned bitter mercenary, plots to release a mutated smallpox weapon called Raktbeej over India, RAW calls back Pathaan and his JOCR unit. Spanning Dubai, Moscow, and Paris, Pathaan forms a risky alliance with ISI agent Rubina to stop Jim before the countdown hits zero.',
  'EXT. FROZEN LAKE BAIKAL, RUSSIA - DAY

Ice SHATTERS beneath roaring jetpacks.
PATHAAN slides across the glacier, locking eyes with JIM.

JIM
A soldier doesn''t ask what his country can do for him...

PATHAAN (cocking rifle)
Apni kursi ki peti baandh lo.
Mausam bigadne wala hai.',
  'https://i.ytimg.com/vi/vqu4z34wENw/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=vqu4z34wENw'
),
(
  '3 Idiots',
  'Aamir Khan, R. Madhavan, Sharman Joshi, Kareena Kapoor',
  'Comedy / Drama',
  170,
  2009,
  8.4,
  96,
  '₹460 Cr Worldwide',
  'Two friends embark on a quest for their lost college buddy who inspired them to think differently about life.',
  'Ten years after graduating from the Imperial College of Engineering, Farhan and Raju set off across North India to find Rancho, the brilliant classmate who challenged rote learning and Principal Virus''s rigid system. Along the road to Ladakh, they uncover the secret behind Rancho''s true identity and enduring motto: chase excellence, and success will follow.',
  'INT. ICE LECTURE HALL - DAY

PROFESSOR (stern)
Define a machine!

RANCHO (standing up, grinning)
Sir, anything that reduces human effort is a machine.
From a zip going up-down to a fan spinning above us!

PROFESSOR
Speak in textbook language!

RANCHO
All Izz Well, sir—samajhna zaroori hai, ratna nahi.',
  'https://i.ytimg.com/vi/K0eDlFX9GMc/hqdefault.jpg',
  'https://www.youtube.com/watch?v=K0eDlFX9GMc'
),
(
  'Dangal',
  'Aamir Khan, Fatima Sana Shaikh, Sanya Malhotra',
  'Sports / Biography',
  161,
  2016,
  8.3,
  95,
  '₹2,024 Cr Worldwide',
  'Former wrestler Mahavir Singh Phogat trains his daughters to become India''s first world-class female wrestlers.',
  'Forced to abandon his dream of winning international gold for India, amateur wrestler Mahavir Singh Phogat discovers raw wrestling talent in his daughters Geeta and Babita. Defying village prejudice, he transforms their backyard mud pit into a championship arena, guiding Geeta all the way to the 2010 Commonwealth Games final.',
  'INT. COMMONWEALTH GAMES ARENA - NIGHT

The clock ticks: 0:18 seconds left. GEETA trails by 3 points.
She scans the balcony—MAHAVIR''S seat is empty.

MAHAVIR (V.O. MEMORY)
Five-pointer mauka har baar nahi milta, beta.
Har baar bapu bachane nahi aayega.

GEETA exhales, grips her opponent, and launches a breathtaking 5-point throw. THE CROWD ERUPTS.',
  'https://i.ytimg.com/vi/x_7YlGv9u1g/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=x_7YlGv9u1g'
),
(
  'Stree 2',
  'Rajkummar Rao, Shraddha Kapoor, Pankaj Tripathi',
  'Horror / Comedy',
  149,
  2024,
  6.9,
  91,
  '₹875 Cr Worldwide',
  'The town of Chanderi faces a terrifying new headless entity called Sarkata, forcing Vicky and friends to reunite.',
  'Years after Stree vanished, Chanderi is haunted by Sarkata, a headless spirit abducting modern, independent women. Vicky, Bittu, Jana, and Rudra Bhaiya reunite with the mysterious woman from the past to decipher ancient scrolls and confront Sarkata in a hilarious, spine-chilling climax.',
  'EXT. CHANDERI ALLEYWAY - NIGHT

Mist rolls in. A lantern FLICKERS out.
VICKY, BITTU, and RUDRA freeze beside a painted wall.

RUDRA BHAIYA (whispering)
Pehle likha tha "O Stree Kal Aana".
Ab likhna padega "O Stree Raksha Karna"!

BITTU
Bhai, Sarkata sirf naam sunke nahi rukega—bhaag!',
  'https://i.ytimg.com/vi/KVnheXywIbY/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=KVnheXywIbY'
),
(
  'Animal',
  'Ranbir Kapoor, Anil Kapoor, Rashmika Mandanna, Bobby Deol',
  'Action / Drama',
  201,
  2023,
  6.2,
  83,
  '₹918 Cr Worldwide',
  'A son''s obsessive devotion to his emotionally distant father spirals into a violent underworld conflict.',
  'Ranvijay Singh grows up craving the approval of his workaholic industrialist father, Balbir. After an assassination attempt leaves Balbir critically wounded, Ranvijay returns from abroad and wages an all-out war against rival syndicate head Abrar Haque, pushing his family and sanity to the brink.',
  'INT. SWASTIK STEEL BOARDROOM - DAY

Heavy silence. RANVIJAY walks to the head of the table.

RANVIJAY (low, intense)
Papa par jisne haath uthaya hai,
usse dhoondhna police ka kaam nahi hai.

He slams the dossier shut.

RANVIJAY
Ab hisaab main khud karunga.',
  'https://i.ytimg.com/vi/Dydmpfo68DA/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=Dydmpfo68DA'
),
(
  'Zindagi Na Milegi Dobara',
  'Hrithik Roshan, Farhan Akhtar, Abhay Deol, Katrina Kaif',
  'Adventure / Drama',
  155,
  2011,
  8.2,
  94,
  '₹153 Cr Worldwide',
  'Three childhood friends take a bachelor road trip across Spain that transforms their lives and friendships.',
  'Before Kabir''s wedding, he reunites with workaholic Arjun and carefree poet Imraan for a three-week road trip through Spain. Each friend picks one adventure sport—deep-sea diving, skydiving, and running with the bulls—forcing them to confront hidden fears, heal old wounds, and rediscover how to live fully.',
  'EXT. COSTA BRAVA CLIFFSIDE - SUNSET

Wind rushes over the Mediterranean. ARJUN stares at the horizon.

LAILA
Seize the day, my friend. Pehle is din ko poori tarah jiyo,
phir chalis ke baare mein sochna.

IMRAAN (V.O. POEM)
Dilon mein tum apni betaabiyan leke chal rahe ho,
toh zinda ho tum.',
  'https://i.ytimg.com/vi/FJrpcDgC3zU/hqdefault.jpg',
  'https://www.youtube.com/watch?v=FJrpcDgC3zU'
),
(
  'Dilwale Dulhania Le Jayenge',
  'Shah Rukh Khan, Kajol, Amrish Puri',
  'Romance / Musical',
  189,
  1995,
  8.0,
  94,
  'All-Time Blockbuster',
  'Raj and Simran fall in love during a European vacation, and Raj must win over her traditional family.',
  'Two young non-resident Indians, playful Raj and dreamer Simran, meet on a Eurail trip across Switzerland and fall deeply in love. When Simran''s strict father arranges her marriage in Punjab, Raj refuses to elope—choosing instead to travel to India and win her family''s blessing with patience and sincerity.',
  'EXT. PUNJAB RAILWAY STATION - MORNING

The train WHISTLES and gathers speed.
RAJ extends his hand from the doorway. BAUJI holds SIMRAN''s hand tightly.

SIMRAN (tears streaming)
Bauji, please... chhod dijiye!

BAUJI looks into Raj''s eyes, softens, and releases her hand.

BAUJI
Ja Simran ja... jee le apni zindagi!',
  'https://i.ytimg.com/vi/cmax1C1p660/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=cmax1C1p660'
),
(
  'Drishyam 2',
  'Ajay Devgn, Tabu, Akshaye Khanna, Shriya Saran',
  'Crime / Mystery',
  140,
  2022,
  8.2,
  94,
  '₹345 Cr Worldwide',
  'Seven years after the fateful case, Vijay Salgaonkar faces a renewed investigation that threatens his family.',
  'Now a successful cinema hall owner planning to produce a film, Vijay Salgaonkar believes the events of October 2nd are buried forever. When sharp IG Tarun Ahlawat reopens the Sam Deshmukh disappearance with a surprise witness, Vijay reveals a masterclass in misdirection he has prepared for seven years.',
  'INT. POLICE INTERROGATION ROOM - NIGHT

IG TARUN slides a screenplay manuscript across the steel desk.

IG TARUN
Tumne apni kahaani ko hi ek novel aur film script bana diya?

VIJAY (calm, unblinking)
Sir, sach aur kahani mein bas ek hi farq hota hai—
log wahi maante hain jo unhe dikhaya jaata hai.',
  'https://i.ytimg.com/vi/cxA2y9Tgl7o/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=cxA2y9Tgl7o'
),
(
  'Brahmastra: Part One',
  'Ranbir Kapoor, Alia Bhatt, Amitabh Bachchan',
  'Fantasy / Adventure',
  167,
  2022,
  5.6,
  80,
  '₹431 Cr Worldwide',
  'A DJ with a mysterious connection to fire discovers an ancient secret society protecting the divine Astras.',
  'Shiva, a Mumbai DJ immune to fire, experiences vivid visions of attacks on ancient guardians. With his love Isha, he journeys to Guruji''s Himalayan ashram to unlock his Agnyastra power and stop Junoon from assembling the three fragments of the supreme Brahmastra.',
  'EXT. HIMALAYAN ASHRAM COURTYARD - NIGHT

Sparks spiral around SHIVA''S palms without burning his skin.

GURUJI
Aag tumhe jalaati nahi, Shiva—kyunki tum khud ek Astra ho.

ISHA
Aur is shakti ki sabse badi taqat kya hai?

GURUJI
Roshni... aur prem.',
  'https://i.ytimg.com/vi/BUjXzrgntcY/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=BUjXzrgntcY'
),
(
  'Bhool Bhulaiyaa 3',
  'Kartik Aaryan, Vidya Balan, Madhuri Dixit',
  'Horror / Comedy',
  158,
  2024,
  5.0,
  82,
  '₹424 Cr Worldwide',
  'Rooh Baba enters a haunted royal palace where two vengeful spirits await behind a locked ancestral door.',
  'Smooth-talking ghostbuster Rooh Baba is summoned to Raktghat Palace in Bengal to break a 200-year-old curse. Inside the crumbling haveli, he encounters not one but two claims to Manjulika''s throne, unraveling a hidden royal tragedy packed with twists and comedy.',
  'INT. RAKTGHAT PALACE CORRIDOR - MIDNIGHT

Ghungroos JINGLE in the dark. ROOH BABA waves a flashlight.

ROOH BABA (nervous grin)
Ek Manjulika sambhal nahi rahi thi,
ab yahan double-role chal raha hai!

A heavy wooden door SLAMS shut behind him. Ami Je Tomar echoes.',
  'https://i.ytimg.com/vi/6YMY62tML0M/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=6YMY62tML0M'
),
(
  'Kabir Singh',
  'Shahid Kapoor, Kiara Advani',
  'Romance / Drama',
  173,
  2019,
  7.0,
  88,
  '₹379 Cr Worldwide',
  'A brilliant but short-tempered surgeon spirals into self-destruction after the love of his life marries someone else.',
  'Top medical student Kabir Rajdheer Singh falls passionately in love with his quiet junior, Preeti. When Preeti''s family rejects Kabir due to his volatile temper and forces her into an arranged marriage, Kabir descends into reckless self-destruction until a medical tribunal forces him to confront his own flaws.',
  'EXT. HOSPITAL COURTYARD - RAINY EVENING

SHIVA catches up to KABIR under the pouring rain.

SHIVA
Tu apna career aur zindagi dono barbaad kar raha hai, Kabir!

KABIR (quietly)
Jab tak andar ka shor khatam nahi hota,
tab tak koi dawai kaam nahi karti, bhai.',
  'https://i.ytimg.com/vi/RiANSSgCuJk/maxresdefault.jpg',
  'https://www.youtube.com/watch?v=RiANSSgCuJk'
);

INSERT INTO showtimes (movie_id, hall_id, screen_name, show_time, total_seats, available_seats, ticket_price) VALUES
(1, 1, 'Screen 1 - IMAX', DATE_ADD(NOW(), INTERVAL 2 HOUR), 32, 32, 340.00),
(1, 4, 'Screen 2 - Gold', DATE_ADD(NOW(), INTERVAL 3 HOUR), 32, 32, 390.00),
(2, 2, 'Screen 1 - Dolby', DATE_ADD(NOW(), INTERVAL 3 HOUR), 32, 32, 310.00),
(2, 6, 'Screen 1 - Luxe', DATE_ADD(NOW(), INTERVAL 5 HOUR), 32, 32, 420.00),
(3, 1, 'Screen 3 - Classic', DATE_ADD(NOW(), INTERVAL 4 HOUR), 32, 32, 220.00),
(3, 7, 'Screen 2 - Dolby', DATE_ADD(NOW(), INTERVAL 6 HOUR), 32, 32, 260.00),
(4, 3, 'Screen 1 - Laser', DATE_ADD(NOW(), INTERVAL 4 HOUR), 32, 32, 210.00),
(4, 8, 'Screen 4 - Atmos', DATE_ADD(NOW(), INTERVAL 7 HOUR), 32, 32, 280.00),
(5, 2, 'Screen 2 - IMAX', DATE_ADD(NOW(), INTERVAL 5 HOUR), 32, 32, 300.00),
(5, 5, 'Screen 1 - Laser', DATE_ADD(NOW(), INTERVAL 6 HOUR), 32, 32, 330.00),
(6, 1, 'Screen 2 - Laser', DATE_ADD(NOW(), INTERVAL 6 HOUR), 32, 32, 320.00),
(6, 4, 'Screen 1 - IMAX', DATE_ADD(NOW(), INTERVAL 8 HOUR), 32, 32, 400.00),
(7, 3, 'Screen 2 - Classic', DATE_ADD(NOW(), INTERVAL 5 HOUR), 32, 32, 230.00),
(7, 7, 'Screen 3 - Gold', DATE_ADD(NOW(), INTERVAL 9 HOUR), 32, 32, 290.00),
(8, 1, 'Screen 4 - Retro', DATE_ADD(NOW(), INTERVAL 7 HOUR), 32, 32, 200.00),
(8, 5, 'Screen 2 - Classic', DATE_ADD(NOW(), INTERVAL 8 HOUR), 32, 32, 240.00),
(9, 2, 'Screen 3 - Dolby', DATE_ADD(NOW(), INTERVAL 7 HOUR), 32, 32, 270.00),
(9, 6, 'Screen 2 - Laser', DATE_ADD(NOW(), INTERVAL 9 HOUR), 32, 32, 350.00),
(10, 1, 'Screen 1 - IMAX 3D', DATE_ADD(NOW(), INTERVAL 8 HOUR), 32, 32, 360.00),
(10, 8, 'Screen 1 - Laser', DATE_ADD(NOW(), INTERVAL 10 HOUR), 32, 32, 340.00),
(11, 3, 'Screen 1 - Dolby', DATE_ADD(NOW(), INTERVAL 6 HOUR), 32, 32, 250.00),
(11, 2, 'Screen 1 - IMAX', DATE_ADD(NOW(), INTERVAL 9 HOUR), 32, 32, 310.00),
(12, 5, 'Screen 3 - Classic', DATE_ADD(NOW(), INTERVAL 7 HOUR), 32, 32, 250.00),
(12, 7, 'Screen 1 - Dolby', DATE_ADD(NOW(), INTERVAL 10 HOUR), 32, 32, 280.00);
