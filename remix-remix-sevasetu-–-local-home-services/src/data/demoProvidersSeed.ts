import type { BusinessProviderType, ProviderCustomService, ProviderPublic, Review } from '../types';
import { withAppBase } from '../utils/routes';

export const DEMO_IMG = {
  male1: withAppBase('/src/assets/images/demo_pro_male_1_1797479971818.jpg'),
  male2: withAppBase('/src/assets/images/demo_pro_male_2_1797479972058.jpg'),
  male3: withAppBase('/src/assets/images/provider_portrait_one_1797324466418.jpg'),
  male4: withAppBase('/src/assets/images/hero_service_worker_1797464098308.jpg'),
  female1: withAppBase('/src/assets/images/demo_pro_female_1_1797479973610.jpg'),
  female2: withAppBase('/src/assets/images/demo_pro_female_2_1797479974286.jpg'),
  female3: withAppBase('/src/assets/images/provider_portrait_two_1797324468199.jpg'),
  salonWomen: withAppBase('/src/assets/images/svc_salon_women_1797464813350.jpg'),
  nailsTherapy: withAppBase('/src/assets/images/svc_nails_therapy_1797464812063.jpg'),
  salonMen: withAppBase('/src/assets/images/svc_salon_men_1797464811961.jpg'),
  pestClean: withAppBase('/src/assets/images/svc_pest_clean_1797464811873.jpg'),
  wallPainting: withAppBase('/src/assets/images/svc_wall_painting_1797464812831.jpg'),
  acWork: withAppBase('/src/assets/images/hero_tech_work_1797464811694.jpg'),
  acHero: withAppBase('/src/assets/images/hero_home_services_1797324464335.jpg'),
  electrician: withAppBase('/src/assets/images/cat_electrician_pro_1797324465692.jpg'),
  plumber: withAppBase('/src/assets/images/cat_plumber_clean_1797324466537.jpg'),
  homeClean: withAppBase('/src/assets/images/cat_home_cleaning_1797324465598.jpg'),
  fanRepair: withAppBase('/src/assets/images/svc_fan_repair_1797464096714.jpg'),
  applianceRepair: withAppBase('/src/assets/images/svc_appliance_repair_1797464097658.jpg'),
  paintingCarpentry: withAppBase('/src/assets/images/svc_painting_carpentry_1797464099203.jpg'),
};

const ALL_DEMO_CITIES = [
  'Delhi',
  'Mumbai',
  'Bengaluru',
  'Meerut',
  'Ghaziabad',
  'Noida',
  'Gurugram',
  'Pune',
  'Hyderabad',
  'Chennai',
  'Kolkata',
  'Jaipur',
  'Ahmedabad',
  'Indore',
  'Lucknow',
];

const DEMO_AREAS_POOL = [
  'Central Locality',
  'Civil Lines',
  'Shastri Nagar',
  'Indiranagar',
  'Bandra West',
  'Sector 18',
  'Connaught Place',
  'Vijay Nagar',
  'Koramangala',
  'Kavi Nagar',
];

interface DemoServiceTemplate {
  title: string;
  description: string;
  priceOffset: number;
  durationMins: number;
}

interface DemoProEntry {
  uid?: string;
  name: string;
  gender: 'male' | 'female';
  exp: number;
  rating: number;
  reviews: number;
  price: number;
  langs: string[];
  avail: 'Today' | 'Tomorrow';
  dist: number;
  photo: string;
  skills: string;
  bio: string;
}

interface DemoCategorySpec {
  categoryId: string;
  categoryLabel: string;
  businessType: BusinessProviderType;
  gallery: [string, string, string];
  serviceTemplates: [DemoServiceTemplate, DemoServiceTemplate, DemoServiceTemplate];
  reviewSnippets: [string, string, string, string];
  phoneBase: number;
  pros: DemoProEntry[];
}

const REVIEWER_NAMES = [
  'Neha Kulkarni',
  'Rohan Malhotra',
  'Ananya Sharma',
  'Vikash Agarwal',
  'Pooja Nair',
  'Saurabh Tiwari',
  'Meenakshi Iyer',
  'Aditya Kapoor',
  'Sneha Joshi',
  'Gaurav Bansal',
  'Kavita Deshmukh',
  'Harsh Patel',
];

const CATEGORY_SPECS: DemoCategorySpec[] = [
  // =========================================================================
  // SECTION 1: HOME SERVICES (12 categories — realistic gender mix)
  // =========================================================================
  {
    categoryId: 'carpenter',
    categoryLabel: 'Carpenter',
    businessType: 'Home Repair',
    gallery: [DEMO_IMG.paintingCarpentry, DEMO_IMG.acHero, DEMO_IMG.electrician],
    serviceTemplates: [
      { title: 'Door Lock & Latch Fitting', description: 'Precision fitting for main door mortise locks, alder bolts, and smart handles.', priceOffset: 0, durationMins: 45 },
      { title: 'Wardrobe Hinge & Channel Repair', description: 'Replace sagging hydraulic hinges and jammed drawer channels without dust.', priceOffset: 100, durationMins: 60 },
      { title: 'Custom Shelf & Curtain Rod Mount', description: 'Level-checked wall drilling with heavy anchors for shelves, TV racks, and rods.', priceOffset: 150, durationMins: 50 },
    ],
    reviewSnippets: [
      'Arrived right on schedule, aligned two heavy wardrobe doors smoothly, and cleaned up all wood shavings.',
      'Replaced our stuck main door lock cleanly without scratching the wooden frame.',
      'Fixed squeaking kitchen cabinet hinges and mounted two shelves with solid wall anchors.',
      'Polite behavior and transparent pricing. The repair works smoothly even weeks later.',
    ],
    phoneBase: 9811200100,
    pros: [
      { name: 'Lokesh Jangid', gender: 'male', exp: 11, rating: 4.8, reviews: 128, price: 249, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.6, photo: DEMO_IMG.male1, skills: 'Mortise lock fitting, wardrobe hydraulic hinges, modular kitchen channels & woodwork.', bio: 'Master residential carpenter with 11 years of experience in precision furniture and door fitting.' },
      { name: 'Harish Vishwakarma', gender: 'male', exp: 9, rating: 4.7, reviews: 96, price: 229, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.4, photo: DEMO_IMG.male2, skills: 'Bed hydraulic lift repair, teak door planing, handle replacement & partition work.', bio: 'Craftsman specializing in squeak-free furniture repairs and sturdy cabinet hardware upgrades.' },
      { name: 'Imran Mistri', gender: 'male', exp: 7, rating: 4.5, reviews: 74, price: 199, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 3.1, photo: DEMO_IMG.male3, skills: 'Curtain rod mounting, floating shelves, drawer rollers & wooden window latches.', bio: 'Fast doorstep carpenter carrying Bosch drills and stocked brass/SS fasteners.' },
      { name: 'Kavita Mistri', gender: 'female', exp: 6, rating: 4.6, reviews: 62, price: 249, langs: ['Hindi', 'English', 'Marathi'], avail: 'Tomorrow', dist: 4.2, photo: DEMO_IMG.female1, skills: 'Modular furniture assembly, kids study desk setup, cabinet alignment & latch repair.', bio: 'Detail-focused furniture technician trusted by families for neat modular assembly and woodwork fixes.' },
      { name: 'Deepak Sharma', gender: 'male', exp: 13, rating: 4.9, reviews: 152, price: 299, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.0, photo: DEMO_IMG.male4, skills: 'Smart digital lock installation, main door repair, veneer touch-ups & wardrobe refurbishment.', bio: 'Senior woodwork specialist with over a decade of clean residential carpentry installations.' },
    ],
  },
  {
    categoryId: 'painting',
    categoryLabel: 'Painting',
    businessType: 'Painting',
    gallery: [DEMO_IMG.wallPainting, DEMO_IMG.paintingCarpentry, DEMO_IMG.acHero],
    serviceTemplates: [
      { title: 'Single Accent Wall Repaint', description: 'Crack filling, primer coat, and two washable matte emulsion coats up to 150 sq ft.', priceOffset: 0, durationMins: 180 },
      { title: 'Dampness & Seepage Waterproofing Coat', description: 'Scrape flaky plaster, apply Dr. Fixit damp seal barrier, putty, and fresh primer.', priceOffset: 300, durationMins: 210 },
      { title: 'Full Bedroom Fresh Emulsion Coat', description: 'Furniture masking protection, dust-free sanding, putty touch-up, and 2 finish coats.', priceOffset: 900, durationMins: 300 },
    ],
    reviewSnippets: [
      'Covered all furniture with plastic sheets before painting. Zero paint splatters and sharp ceiling edges.',
      'Fixed dampness near our balcony wall using proper waterproofing primer before applying the top coat.',
      'Smooth finish and exact color shade matching as requested. Completed well within a single day.',
      'Very neat work, polite team, and thorough post-painting cleanup before leaving.',
    ],
    phoneBase: 9811200200,
    pros: [
      { name: 'Arjun Vishwakarma', gender: 'male', exp: 12, rating: 4.9, reviews: 146, price: 1499, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.8, photo: DEMO_IMG.male3, skills: 'Wall putty leveling, Royale matte coats, texture accent walls & damp seal primer.', bio: 'Lead painting contractor using dust-free sanding, furniture masking, and low-VOC paints.' },
      { name: 'Ramesh Sahu', gender: 'male', exp: 9, rating: 4.7, reviews: 98, price: 1399, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.6, photo: DEMO_IMG.male1, skills: 'Full 2BHK repainting, ceiling distemper, hairline crack filling & wood polish.', bio: 'Clean, fast painting supervisor protecting every floor corner and sofa before starting.' },
      { name: 'Salman Ansari', gender: 'male', exp: 8, rating: 4.6, reviews: 84, price: 1549, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 3.4, photo: DEMO_IMG.male2, skills: 'Designer metallic accent walls, anti-fungal waterproofing & wooden door PU polish.', bio: 'Craftsman specializing in textured feature walls and monsoon waterproofing protection.' },
      { name: 'Sunita Verma', gender: 'female', exp: 7, rating: 4.8, reviews: 109, price: 1449, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.9, photo: DEMO_IMG.female2, skills: 'Living room color consultation, pastel matte emulsions, kids room stencils & touch-ups.', bio: 'Interior wall finishing specialist known for crisp borders and low-odor home painting.' },
      { name: 'Naresh Kumawat', gender: 'male', exp: 11, rating: 4.5, reviews: 77, price: 1599, langs: ['Hindi', 'English', 'Rajasthani'], avail: 'Today', dist: 4.8, photo: DEMO_IMG.male4, skills: 'Vacuum-assisted dust-free sanding, exterior weather coat & luxury emulsion finishes.', bio: '11-year master painter delivering crisp cut-lines and spotless handover.' },
    ],
  },
  {
    categoryId: 'electrician',
    categoryLabel: 'Electrician',
    businessType: 'Home Repair',
    gallery: [DEMO_IMG.electrician, DEMO_IMG.fanRepair, DEMO_IMG.acWork],
    serviceTemplates: [
      { title: 'Switchboard & Socket Replacement', description: 'Replace burnt 6A/16A modular switches, regulators, and tighten loose terminals.', priceOffset: 0, durationMins: 40 },
      { title: 'MCB Tripping & Short Circuit Check', description: 'Multimeter load diagnosis, faulty breaker replacement, and earthing voltage check.', priceOffset: 80, durationMins: 50 },
      { title: 'Inverter Battery & Wiring Hookup', description: 'Safe phase/neutral inverter changeover wiring and load distribution setup.', priceOffset: 250, durationMins: 75 },
    ],
    reviewSnippets: [
      'Traced a hidden short circuit in the kitchen switchboard in 15 minutes and made the circuit safe.',
      'Carried genuine Anchor modular switches and tested earthing voltage properly after installation.',
      'Very careful with safety gloves and insulated tools. Solved repeated MCB tripping cleanly.',
      'Clear explanation of the wiring issue and fair charges with zero hidden add-ons.',
    ],
    phoneBase: 9811200300,
    pros: [
      { name: 'Dinesh Rathore', gender: 'male', exp: 10, rating: 4.8, reviews: 134, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.male1, skills: 'MCB/RCCB distribution box, inverter hookup, geyser 16A power points & chandelier mount.', bio: 'Licensed wireman carrying insulated testing tools and stocked branded modular switches.' },
      { name: 'Sunita Devi', gender: 'female', exp: 8, rating: 4.9, reviews: 142, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.1, photo: DEMO_IMG.female1, skills: 'Safe home wiring fault tracing, kitchen appliance sockets, LED panel lights & stabilizers.', bio: 'Certified residential electrician known for neat concealed wiring diagnostics and safety checks.' },
      { name: 'Karthik Subramanian', gender: 'male', exp: 9, rating: 4.7, reviews: 91, price: 229, langs: ['English', 'Hindi', 'Tamil'], avail: 'Today', dist: 3.3, photo: DEMO_IMG.male3, skills: '3-phase load balancing, ELCB safety protection, home theatre conceal cables & earthing.', bio: 'Experienced electrical technician handling load tripping and appliance power circuits.' },
      { name: 'Faizal Khan', gender: 'male', exp: 6, rating: 4.4, reviews: 58, price: 179, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 4.1, photo: DEMO_IMG.male2, skills: 'Doorbell installation, tube light/LED batten replacement, AC starter switch & MCB swap.', bio: 'Quick same-day electrician for everyday switchboard and lighting repairs.' },
      { name: 'Pradeep Nautiyal', gender: 'male', exp: 12, rating: 4.6, reviews: 112, price: 249, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.8, photo: DEMO_IMG.male4, skills: 'Main meter board servicing, voltage surge protector setup & complete apartment rewiring.', bio: '12-year senior electrical troubleshooter ensuring code-compliant residential safety.' },
    ],
  },
  {
    categoryId: 'plumber',
    categoryLabel: 'Plumber',
    businessType: 'Home Repair',
    gallery: [DEMO_IMG.plumber, DEMO_IMG.acHero, DEMO_IMG.paintingCarpentry],
    serviceTemplates: [
      { title: 'Tap, Angle Valve & Mixer Repair', description: 'Fix dripping spindle cartridges, leaking angle valves, or fit new wall mixers.', priceOffset: 0, durationMins: 40 },
      { title: 'Washbasin & Sink Drain Unclogging', description: 'Clear blocked bottle traps, replace flexible waste pipes, and seal joints.', priceOffset: 50, durationMins: 45 },
      { title: 'Flush Tank & Commode Mechanism Fix', description: 'Replace worn-out dual-flush syphons, inlet ball valves, and seat hinges.', priceOffset: 100, durationMins: 55 },
    ],
    reviewSnippets: [
      'Arrived on time, fixed our concealed bathroom pipe leak cleanly, and tested water pressure before leaving.',
      'Replaced the worn ceramic spindle in our shower mixer without damaging bathroom tiles.',
      'Cleared a stubborn kitchen sink blockage and sealed the waste pipe neatly.',
      'Carried original washers and Teflon tape right in his toolkit. Great value and polite conduct.',
    ],
    phoneBase: 9811200400,
    pros: [
      { uid: 'pro-rajesh-plumber', name: 'Rajesh Sharma', gender: 'male', exp: 10, rating: 4.9, reviews: 148, price: 249, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.4, photo: DEMO_IMG.male3, skills: 'Concealed pipeline leak detection, Jaquar & Grohe mixer fitting, flush tank & drainage.', bio: 'Senior multi-trade plumber with 10 years of spotless residential pipeline and sanitaryware experience.' },
      { name: 'Manoj Tiwari', gender: 'male', exp: 9, rating: 4.7, reviews: 116, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.3, photo: DEMO_IMG.male1, skills: 'Flush tank syphon repair, washbasin waste pipe, sink trap sealing & tap mixer fitting.', bio: 'Punctual plumbing pro carrying stocked brass fittings and pressure gauges.' },
      { name: 'Shakeel Ahmed', gender: 'male', exp: 8, rating: 4.6, reviews: 89, price: 219, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 3.6, photo: DEMO_IMG.male2, skills: 'Overhead water tank float valve, UPVC joint sealing, washing machine inlet & jet spray.', bio: 'Clean sanitary and pipeline technician trusted for bathroom refits and leak prevention.' },
      { name: 'Surendra Yadav', gender: 'male', exp: 12, rating: 4.8, reviews: 139, price: 249, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 4.5, photo: DEMO_IMG.male4, skills: 'Pressure booster pump setup, bathroom waterproofing grout, main valve & geyser piping.', bio: '12 years solving tough dampness leaks and low-pressure overhead tank lines.' },
      { name: 'Savita Negi', gender: 'female', exp: 6, rating: 4.5, reviews: 64, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.7, photo: DEMO_IMG.female1, skills: 'Kitchen RO tap points, sink trap replacement, bathroom diverter trim & shower head swap.', bio: 'Reliable residential plumbing specialist focusing on clean bathroom and kitchen fittings.' },
    ],
  },
  {
    categoryId: 'ac-repair',
    categoryLabel: 'AC Repair',
    businessType: 'Appliance Repair',
    gallery: [DEMO_IMG.acWork, DEMO_IMG.acHero, DEMO_IMG.applianceRepair],
    serviceTemplates: [
      { title: 'Split AC Foam-Jet Deep Service', description: 'High-pressure jet wash of evaporator and condenser coils with protective water jacket.', priceOffset: 100, durationMins: 60 },
      { title: 'AC No-Cooling Check & Gas Inspection', description: 'Pressure manifold test, flare nut leak detection, and PCB capacitor diagnosis.', priceOffset: 0, durationMins: 40 },
      { title: 'AC Water Leakage & Drain Flush', description: 'Pressurized drain tray unclogging and indoor unit tilt leveling.', priceOffset: 50, durationMins: 45 },
    ],
    reviewSnippets: [
      'Used a proper waterproof service jacket during the foam-jet wash so our bedroom walls stayed spotless.',
      'Diagnosed a weak outdoor capacitor instead of pushing unnecessary gas refill. Very honest service.',
      'Stopped the indoor water drip immediately by clearing the blocked drain line.',
      'Airflow and cooling improved noticeably right after servicing. Great technician!',
    ],
    phoneBase: 9811200500,
    pros: [
      { name: 'Vikram Patel', gender: 'male', exp: 11, rating: 4.9, reviews: 164, price: 449, langs: ['Hindi', 'English', 'Gujarati'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.male1, skills: 'Inverter Split & Window AC foam-jet servicing, R32/R410a gas refilling & PCB check.', bio: 'Master HVAC engineer carrying calibrated manifold gauges and genuine copper flare fittings.' },
      { name: 'Farhan Siddiqui', gender: 'male', exp: 9, rating: 4.8, reviews: 132, price: 429, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 2.6, photo: DEMO_IMG.male2, skills: 'Split AC uninstallation & reinstallation, vacuum pump evacuation & blower noise repair.', bio: 'Specialist in Daikin, LG, Voltas, and Mitsubishi inverter split units.' },
      { name: 'Raghuveer Nair', gender: 'male', exp: 7, rating: 4.5, reviews: 79, price: 399, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 3.8, photo: DEMO_IMG.male3, skills: 'AC water drip resolution, drain pipe flush, outdoor unit bracket mounting & coil wash.', bio: 'Clean, punctual AC service technician backing every checkup with transparent spares pricing.' },
      { name: 'Gaurav Chauhan', gender: 'male', exp: 8, rating: 4.6, reviews: 95, price: 449, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 5.1, photo: DEMO_IMG.male4, skills: 'Nitrogen pressure leak test, compressor relay swap, stabilizer wiring & annual AC tune-up.', bio: 'Experienced HVAC troubleshooter preventing summer breakdowns with thorough preventive checks.' },
    ],
  },
  {
    categoryId: 'appliance-repair',
    categoryLabel: 'Appliance Repair',
    businessType: 'Appliance Repair',
    gallery: [DEMO_IMG.applianceRepair, DEMO_IMG.acWork, DEMO_IMG.electrician],
    serviceTemplates: [
      { title: 'Washing Machine Check & Drain Fix', description: 'Diagnose spin vibration, water inlet solenoid valve, drain pump, and error codes.', priceOffset: 0, durationMins: 55 },
      { title: 'Refrigerator Cooling & Thermostat Repair', description: 'Check inverter relay, defrost heater, door gasket seal, and fan motor.', priceOffset: 50, durationMins: 50 },
      { title: 'Microwave & Kitchen Chimney Service', description: 'Magnetron test, touch keypad fix, or baffle-filter chimney degreasing.', priceOffset: 100, durationMins: 60 },
    ],
    reviewSnippets: [
      'Fixed our front-load washing machine drain pump jam quickly without pushing expensive PCB changes.',
      'Restored our double-door fridge cooling by replacing a faulty defrost thermostat cleanly.',
      'Very knowledgeable about LG and Bosch appliances and carried original spare parts.',
      'Punctual, tidy, and gave a clear 30-day warranty reminder.',
    ],
    phoneBase: 9811200600,
    pros: [
      { name: 'Sandeep Mishra', gender: 'male', exp: 8, rating: 4.8, reviews: 121, price: 299, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.9, photo: DEMO_IMG.male2, skills: 'Front-load & top-load washing machine drain pump, shock absorber & drum bearing check.', bio: 'Appliance technician known for accurate fault resolution on the very first home visit.' },
      { name: 'Kishore Babu', gender: 'male', exp: 10, rating: 4.7, reviews: 108, price: 329, langs: ['English', 'Hindi', 'Telugu'], avail: 'Today', dist: 2.9, photo: DEMO_IMG.male1, skills: 'Inverter refrigerator cooling recovery, geyser thermostat & microwave magnetron test.', bio: 'Reliable multi-appliance technician backing every repair with transparent part estimates.' },
      { name: 'Meena Choudhary', gender: 'female', exp: 6, rating: 4.6, reviews: 72, price: 299, langs: ['Hindi', 'English'], avail: 'Today', dist: 3.4, photo: DEMO_IMG.female2, skills: 'Microwave oven heating repair, induction cooktop, OTG & kitchen chimney filter clean.', bio: 'Specialist in modern kitchen appliances, sensor switches, and steam chimney maintenance.' },
      { name: 'Tarun Kulkarni', gender: 'male', exp: 9, rating: 4.4, reviews: 67, price: 349, langs: ['Hindi', 'English', 'Marathi'], avail: 'Tomorrow', dist: 4.6, photo: DEMO_IMG.male4, skills: 'Semi & fully automatic washer gearbox, fridge gas top-up & dishwasher inlet valves.', bio: '9 years servicing leading home appliance brands with digital clamp-meter diagnostics.' },
    ],
  },
  {
    categoryId: 'fan-repair',
    categoryLabel: 'Fan Repair',
    businessType: 'Home Repair',
    gallery: [DEMO_IMG.fanRepair, DEMO_IMG.electrician, DEMO_IMG.acHero],
    serviceTemplates: [
      { title: 'Ceiling Fan Slow Speed & Capacitor Swap', description: 'Test winding health and install high-grade 2.5uF/3.15uF capacitor.', priceOffset: 0, durationMins: 30 },
      { title: 'Fan Bearing Noise & Wobble Fix', description: 'Replace worn 6201/6202 ball bearings, align blades, and check down-rod pin.', priceOffset: 100, durationMins: 45 },
      { title: 'Regulator Swap & New Fan Mounting', description: 'Install step fan dimmer regulator or mount and balance a new ceiling/exhaust fan.', priceOffset: 70, durationMins: 40 },
    ],
    reviewSnippets: [
      'Changed the faulty capacitor and bearing in 25 minutes—our bedroom fan now runs silently at full speed.',
      'Fixed fan wobbling and upgraded the old humming regulator to a smooth step dimmer.',
      'Fast response, fair pricing, and tested both reverse balance and earthing.',
      'Very polite and tidy with ladder setup so floors stayed clean.',
    ],
    phoneBase: 9811200700,
    pros: [
      { name: 'Shiva Kumar', gender: 'male', exp: 6, rating: 4.7, reviews: 87, price: 179, langs: ['Hindi', 'English', 'Tamil'], avail: 'Today', dist: 1.7, photo: DEMO_IMG.male1, skills: 'Ceiling & exhaust fan humming fix, capacitor swap, step regulator & blade balancing.', bio: 'Fast same-day fan technician carrying spare bearings, pullers, and branded capacitors.' },
      { name: 'Santosh Pal', gender: 'male', exp: 9, rating: 4.8, reviews: 114, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.5, photo: DEMO_IMG.male3, skills: 'BLDC smart fan installation, noisy bearing replacement & kitchen exhaust vent setup.', bio: 'Specialist in silent ceiling fan overhauls and remote-controlled BLDC fan wiring.' },
      { name: 'Rekha Tomar', gender: 'female', exp: 5, rating: 4.5, reviews: 59, price: 179, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.9, photo: DEMO_IMG.female1, skills: 'Wall fan oscillation gear repair, pedestal fan motor bush check & switchboard regulator.', bio: 'Neighborhood fan and lighting specialist ensuring smooth, wobble-free cooling.' },
      { name: 'Naveen Joshi', gender: 'male', exp: 8, rating: 4.3, reviews: 52, price: 189, langs: ['Hindi', 'English'], avail: 'Today', dist: 5.4, photo: DEMO_IMG.male2, skills: 'Bathroom exhaust fitting, decorative chandelier fan mounting & capacitor upgrades.', bio: 'Experienced electrical technician fixing slow speed and humming fan motors cleanly.' },
    ],
  },
  {
    categoryId: 'home-cleaning',
    categoryLabel: 'Home Cleaning',
    businessType: 'Cleaning',
    gallery: [DEMO_IMG.homeClean, DEMO_IMG.pestClean, DEMO_IMG.acHero],
    serviceTemplates: [
      { title: '2-Bathroom Hard-Water Steam Scrub', description: 'Non-acid tile descaling, glass partition polish, exhaust fan wipe, and floor disinfection.', priceOffset: 0, durationMins: 90 },
      { title: 'Kitchen Degreasing & Cabinet Wipe', description: 'Oil-stain removal around stove tiles, chimney exterior, sink sanitize, and shelf wipe.', priceOffset: 150, durationMins: 90 },
      { title: 'Balcony & Utility Power Wash', description: 'High-pressure scrubbing of balcony floor tiles, railings, and pigeon net ledges.', priceOffset: 100, durationMins: 75 },
    ],
    reviewSnippets: [
      'Removed years-old hard-water stains from our bathroom glass and tiles without harsh acid smell.',
      'Kitchen tiles and sink look brand new. Very thorough crew that checked every corner before leaving.',
      'Brought all microfiber cloths, steam scrubber, and eco-safe disinfectants themselves.',
      'Punctual arrival and zero shortcuts. Worth booking before family gatherings.',
    ],
    phoneBase: 9811200800,
    pros: [
      { name: 'Lalit Parmar', gender: 'male', exp: 8, rating: 4.8, reviews: 152, price: 699, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.6, photo: DEMO_IMG.male4, skills: 'Bathroom hard-water descaling, kitchen degreasing, tile grout scrubbing & steam sanitize.', bio: 'Leads a trained residential cleaning crew using commercial scrubbers and eco-safe solutions.' },
      { name: 'Rekha Pawar', gender: 'female', exp: 7, rating: 4.9, reviews: 138, price: 649, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 2.2, photo: DEMO_IMG.female2, skills: 'Kitchen cabinet organization wipe, glass window tracks, utility sink & floor polish.', bio: 'Trusted home hygiene specialist focused on spotless kitchens, nurseries, and allergy-free rooms.' },
      { name: 'Ganesh Bhosale', gender: 'male', exp: 10, rating: 4.7, reviews: 129, price: 749, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 3.1, photo: DEMO_IMG.male1, skills: 'Complete bathroom acid-free descaling, balcony wash & apartment express refresh.', bio: 'Top-rated cleaning supervisor trusted by families for festival and guest readiness.' },
      { name: 'Seema Kumari', gender: 'female', exp: 6, rating: 4.6, reviews: 88, price: 599, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 4.0, photo: DEMO_IMG.female3, skills: 'Detailed room dusting, kitchen backsplash degreasing, fridge interior & washroom sanitize.', bio: 'Careful, systematic home cleaner using color-coded microfiber cloths for every room.' },
      { name: 'Mohit Rana', gender: 'male', exp: 7, rating: 4.4, reviews: 69, price: 699, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Today', dist: 5.2, photo: DEMO_IMG.male2, skills: 'Steam bathroom sanitization, sofa vacuuming, glass door shine & veranda scrubbing.', bio: 'Uses pressurized steam and low-odor herbal disinfectants safe for children and pets.' },
    ],
  },
  {
    categoryId: 'pest-control',
    categoryLabel: 'Pest Control',
    businessType: 'Cleaning',
    gallery: [DEMO_IMG.pestClean, DEMO_IMG.homeClean, DEMO_IMG.acHero],
    serviceTemplates: [
      { title: 'Odorless Kitchen Cockroach Gel Treatment', description: 'Zero-smell syringe gel baiting inside cabinet hinges, sink edges, and appliances.', priceOffset: 0, durationMins: 60 },
      { title: 'Complete 2BHK Ant & Cockroach Shield', description: 'Perimeter herbal barrier spray plus gel baiting with no need to vacate kitchen.', priceOffset: 200, durationMins: 75 },
      { title: 'Termite & Wood Borer Preventive Barrier', description: 'Targeted wood-joint treatment for wardrobes, bed boxes, and door frames.', priceOffset: 450, durationMins: 105 },
    ],
    reviewSnippets: [
      'Completely odorless gel treatment—we did not even have to empty our kitchen utensils.',
      'Cockroach problem vanished within 4 days. Very methodical application under fridge and sink.',
      'Explained pet-safety precautions clearly and inspected wooden door frames for early termite signs.',
      'On-time service with sealed Bayer/herbal gel syringes opened right in front of us.',
    ],
    phoneBase: 9811200900,
    pros: [
      { name: 'Deepak Joshi', gender: 'male', exp: 9, rating: 4.8, reviews: 132, price: 749, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.8, photo: DEMO_IMG.male1, skills: 'Odorless cockroach gel baiting, termite drill-fill-seal, ant & silverfish control.', bio: 'Certified pest control supervisor using kid-safe and pet-safe odorless formulations.' },
      { name: 'Vandana Saxena', gender: 'female', exp: 6, rating: 4.7, reviews: 86, price: 699, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.7, photo: DEMO_IMG.female1, skills: 'Food-safe kitchen cabinet gel treatment, pantry pest shield & herbal mosquito barrier.', bio: 'Hygiene specialist focused on chemical-light pest management for homes with kids and pets.' },
      { name: 'Mahesh Solanki', gender: 'male', exp: 11, rating: 4.6, reviews: 104, price: 799, langs: ['Hindi', 'English', 'Gujarati'], avail: 'Tomorrow', dist: 3.9, photo: DEMO_IMG.male3, skills: 'Wood-borer injection, mattress bed-bug heat/spray protocol & balcony termite check.', bio: '11-year pest technician providing thorough crack-and-crevice inspections across apartments.' },
      { name: 'Rohit Thakur', gender: 'male', exp: 7, rating: 4.3, reviews: 54, price: 749, langs: ['Hindi', 'English'], avail: 'Today', dist: 4.9, photo: DEMO_IMG.male2, skills: 'Drainage pest flush, kitchen hinge gel dots, garden perimeter ant barrier.', bio: 'Punctual pest care technician carrying sealed gel applicators and protective masks.' },
    ],
  },
  {
    categoryId: 'dusting-deep-cleaning',
    categoryLabel: 'Dusting and Deep Cleaning',
    businessType: 'Cleaning',
    gallery: [DEMO_IMG.homeClean, DEMO_IMG.pestClean, DEMO_IMG.acHero],
    serviceTemplates: [
      { title: 'HEPA Vacuum Dusting & Mattress Refresh', description: 'High-reach cobweb removal, ceiling fan wipe, curtains, and HEPA mite vacuuming.', priceOffset: 0, durationMins: 90 },
      { title: 'Foam Sofa & Carpet Shampooing (5-Seater)', description: 'Stain pre-treatment, rotary foam brush, and wet vacuum extraction for fast drying.', priceOffset: 200, durationMins: 105 },
      { title: 'Full Home Move-In Deep Cleaning', description: 'Floor machine scrubbing, wardrobe interiors, window channels, fans, and bath sanitize.', priceOffset: 650, durationMins: 180 },
    ],
    reviewSnippets: [
      'Our 5-seater fabric sofa dried within 3 hours and looked bright and fresh after foam extraction.',
      'Reached high false ceilings, exhaust vents, and window sliding channels that regular dusting misses.',
      'Booked before shifting into our new flat—every wardrobe shelf and floor corner was sanitized.',
      'Brought heavy-duty industrial wet & dry vacuum equipment. Very impressive results.',
    ],
    phoneBase: 9811201000,
    pros: [
      { name: 'Poonam Rawat', gender: 'female', exp: 8, rating: 4.9, reviews: 141, price: 849, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.7, photo: DEMO_IMG.female2, skills: 'HEPA allergy dusting, wardrobe & loft sanitization, sofa shampoo & upholstery steam.', bio: 'Leads a uniformed deep-cleaning team specializing in allergy-safe HEPA vacuuming.' },
      { name: 'Harpreet Gill', gender: 'male', exp: 9, rating: 4.8, reviews: 127, price: 899, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Today', dist: 2.8, photo: DEMO_IMG.male4, skills: 'Single-disc floor scrubbing, move-in flat cleanup, carpet stain lift & kitchen hood.', bio: 'Equipped with commercial extractors and floor polishers for spotless move-in turnovers.' },
      { name: 'Kamlesh Prajapati', gender: 'male', exp: 7, rating: 4.5, reviews: 81, price: 799, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.7, photo: DEMO_IMG.male2, skills: '5-seater sofa foam wash, dining chair extraction, window track & grill degreasing.', bio: 'Upholstery and deep dusting technician delivering rapid dry times and fresh fragrance.' },
      { name: 'Jyoti Sen', gender: 'female', exp: 6, rating: 4.6, reviews: 76, price: 849, langs: ['Hindi', 'English', 'Bengali'], avail: 'Today', dist: 4.4, photo: DEMO_IMG.female3, skills: 'Post-renovation dust removal, chandelier gentle wipe, glass balcony & bedroom deep clean.', bio: 'Detail-oriented deep cleaning specialist trusted for post-painting and festival readiness.' },
    ],
  },
  {
    categoryId: 'home-repair',
    categoryLabel: 'Home Repair',
    businessType: 'Home Repair',
    gallery: [DEMO_IMG.acHero, DEMO_IMG.paintingCarpentry, DEMO_IMG.electrician],
    serviceTemplates: [
      { title: 'Multi-Task Handyman Visit (Up to 3 Fixes)', description: 'Combine minor hinge, tap washer, switch, and curtain bracket fixes in one visit.', priceOffset: 0, durationMins: 55 },
      { title: 'TV Wall Mount & Frame Drilling', description: 'Spirit-level mounting for 32"-65" TVs, mirrors, heavy wall clocks, and key holders.', priceOffset: 100, durationMins: 45 },
      { title: 'Door Closer, Stopper & Seal Installation', description: 'Install hydraulic door closers, magnetic stoppers, and weatherproof bottom sweeps.', priceOffset: 120, durationMins: 50 },
    ],
    reviewSnippets: [
      'Saved us booking three separate visits—fixed a loose curtain rod, bathroom tap, and switchboard together.',
      'Mounted our 55-inch TV straight with laser level alignment and tucked the cables neatly.',
      'Very versatile technician who brings drills, silicon sealant, and basic hardware right along.',
      'Quick, polite, and super practical solutions for everyday home wear and tear.',
    ],
    phoneBase: 9811201100,
    pros: [
      { name: 'Omprakash Kumawat', gender: 'male', exp: 12, rating: 4.9, reviews: 161, price: 249, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.male4, skills: 'Door closers, sink silicone sealing, curtain rods, switchboard & minor plumbing.', bio: '12 years solving tough multi-trade home maintenance tasks in a single doorstep visit.' },
      { name: 'Babita Sharma', gender: 'female', exp: 7, rating: 4.7, reviews: 94, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.3, photo: DEMO_IMG.female1, skills: 'Picture frames, floating shelves, cabinet latch alignment, bell & socket quick fixes.', bio: 'Friendly home handyman pro keeping living spaces organized and damage-free.' },
      { name: 'Pankaj Dubey', gender: 'male', exp: 8, rating: 4.6, reviews: 88, price: 219, langs: ['Hindi', 'English'], avail: 'Today', dist: 3.0, photo: DEMO_IMG.male1, skills: 'TV wall mount setup, pigeon net hooks, kitchen sink strainer & bathroom fittings.', bio: 'Carries rotary hammer drills, wall anchors, and multi-trade spares for quick fixes.' },
      { name: 'Rizwan Ali', gender: 'male', exp: 6, rating: 4.4, reviews: 63, price: 199, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 4.3, photo: DEMO_IMG.male2, skills: 'Sliding mesh track repair, balcony cloth dryer pulley, towel rod & tap aerators.', bio: 'All-in-one apartment repair technician with clear rates and zero hidden charges.' },
      { name: 'Manoj Solanki', gender: 'male', exp: 10, rating: 4.5, reviews: 105, price: 229, langs: ['Hindi', 'English'], avail: 'Today', dist: 5.5, photo: DEMO_IMG.male3, skills: 'Tile grout sealing, wardrobe lock fix, fan regulator & water inlet hose replacement.', bio: 'Experienced multi-skill technician handling everyday home repairs reliably.' },
    ],
  },
  {
    categoryId: 'water-purifier-service',
    categoryLabel: 'Water Purifier Service',
    businessType: 'Appliance Repair',
    gallery: [DEMO_IMG.applianceRepair, DEMO_IMG.plumber, DEMO_IMG.acWork],
    serviceTemplates: [
      { title: 'RO Complete Filter Kit & TDS Tune-Up', description: 'Replace pre-filter spun, sediment, post-carbon filters, sanitize tank & test TDS.', priceOffset: 50, durationMins: 45 },
      { title: 'RO Low Water Flow & Booster Pump Check', description: 'Inspect booster pump pressure, solenoid valve, and membrane choke.', priceOffset: 0, durationMins: 40 },
      { title: 'Purifier Uninstallation & Reinstallation', description: 'Safe removal, wall mounting at new kitchen point, inlet diverter, and flush.', priceOffset: 100, durationMins: 55 },
    ],
    reviewSnippets: [
      'Checked input and output water TDS right in front of us with a digital meter before and after filter change.',
      'Fixed slow water flow and odd taste without trying to upsell an expensive new membrane unnecessarily.',
      'Carried sealed food-grade spun and carbon cartridges and sanitized the storage tank.',
      'Neat kitchen wall mounting and zero leakage around the inlet diverter valve.',
    ],
    phoneBase: 9811201200,
    pros: [
      { name: 'Neeraj Saxena', gender: 'male', exp: 8, rating: 4.8, reviews: 118, price: 349, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.7, photo: DEMO_IMG.male2, skills: 'Kent, Aquaguard & Pureit RO filter kit replacement, UV lamp check & TDS calibration.', bio: 'Dedicated RO & UV water purifier technician using digital TDS meters and food-grade filters.' },
      { name: 'Sharda Gupta', gender: 'female', exp: 5, rating: 4.7, reviews: 79, price: 329, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.6, photo: DEMO_IMG.female2, skills: 'Spun candle swap, storage tank food-safe wash, UV/UF purifier leak fix & taste tune-up.', bio: 'Clean, punctual drinking-water purifier specialist ensuring safe TDS balance for families.' },
      { name: 'Vivek Kulkarni', gender: 'male', exp: 10, rating: 4.9, reviews: 145, price: 399, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 3.5, photo: DEMO_IMG.male1, skills: 'High-TDS borewell RO membrane upgrades, booster pump overhaul & mineralizer cartridge.', bio: '10-year water treatment technician handling copper-alkaline and UV+RO kitchen systems.' },
      { name: 'Ashfaq Hussain', gender: 'male', exp: 7, rating: 4.4, reviews: 61, price: 349, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 4.8, photo: DEMO_IMG.male3, skills: 'RO relocation mounting, auto-shutoff float sensor, reject water pipe & SMPS adapter fix.', bio: 'Reliable purifier technician carrying universal elbows, pipes, and genuine adapters.' },
    ],
  },

  // =========================================================================
  // SECTION 2: MEN'S SERVICES (6 categories — STRICTLY MALE professionals)
  // =========================================================================
  {
    categoryId: 'mens-salon',
    categoryLabel: "Men's Salon",
    businessType: 'Salon for Men',
    gallery: [DEMO_IMG.salonMen, DEMO_IMG.nailsTherapy, DEMO_IMG.male3],
    serviceTemplates: [
      { title: 'Executive Haircut & Beard Styling', description: 'Tailored scissor/fade haircut, beard line-up, disposable blade shave & neck clean.', priceOffset: 0, durationMins: 45 },
      { title: 'Haircut + Charcoal Cleanup Combo', description: 'Fresh haircut paired with pore-cleansing charcoal scrub, steam, and cooling mask.', priceOffset: 250, durationMins: 70 },
      { title: 'Kids & Senior Citizen Home Haircut', description: 'Patient, gentle doorstep haircut with zero mess using protective disposal cape.', priceOffset: -50, durationMins: 35 },
    ],
    reviewSnippets: [
      'Spread a floor mat and disposable cape so zero hair clippings stayed on our floor. Crisp fade cut.',
      'Opened brand new razor blades and sanitized clippers in front of me. Super hygienic setup.',
      'Great communication on length and sideburns. Looked as sharp as a luxury salon.',
      'Punctual morning slot and very relaxing cooling head massage included.',
    ],
    phoneBase: 9811201300,
    pros: [
      { uid: 'pro-karan-salon', name: 'Karan Rajput', gender: 'male', exp: 7, rating: 4.9, reviews: 154, price: 299, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.3, photo: DEMO_IMG.salonMen, skills: 'Fade & scissor haircuts, beard sculpting, charcoal detox cleanup & cooling scalp massage.', bio: '7-year men’s grooming specialist bringing UV-sterilized clippers and fresh disposable capes.' },
      { name: 'Imran Qureshi', gender: 'male', exp: 8, rating: 4.8, reviews: 121, price: 329, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 2.1, photo: DEMO_IMG.male3, skills: 'Executive crop cuts, crisp razor beard detailing, hot-towel shave & hair color.', bio: 'Precision grooming stylist known for clean tapers and punctual home appointments.' },
      { name: 'Manish Soni', gender: 'male', exp: 9, rating: 4.7, reviews: 109, price: 349, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.0, photo: DEMO_IMG.male1, skills: 'Groom party styling, ammonia-free hair color, de-tan scrub & blowout styling.', bio: 'Former flagship salon senior stylist serving residential clients with sealed hygiene kits.' },
      { name: 'Devendra Thakur', gender: 'male', exp: 5, rating: 4.5, reviews: 68, price: 269, langs: ['Hindi', 'English'], avail: 'Today', dist: 4.2, photo: DEMO_IMG.male2, skills: 'Classic short haircut, beard trim, kids haircut & relaxing almond oil head champi.', bio: 'Friendly neighborhood barber bringing clean salon convenience to busy professionals.' },
      { name: 'Akash Verma', gender: 'male', exp: 6, rating: 4.6, reviews: 82, price: 299, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.7, photo: DEMO_IMG.male4, skills: 'Skin fade, textured crop styling, beard softening balm & express face cleanup.', bio: 'Modern stylist trained in scissor-over-comb cuts and clean home salon etiquette.' },
    ],
  },
  {
    categoryId: 'haircut-beard-grooming',
    categoryLabel: 'Haircut and Beard Grooming',
    businessType: 'Salon for Men',
    gallery: [DEMO_IMG.salonMen, DEMO_IMG.male1, DEMO_IMG.male2],
    serviceTemplates: [
      { title: 'Precision Fade Haircut & Styling', description: 'Taper/skin fade or classic scissor cut, wash prep, and matte clay styling.', priceOffset: 0, durationMins: 40 },
      { title: 'Beard Sculpt & Hot-Towel Shave', description: 'Clean cheek/neck razor line-up, beard oil hydration, and soothing alum/aftershave.', priceOffset: -50, durationMins: 30 },
      { title: 'Haircut + Beard Trim + Head Champi', description: 'Complete cut & beard grooming finished with a 10-minute stress-relief head massage.', priceOffset: 100, durationMins: 55 },
    ],
    reviewSnippets: [
      'Balanced beard symmetry perfectly and finished with a warm towel—zero razor irritation.',
      'Best fade haircut I have had at home. Clippers were cleaned right in front of me.',
      'Took extra care shaping my jawline and mustache neatly before a wedding event.',
      'Fast, polite, and left the bathroom and floor spotless after trimming.',
    ],
    phoneBase: 9811201400,
    pros: [
      { name: 'Danish Ansari', gender: 'male', exp: 8, rating: 4.8, reviews: 131, price: 249, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 1.6, photo: DEMO_IMG.male2, skills: 'Zero-gap skin fade, razor beard symmetry, hot-towel straight-razor shave & styling.', bio: 'Specialist barber in modern fades, sharp beard geometry, and clean straight-razor shaves.' },
      { name: 'Praveen Nambiar', gender: 'male', exp: 10, rating: 4.9, reviews: 147, price: 299, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 2.4, photo: DEMO_IMG.male1, skills: 'Classic executive scissor cut, grey blending beard color & soothing sandalwood shave.', bio: '10-year master barber delivering calm, razor-burn-free shaves and tailored cuts.' },
      { name: 'Varun Chauhan', gender: 'male', exp: 6, rating: 4.6, reviews: 79, price: 249, langs: ['Hindi', 'English'], avail: 'Today', dist: 3.5, photo: DEMO_IMG.male4, skills: 'Medium-length layered cuts, full-beard trim, beard balm conditioning & blowout.', bio: 'Detail-focused stylist for full beards, executive trims, and low-maintenance hairstyles.' },
      { name: 'Sameer Sheikh', gender: 'male', exp: 7, rating: 4.5, reviews: 64, price: 229, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 4.7, photo: DEMO_IMG.male3, skills: 'Taper haircut, goatee & stubble detailing, nose/ear neatening & cooling head rub.', bio: 'Carries Wahl precision trimmers, disposable blades, and floor-cover cape to every booking.' },
      { name: 'Vicky Rathore', gender: 'male', exp: 5, rating: 4.3, reviews: 49, price: 199, langs: ['Hindi', 'English'], avail: 'Today', dist: 5.3, photo: DEMO_IMG.salonMen, skills: 'Everyday short haircut, gentle shave for sensitive skin & dad-son haircut combo.', bio: 'Punctual home barber focused on clean, comfortable haircuts and neat beard trims.' },
    ],
  },
  {
    categoryId: 'mens-facial-skin-care',
    categoryLabel: "Men's Facial and Skin Care",
    businessType: 'Salon for Men',
    gallery: [DEMO_IMG.salonMen, DEMO_IMG.nailsTherapy, DEMO_IMG.male3],
    serviceTemplates: [
      { title: 'Activated Charcoal Detox Facial', description: 'Deep pore cleanser, charcoal scrub, blackhead suction, steam & oil-control mask.', priceOffset: 0, durationMins: 50 },
      { title: 'Sun De-Tan & Brightening Cleanup', description: 'Kojic & vitamin-C botanical de-tan pack for face, neck, and ears.', priceOffset: 100, durationMins: 45 },
      { title: 'Anti-Fatigue Hydrating Glow Facial', description: 'Under-eye cryo massage, hyaluronic gel infusion, and lymphatic drainage massage.', priceOffset: 200, durationMins: 60 },
    ],
    reviewSnippets: [
      'Cleared stubborn nose blackheads gently without any redness. Skin felt fresh for days.',
      'Used single-use facial sachets and fresh disposable sponges—very reassuring hygiene.',
      'Sun tan on neck and forehead visibly lightened right after the botanical de-tan pack.',
      'The 15-minute face and shoulder massage during the cleanup was super relaxing.',
    ],
    phoneBase: 9811201500,
    pros: [
      { name: 'Nitin Malhotra', gender: 'male', exp: 7, rating: 4.8, reviews: 98, price: 499, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.9, photo: DEMO_IMG.male1, skills: 'Charcoal blackhead extraction, vitamin-C glow facial, acne-care & neck de-tan.', bio: 'Certified men’s skincare specialist using single-dose O3+ and botanical facial kits.' },
      { name: 'Arbaaz Khan', gender: 'male', exp: 6, rating: 4.6, reviews: 71, price: 449, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 2.8, photo: DEMO_IMG.male2, skills: 'Oil-control clay facial, ultrasonic blackhead scrub, face sculpting & cooling gel.', bio: 'Esthetician focusing on oily/sun-tanned skin recovery and clean pore hygiene.' },
      { name: 'Siddhant Hegde', gender: 'male', exp: 8, rating: 4.7, reviews: 86, price: 549, langs: ['English', 'Hindi', 'Kannada'], avail: 'Tomorrow', dist: 3.6, photo: DEMO_IMG.male3, skills: 'Hydra moisture facial, under-eye dark-circle relief, grooming event skin prep.', bio: '8-year dermal facialist using gentle steam and non-comedogenic botanical serums.' },
      { name: 'Anurag Tiwari', gender: 'male', exp: 5, rating: 4.4, reviews: 53, price: 449, langs: ['Hindi', 'English'], avail: 'Today', dist: 4.9, photo: DEMO_IMG.male4, skills: 'Express 35-min fruit cleanup, beard-line ingrown care & soothing aloe pack.', bio: 'Friendly skincare pro delivering fresh, irritation-free cleanups at your doorstep.' },
    ],
  },
  {
    categoryId: 'mens-massage',
    categoryLabel: "Men's Massage",
    businessType: "Men's Therapy",
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.salonMen, DEMO_IMG.male1],
    serviceTemplates: [
      { title: 'Deep Tissue Back & Shoulder Relief (60m)', description: 'Targeted myofascial pressure for upper-back knots, desk stiffness, and neck strain.', priceOffset: 0, durationMins: 60 },
      { title: 'Sports & Gym Muscle Recovery (60m)', description: 'Assisted calf/hamstring stretching with warm camphor-sesame recovery oil.', priceOffset: 100, durationMins: 60 },
      { title: 'Stress-Relief Head, Neck & Foot Rub (45m)', description: 'Oil-rich Ayurvedic head champi combined with calf and plantar foot pressure.', priceOffset: -150, durationMins: 45 },
    ],
    reviewSnippets: [
      'Released weeks of work-from-home upper back and neck knots cleanly in one 60-minute session.',
      'Brought fresh disposable bed sheets and warm aromatic sesame oil. Completely professional.',
      'Great sports stretching for stiff legs after half-marathon training.',
      'Checked pressure comfort twice during the massage—very attentive and skilled therapist.',
    ],
    phoneBase: 9811201600,
    pros: [
      { name: 'Harshvardhan Yadav', gender: 'male', exp: 9, rating: 4.9, reviews: 146, price: 799, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.male1, skills: 'Deep tissue trigger release, sports recovery massage, neck tension & head champi.', bio: 'Certified men’s massage therapist trained in orthopedic muscle relief and acupressure.' },
      { name: 'Sumit Rawat', gender: 'male', exp: 7, rating: 4.7, reviews: 102, price: 749, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.5, photo: DEMO_IMG.male2, skills: 'Desk-posture shoulder release, warm herbal oil therapy & restorative leg massage.', bio: 'Punctual therapist bringing sanitized bed covers and cold-pressed botanical oils.' },
      { name: 'Balbir Singh', gender: 'male', exp: 11, rating: 4.8, reviews: 129, price: 849, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Today', dist: 3.3, photo: DEMO_IMG.male4, skills: 'Athletic stretching, deep lumbar relief, knee & calf recovery massage.', bio: '11-year sports massage specialist trusted by runners, lifters, and senior citizens.' },
      { name: 'Murugan S.', gender: 'male', exp: 8, rating: 4.6, reviews: 84, price: 799, langs: ['English', 'Hindi', 'Tamil'], avail: 'Tomorrow', dist: 4.1, photo: DEMO_IMG.male3, skills: 'Traditional Ayurvedic Abhyanga strokes, foot reflexology & migraine-ease head rub.', bio: 'Holistic massage practitioner focused on deep sleep improvement and circulation.' },
      { name: 'Abhishek Dubey', gender: 'male', exp: 5, rating: 4.4, reviews: 57, price: 699, langs: ['Hindi', 'English'], avail: 'Today', dist: 5.0, photo: DEMO_IMG.nailsTherapy, skills: 'Express 45-min back & neck relief, tired foot rub & warm almond oil massage.', bio: 'Polite, certified massage therapist delivering calm relaxation in the comfort of home.' },
    ],
  },
  {
    categoryId: 'mens-spa-therapy',
    categoryLabel: "Men's Spa and Therapy",
    businessType: "Men's Therapy",
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.salonMen, DEMO_IMG.male2],
    serviceTemplates: [
      { title: 'Portable Spa Bed Aroma Ritual (75m)', description: 'Cushioned massage table setup with warm eucalyptus oil, steam towel, and full body spa.', priceOffset: 0, durationMins: 75 },
      { title: 'Warm Stone & Back Detox Therapy (90m)', description: 'Heated basalt stones along spine muscles plus gentle back scrub and aromatherapy.', priceOffset: 250, durationMins: 90 },
      { title: 'Foot Reflexology & Leg Spa Therapy (60m)', description: 'Warm bath soak, sea-salt exfoliation, plantar reflex pressure, and calf relaxation.', priceOffset: -150, durationMins: 60 },
    ],
    reviewSnippets: [
      'Brought a foldable padded spa bed and clean towels—transformed my bedroom into a peaceful spa.',
      'Warm eucalyptus oil and hot stone spine therapy melted away weeks of travel fatigue.',
      'Foot reflexology pressure points were spot on and followed by a thorough sea-salt scrub.',
      'Super quiet, respectful demeanor and immaculate hygiene from setup to pack-up.',
    ],
    phoneBase: 9811201700,
    pros: [
      { name: 'Raghavendra Menon', gender: 'male', exp: 10, rating: 4.9, reviews: 134, price: 949, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 1.8, photo: DEMO_IMG.male3, skills: 'Portable spa bed sessions, hot basalt stone therapy, eucalyptus aroma & reflexology.', bio: 'Resort-trained wellness therapist bringing a cushioned spa bed and warm herbal oils.' },
      { name: 'Javed Siddiqui', gender: 'male', exp: 8, rating: 4.7, reviews: 92, price: 899, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 2.9, photo: DEMO_IMG.male1, skills: 'Lemongrass aromatherapy, back salt-scrub polish, steam towel wrap & deep sleep spa.', bio: 'Wellness specialist creating serene 5-star spa experiences with sealed disposable linens.' },
      { name: 'Rohitash Sharma', gender: 'male', exp: 9, rating: 4.6, reviews: 85, price: 949, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.7, photo: DEMO_IMG.male4, skills: 'Ayurvedic herbal potli compression, joint mobility therapy & stress-melt scalp spa.', bio: '9-year holistic spa therapist combining warm herbal potlis with slow acupressure.' },
      { name: 'Kunal Deshpande', gender: 'male', exp: 6, rating: 4.5, reviews: 66, price: 849, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 4.6, photo: DEMO_IMG.male2, skills: 'Swedish aroma relaxation, foot pressure-point reflexology & neck-tension spa ritual.', bio: 'Certified spa therapist known for soothing rhythmic pressure and fresh hygiene.' },
    ],
  },
  {
    categoryId: 'mens-manicure-pedicure',
    categoryLabel: 'Manicure and Pedicure for Men',
    businessType: 'Salon for Men',
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.salonMen, DEMO_IMG.male1],
    serviceTemplates: [
      { title: 'Men’s Grooming Manicure & Cuticle Care', description: 'Hygienic nail clipping, buffing, cuticle tidy, hand scrub, and moisturizer massage.', priceOffset: 0, durationMins: 40 },
      { title: 'Detan Sea-Salt Spa Pedicure', description: 'Warm foot soak, cracked-heel buffing, mineral scrub, nail trim & calf massage.', priceOffset: 100, durationMins: 55 },
      { title: 'Executive Mani + Pedi Hygiene Combo', description: 'Complete sterilized hand and foot grooming using single-use files and liners.', priceOffset: 250, durationMins: 75 },
    ],
    reviewSnippets: [
      'Used fresh single-use pedi-tub liners and sealed nail file kit. Cleanest foot care experience.',
      'Removed dry cracked skin from heels gently and finished with a super relaxing calf massage.',
      'My hands and nails look neat without shiny polish—great natural matte buffing finish.',
      'Zero mess on the living room carpet thanks to protective towels and tidy tools.',
    ],
    phoneBase: 9811201800,
    pros: [
      { name: 'Pawan Kashyap', gender: 'male', exp: 6, rating: 4.7, reviews: 78, price: 449, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.9, photo: DEMO_IMG.male2, skills: 'Sterilized nail clipping, natural matte buffing, heel callus smooth & calf massage.', bio: 'Men’s hand and foot grooming specialist using single-use liners and UV-cleaned clippers.' },
      { name: 'Suhail Mirza', gender: 'male', exp: 7, rating: 4.6, reviews: 69, price: 499, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 2.7, photo: DEMO_IMG.male1, skills: 'Peppermint spa foot soak, ingrown corner tidy, cuticles & hand de-tan scrub.', bio: '7-year salon hand & foot technician focused on clean executive nail maintenance.' },
      { name: 'Hemant Bhatt', gender: 'male', exp: 8, rating: 4.8, reviews: 95, price: 549, langs: ['Hindi', 'English', 'Gujarati'], avail: 'Tomorrow', dist: 3.8, photo: DEMO_IMG.male3, skills: 'Cracked-heel paraffin care, eucalyptus scrub & pressure-point foot relaxation.', bio: 'Trusted specialist for athletes and frequent travelers needing deep foot restoration.' },
      { name: 'Chirag Parekh', gender: 'male', exp: 5, rating: 4.4, reviews: 51, price: 429, langs: ['Hindi', 'English'], avail: 'Today', dist: 5.1, photo: DEMO_IMG.male4, skills: 'Express nail neatening, tea-tree foot hygiene soak & moisturizing hand wrap.', bio: 'Neat, punctual grooming pro delivering clean mani-pedi hygiene kits at home.' },
    ],
  },

  // =========================================================================
  // SECTION 3: WOMEN'S SERVICES (8 categories — STRICTLY FEMALE professionals)
  // =========================================================================
  {
    categoryId: 'womens-salon',
    categoryLabel: "Women's Salon",
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.salonWomen, DEMO_IMG.nailsTherapy, DEMO_IMG.female3],
    serviceTemplates: [
      { title: 'Complete Home Salon Grooming Combo', description: 'Rica full-arms/legs wax, eyebrow threading, and express botanical face cleanup.', priceOffset: 150, durationMins: 85 },
      { title: 'Haircut, Wash & Silky Blow-Dry', description: 'Custom layered or U-cut trim, nourishing conditioner finish, and salon blowout.', priceOffset: 0, durationMins: 55 },
      { title: 'Festival Ready Salon Refresh', description: 'Vitamin-C glow cleanup, upper-lip/brow threading, and glossy hair styling.', priceOffset: 250, durationMins: 90 },
    ],
    reviewSnippets: [
      'Priya opened sealed single-use wax cartridges and clean sheets right in front of me. Total boutique comfort.',
      'Gentle hands during threading and smooth Rica waxing with zero stickiness left behind.',
      'Layered haircut and blow-dry stayed bouncy for days. Very clean wrap-up before leaving.',
      'Warm, respectful, and attentive to sensitive skin preferences throughout the visit.',
    ],
    phoneBase: 9811201900,
    pros: [
      { uid: 'pro-priya-salon', name: 'Priya Deshmukh', gender: 'female', exp: 8, rating: 4.9, reviews: 164, price: 549, langs: ['English', 'Hindi', 'Marathi'], avail: 'Today', dist: 1.2, photo: DEMO_IMG.female3, skills: 'Rica roll-on waxing, eyebrow threading, hydra glow facials, haircuts & blow-dry.', bio: '8-year senior home beauty specialist delivering luxury salon comfort with sealed hygiene kits.' },
      { name: 'Anjali Verma', gender: 'female', exp: 9, rating: 4.8, reviews: 156, price: 599, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.0, photo: DEMO_IMG.salonWomen, skills: 'Bridal & party prep combos, keratin hair spa, botanical facials & precision haircuts.', bio: 'Former luxury salon stylist trusted for gentle skincare, hair styling, and clean home setups.' },
      { name: 'Divya Krishnan', gender: 'female', exp: 7, rating: 4.7, reviews: 112, price: 549, langs: ['English', 'Hindi', 'Tamil'], avail: 'Today', dist: 2.9, photo: DEMO_IMG.female1, skills: 'Aloe sensitive waxing, root touch-up, O3+ cleanup & relaxing head spa.', bio: 'Certified beauty therapist carrying sanitized combs, disposable towels, and sealed single-use packs.' },
      { name: 'Mehak Kapoor', gender: 'female', exp: 6, rating: 4.6, reviews: 89, price: 499, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Tomorrow', dist: 3.8, photo: DEMO_IMG.female2, skills: 'Trendy curtain bangs, chocolate waxing, organic face cleanup & festive blowouts.', bio: 'Warm, punctual beauty pro delivering quick salon refreshes right in your living room.' },
      { name: 'Sonali Chatterjee', gender: 'female', exp: 10, rating: 4.5, reviews: 121, price: 599, langs: ['Hindi', 'English', 'Bengali'], avail: 'Today', dist: 4.7, photo: DEMO_IMG.female3, skills: 'Full-body salon packages, herbal bleach alternative, threading & hair smoothening.', bio: '10-year senior beautician known for zero-rush care and spotless post-service cleanup.' },
    ],
  },
  {
    categoryId: 'hair-care-styling',
    categoryLabel: 'Hair Care and Styling',
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.salonWomen, DEMO_IMG.female1, DEMO_IMG.female2],
    serviceTemplates: [
      { title: 'Keratin Nourishing Hair Spa', description: 'Deep protein hair mask, ultrasonic steam infusion, scalp acupressure & blow-dry.', priceOffset: 100, durationMins: 65 },
      { title: 'Layered Haircut & Bouncy Blowout', description: 'Consultation-based cut (layers, feather, lob, or blunt) with frizz-control serum.', priceOffset: 0, durationMins: 50 },
      { title: 'Party Soft-Waves / Bridal Bun Styling', description: 'Heat-protected beach waves, textured braid, or traditional floral bun pinning.', priceOffset: 200, durationMins: 60 },
    ],
    reviewSnippets: [
      'My dry ends felt silky and manageable right after the steam hair spa and serum finish.',
      'Got a feather-layer cut at home that framed my face better than my regular salon.',
      'Secured my saree bun with bobby pins and fresh gajra so it stayed comfortable all evening.',
      'Always uses heat-protectant spray before curling irons. Very thoughtful stylist.',
    ],
    phoneBase: 9811202000,
    pros: [
      { name: 'Nandini Iyer', gender: 'female', exp: 8, rating: 4.9, reviews: 138, price: 499, langs: ['English', 'Hindi', 'Tamil'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.female1, skills: 'Keratin hair spa, layered haircuts, bouncy blow-dry & frizz-control serums.', bio: 'Hair care & styling artist specializing in healthy-cut shaping and deep moisture spas.' },
      { name: 'Tanvi Kulkarni', gender: 'female', exp: 7, rating: 4.7, reviews: 96, price: 549, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 2.3, photo: DEMO_IMG.female2, skills: 'L’Oreal root touch-up, ammonia-free balayage gloss, soft waves & party updos.', bio: 'Color and styling specialist bringing salon steamer caps and heat-protectant tools home.' },
      { name: 'Ayesha Siddiqui', gender: 'female', exp: 9, rating: 4.8, reviews: 124, price: 599, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 3.1, photo: DEMO_IMG.female3, skills: 'Dandruff detox scalp therapy, Moroccan oil spa, vintage waves & braided buns.', bio: '9-year senior hairstylist trusted for weddings, glossy blowouts, and scalp wellness.' },
      { name: 'Pallavi Joshi', gender: 'female', exp: 6, rating: 4.5, reviews: 74, price: 449, langs: ['Hindi', 'English'], avail: 'Today', dist: 4.0, photo: DEMO_IMG.salonWomen, skills: 'U-cut & straight trim, split-end dusting, hot-oil head massage & silk press.', bio: 'Gentle, attentive stylist preserving hair length while restoring natural shine and bounce.' },
      { name: 'Simran Kaur', gender: 'female', exp: 5, rating: 4.4, reviews: 61, price: 499, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Today', dist: 5.2, photo: DEMO_IMG.female1, skills: 'Messy textured buns, curling tong styling, hair spa & kid/teen haircuts.', bio: 'Creative party hairstylist known for fast, long-lasting curls and tidy hairpins.' },
    ],
  },
  {
    categoryId: 'skin-care-facial',
    categoryLabel: 'Skin Care and Facial',
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.female3, DEMO_IMG.salonWomen, DEMO_IMG.nailsTherapy],
    serviceTemplates: [
      { title: 'Hydra Glass-Skin Glow Facial', description: '7-step botanical serum facial with gentle exfoliation, LED hydration, and face sculpt.', priceOffset: 150, durationMins: 70 },
      { title: 'O3+ Vitamin-C Brightening Cleanup', description: 'Pore detox, gentle blackhead lift, ultrasonic scrubber, and radiance peel-off mask.', priceOffset: 0, durationMins: 50 },
      { title: 'Sensitive Skin Soothing Rose Ritual', description: 'Fragrance-free oat & chamomile calming facial with cryo jade roller massage.', priceOffset: 100, durationMins: 60 },
    ],
    reviewSnippets: [
      'My skin had an instant dewy glow without any post-facial redness or harsh scrubbing.',
      'All single-dose facial pouches were unsealed right on the tray—amazing cleanliness.',
      'The facial lymphatic sculpting massage eased jaw tension and reduced morning puffiness.',
      'Assessed my dry T-zone first and customized the serum mask carefully.',
    ],
    phoneBase: 9811202100,
    pros: [
      { name: 'Shraddha Nair', gender: 'female', exp: 9, rating: 4.9, reviews: 149, price: 699, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 1.4, photo: DEMO_IMG.female2, skills: 'Hydra glow facials, ultrasonic pore detox, Gua Sha sculpting & LED hydration.', bio: 'Clinical esthetician with 9 years of experience in barrier-safe glow facials at home.' },
      { name: 'Bhavna Patel', gender: 'female', exp: 8, rating: 4.8, reviews: 118, price: 749, langs: ['Hindi', 'English', 'Gujarati'], avail: 'Today', dist: 2.5, photo: DEMO_IMG.female1, skills: 'O3+ Bridal glow facial, uneven-tone de-tan, neck care & firming collagen masks.', bio: 'Senior skincare therapist opening single-use mono-dose facial kits at every visit.' },
      { name: 'Nidhi Agarwal', gender: 'female', exp: 6, rating: 4.6, reviews: 83, price: 649, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.4, photo: DEMO_IMG.female3, skills: 'Acne-safe salicylic cleanups, cryo roller therapy & hyaluronic calming peels.', bio: 'Specializes in sensitive and blemish-prone skin care with zero harsh steam.' },
      { name: 'Sana Qureshi', gender: 'female', exp: 7, rating: 4.5, reviews: 72, price: 699, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 4.3, photo: DEMO_IMG.salonWomen, skills: '24K gold radiance facial, eye-contour de-puffing & organic fruit enzyme polish.', bio: 'Trusted pre-occasion facial specialist delivering luminous, camera-ready skin.' },
    ],
  },
  {
    categoryId: 'nails-manicure-pedicure',
    categoryLabel: 'Nails (Manicure and Pedicure)',
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.salonWomen, DEMO_IMG.female2],
    serviceTemplates: [
      { title: 'UV Gel Polish Manicure', description: 'Cuticle grooming, shaping, base coat, 2 UV-cured glossy coats, and hand lotion.', priceOffset: 0, durationMins: 50 },
      { title: 'Rosewater Foot Spa Pedicure', description: 'Warm petal soak, pumice heel scrub, nail shaping, calf massage & polish.', priceOffset: 100, durationMins: 60 },
      { title: 'Soft-Gel Extensions & French Art', description: 'Natural-look soft gel tips, custom length shaping, chrome/French tip art.', priceOffset: 450, durationMins: 90 },
    ],
    reviewSnippets: [
      'My UV gel manicure stayed chip-free for more than three weeks—and over 60 shades to choose from!',
      'Used disposable pedi-tub liners and fresh buffer files. Very hygienic foot spa experience.',
      'Delicate French tip nail art looked effortless and super clean around the cuticles.',
      'The warm rosewater soak and lower-leg massage felt truly indulgent at home.',
    ],
    phoneBase: 9811202200,
    pros: [
      { name: 'Rhea Dsouza', gender: 'female', exp: 6, rating: 4.9, reviews: 132, price: 499, langs: ['English', 'Hindi', 'Konkani'], avail: 'Today', dist: 1.6, photo: DEMO_IMG.nailsTherapy, skills: 'UV gel manicure, French extensions, chrome nail art & rosewater spa pedicure.', bio: 'Boutique nail artist carrying 60+ cruelty-free gel shades and sealed cuticle kits.' },
      { name: 'Kritika Sen', gender: 'female', exp: 7, rating: 4.8, reviews: 115, price: 549, langs: ['Hindi', 'English', 'Bengali'], avail: 'Today', dist: 2.2, photo: DEMO_IMG.female1, skills: 'Soft-gel nail extensions, bridal floral art, paraffin wax hand & foot therapy.', bio: '7-year certified nail technician known for gentle cuticle work and chip-proof gel seals.' },
      { name: 'Payal Bansal', gender: 'female', exp: 5, rating: 4.6, reviews: 79, price: 449, langs: ['Hindi', 'English'], avail: 'Tomorrow', dist: 3.3, photo: DEMO_IMG.female2, skills: 'Classic OPI manicure, cracked-heel spa pedicure, safe gel removal & nail strengthener.', bio: 'Hygienic home mani-pedi specialist prioritizing natural nail health and clean shaping.' },
      { name: 'Tanya Gokhale', gender: 'female', exp: 8, rating: 4.7, reviews: 98, price: 529, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 4.5, photo: DEMO_IMG.female3, skills: 'BIAB builder overlays, ombre pastel nail art & aromatic chamomile foot pedicure.', bio: 'Studio-trained nail stylist bringing LED lamps and single-use spa liners to your doorstep.' },
    ],
  },
  {
    categoryId: 'waxing-threading',
    categoryLabel: 'Waxing and Threading',
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.salonWomen, DEMO_IMG.female1, DEMO_IMG.nailsTherapy],
    serviceTemplates: [
      { title: 'Rica Roll-On Full Arms & Legs + UA', description: 'Low-pain single-use Rica cartridge waxing with cooling azulene post-wax oil.', priceOffset: 100, durationMins: 55 },
      { title: 'Chocolate Honey Wax & Eyebrow Threading', description: 'Gentle full arms/legs chocolate wax plus clean eyebrow & upper-lip threading.', priceOffset: 0, durationMins: 45 },
      { title: 'Full Face & Precision Brow Shaping', description: 'Organic anti-bacterial cotton thread shaping for brows, upper lip, chin & sidelocks.', priceOffset: -150, durationMins: 25 },
    ],
    reviewSnippets: [
      'Roll-on Rica cartridge was sealed and warmed to a comfortable temperature—super quick and minimal pain.',
      'Shaped both eyebrows evenly without over-thinning and applied cooling aloe gel afterward.',
      'Placed disposable non-woven sheets on the bed so everything stayed spotless.',
      'Zero skin redness even on sensitive underarms thanks to the soothing post-wax azulene lotion.',
    ],
    phoneBase: 9811202300,
    pros: [
      { name: 'Ritu Sharma', gender: 'female', exp: 8, rating: 4.8, reviews: 141, price: 399, langs: ['Hindi', 'English'], avail: 'Today', dist: 1.5, photo: DEMO_IMG.female1, skills: 'Rica Italian roll-on wax, painless peel-off wax & natural arch eyebrow threading.', bio: '8-year hygiene-first waxing specialist using single-use cartridges and wooden spatulas.' },
      { name: 'Komal Yadav', gender: 'female', exp: 6, rating: 4.7, reviews: 98, price: 349, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.4, photo: DEMO_IMG.female2, skills: 'White chocolate sensitive wax, full face threading & soothing rose cooling gel.', bio: 'Gentle, speedy waxing artist trusted for comfortable zero-drip roll-on sessions.' },
      { name: 'Rashmi Tiwari', gender: 'female', exp: 9, rating: 4.9, reviews: 152, price: 429, langs: ['Hindi', 'English'], avail: 'Today', dist: 3.1, photo: DEMO_IMG.female3, skills: 'Aloe vera Rica wax, Brazilian peel-off wax, brow symmetry & tan removal cleanup.', bio: 'Senior salon technician known for painless grip technique and sterile single-use kits.' },
      { name: 'Farheen Begum', gender: 'female', exp: 7, rating: 4.6, reviews: 87, price: 399, langs: ['Hindi', 'English', 'Urdu'], avail: 'Tomorrow', dist: 3.9, photo: DEMO_IMG.salonWomen, skills: 'Strawberry creamy wax, full-body smooth wax & antibacterial powder prep.', bio: 'Punctual beauty specialist caring carefully for dry and sensitive skin types.' },
      { name: 'Supriya Kale', gender: 'female', exp: 5, rating: 4.4, reviews: 62, price: 349, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 5.0, photo: DEMO_IMG.female1, skills: 'Express arms & legs waxing, tidy eyebrow shaping & post-wax azulene soothing.', bio: 'Warm, neat beauty pro offering quick evening and weekend home appointments.' },
    ],
  },
  {
    categoryId: 'makeup-bridal-makeup',
    categoryLabel: 'Makeup and Bridal Makeup',
    businessType: 'Salon for Women',
    gallery: [DEMO_IMG.female3, DEMO_IMG.salonWomen, DEMO_IMG.female2],
    serviceTemplates: [
      { title: 'HD Party & Reception Glam', description: 'Skin-matched HD foundation, soft smokey or shimmer eyes, lashes & sleek hairdo.', priceOffset: 0, durationMins: 90 },
      { title: 'Signature Bridal Airbrush Makeup', description: 'Sweat-proof airbrush finish, bridal eye glam, hair styling, floral pin & dupatta drape.', priceOffset: 3500, durationMins: 165 },
      { title: 'Saree Draping & Express Hair Styling', description: 'Crisp box-pleated saree or lehenga dupatta pinning with soft party curls or bun.', priceOffset: -1200, durationMins: 45 },
    ],
    reviewSnippets: [
      'Natural, skin-like HD finish that stayed fresh without creasing through 10 hours of wedding functions.',
      'Matched my warm undertone seamlessly and made the saree pleats stay effortlessly neat all night.',
      'Cleaned every brush and brought genuine MAC, Huda, and NARS products in her vanity.',
      'Calm, reassuring presence during our morning wedding rush—finished ahead of time!',
    ],
    phoneBase: 9811202400,
    pros: [
      { name: 'Aishwarya Rao', gender: 'female', exp: 9, rating: 4.9, reviews: 148, price: 2499, langs: ['English', 'Hindi', 'Kannada'], avail: 'Today', dist: 1.7, photo: DEMO_IMG.female3, skills: 'HD Bridal makeup, airbrush skin-finish, traditional & reception styling, saree draping.', bio: 'Celebrity-academy trained bridal artist specializing in luminous, non-cakey Indian skin tones.' },
      { name: 'Ishita Oberoi', gender: 'female', exp: 7, rating: 4.8, reviews: 112, price: 2299, langs: ['Hindi', 'English', 'Punjabi'], avail: 'Today', dist: 2.6, photo: DEMO_IMG.female2, skills: 'Dewy sangeet glam, halo eye makeup, engagement hairdo & faux lash customizing.', bio: 'Modern party & bridesmaid MUA known for lightweight waterproof finishes and soft glam.' },
      { name: 'Zoya Merchant', gender: 'female', exp: 8, rating: 4.7, reviews: 94, price: 2599, langs: ['English', 'Hindi', 'Urdu'], avail: 'Tomorrow', dist: 3.4, photo: DEMO_IMG.female1, skills: 'Matte editorial party glam, double-dupatta lehenga pinning & pre-bridal skin prep.', bio: '8-year bridal and editorial makeup artist using sanitized mink lashes and luxury palettes.' },
      { name: 'Deepika Chauhan', gender: 'female', exp: 6, rating: 4.6, reviews: 78, price: 1999, langs: ['Hindi', 'English'], avail: 'Today', dist: 4.2, photo: DEMO_IMG.salonWomen, skills: 'Family wedding group glam, festive saree draping, floral bun & natural contour.', bio: 'Warm, timely makeup artist trusted by wedding families for graceful everyday-to-glam looks.' },
      { name: 'Radhika Menon', gender: 'female', exp: 10, rating: 4.5, reviews: 109, price: 2499, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 5.4, photo: DEMO_IMG.female3, skills: 'Muhurtham South-Indian bridal glam, temple hair jewelry setting & waterproof airbrush.', bio: '10-year traditional and contemporary bridal makeup specialist delivering photo-proof elegance.' },
    ],
  },
  {
    categoryId: 'womens-massage',
    categoryLabel: "Women's Massage",
    businessType: "Women's Therapy",
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.female2, DEMO_IMG.salonWomen],
    serviceTemplates: [
      { title: 'Swedish Aroma Full-Body Massage (60m)', description: 'Warm sweet-almond & lavender oil massage easing neck, shoulder, and lower-back ache.', priceOffset: 0, durationMins: 60 },
      { title: 'Postnatal Comfort & Recovery Massage (60m)', description: 'Gentle nurturing oil strokes for new mothers focusing on hips, back, and leg tiredness.', priceOffset: 100, durationMins: 60 },
      { title: 'Stress-Melt Neck, Head & Foot Massage (45m)', description: 'Focused upper-trap release, warm oil scalp rub, and tired sole acupressure.', priceOffset: -200, durationMins: 45 },
    ],
    reviewSnippets: [
      'Warm lavender oil and rhythmic long strokes gave me the best night’s sleep in months.',
      'Brought clean disposable sheets, checked room temperature, and maintained complete privacy.',
      'Gentle yet effective pressure on frozen shoulder muscles after long laptop hours.',
      'Booked postnatal recovery sessions for my sister—so caring, experienced, and punctual.',
    ],
    phoneBase: 9811202500,
    pros: [
      { name: 'Lakshmi Menon', gender: 'female', exp: 9, rating: 4.9, reviews: 162, price: 899, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 1.3, photo: DEMO_IMG.female2, skills: 'Swedish aroma massage, postnatal mother recovery, neck tension & warm sesame Abhyanga.', bio: '9-year certified women’s wellness therapist bringing clean linens and cold-pressed oils.' },
      { name: 'Geeta Bisht', gender: 'female', exp: 8, rating: 4.8, reviews: 118, price: 849, langs: ['Hindi', 'English'], avail: 'Today', dist: 2.1, photo: DEMO_IMG.female1, skills: 'Deep shoulder & upper-back release, foot reflexology & migraine-calming head rub.', bio: 'Trained Ayurvedic and Swedish massage therapist delivering calm restorative home visits.' },
      { name: 'Madhuri Sawant', gender: 'female', exp: 10, rating: 4.7, reviews: 106, price: 899, langs: ['Hindi', 'English', 'Marathi'], avail: 'Tomorrow', dist: 3.3, photo: DEMO_IMG.female3, skills: 'Lymphatic drainage massage, prenatal safe leg relief & warm almond full-body care.', bio: 'Compassionate wellness specialist trusted by new moms and busy working women.' },
      { name: 'Shabnam Khan', gender: 'female', exp: 6, rating: 4.5, reviews: 73, price: 799, langs: ['Hindi', 'English', 'Urdu'], avail: 'Today', dist: 4.4, photo: DEMO_IMG.nailsTherapy, skills: 'Relaxing aromatherapy strokes, tired-foot circulation massage & evening sleep therapy.', bio: 'Polite, certified massage pro ensuring sanitized towels and peaceful relaxation at home.' },
    ],
  },
  {
    categoryId: 'womens-spa-therapy',
    categoryLabel: "Women's Spa and Therapy",
    businessType: "Women's Therapy",
    gallery: [DEMO_IMG.nailsTherapy, DEMO_IMG.salonWomen, DEMO_IMG.female2],
    serviceTemplates: [
      { title: 'Hot Basalt Stone & Potli Spa (90m)', description: 'Portable spa bed ritual with heated basalt stones and warm herbal potli compression.', priceOffset: 200, durationMins: 90 },
      { title: 'Botanical Body Polish & Hydration Wrap (75m)', description: 'Walnut-shea gentle body exfoliation, warm towel wrap, and aromatic oil massage.', priceOffset: 0, durationMins: 75 },
      { title: 'Rose & Jasmine Aromatherapy Spa (60m)', description: 'Calming spa bed session using pure essential oils and gentle acupressure points.', priceOffset: -150, durationMins: 60 },
    ],
    reviewSnippets: [
      'Brought a full foldable spa table, calming diffuser scent, and warm herbal potlis—5-star resort vibe at home.',
      'The heated stone therapy along the spine and shoulders dissolved months of tension.',
      'Walnut body polish left skin velvety soft with zero grit left behind thanks to warm towel wraps.',
      'Unrushed 90-minute session with fresh sealed spa towels and immaculate setup.',
    ],
    phoneBase: 9811202600,
    pros: [
      { name: 'Vasudha Pillai', gender: 'female', exp: 10, rating: 4.9, reviews: 151, price: 1099, langs: ['English', 'Hindi', 'Malayalam'], avail: 'Today', dist: 1.4, photo: DEMO_IMG.female3, skills: 'Hot basalt stone spa, herbal potli therapy, cushioned spa bed & Ayurvedic wraps.', bio: 'Luxury spa veteran delivering tranquil resort therapies in the safety and comfort of home.' },
      { name: 'Preeti Sengupta', gender: 'female', exp: 8, rating: 4.8, reviews: 114, price: 999, langs: ['Hindi', 'English', 'Bengali'], avail: 'Today', dist: 2.5, photo: DEMO_IMG.female1, skills: 'Coffee & shea body polishing, rose aromatherapy, lymphatic face & body spa.', bio: 'Certified holistic spa therapist using pure essential oils and disposable table covers.' },
      { name: 'Kavya Reddy', gender: 'female', exp: 7, rating: 4.6, reviews: 88, price: 999, langs: ['English', 'Hindi', 'Telugu'], avail: 'Tomorrow', dist: 3.6, photo: DEMO_IMG.female2, skills: 'Warm candle oil spa, foot reflexology ritual, bridal relaxation wrap & head spa.', bio: 'Detail-focused spa therapist creating peaceful pre-wedding and weekend wellness rituals.' },
      { name: 'Snehal Patil', gender: 'female', exp: 6, rating: 4.5, reviews: 69, price: 949, langs: ['Hindi', 'English', 'Marathi'], avail: 'Today', dist: 4.8, photo: DEMO_IMG.nailsTherapy, skills: 'Jasmine stress-relief spa, back detox scrub & warm towel muscle soothing.', bio: 'Calm, caring spa practitioner ensuring spotless hygiene and deeply relaxing therapies.' },
    ],
  },
];

function buildCustomServices(
  uid: string,
  categoryId: string,
  basePrice: number,
  gallery: [string, string, string],
  templates: [DemoServiceTemplate, DemoServiceTemplate, DemoServiceTemplate]
): ProviderCustomService[] {
  const now = '2026-01-05T08:00:00.000Z';
  return templates.map((tpl, idx) => ({
    id: `csvc-${uid}-${idx + 1}`,
    categoryId,
    title: tpl.title,
    description: tpl.description,
    price: Math.max(99, basePrice + tpl.priceOffset),
    durationMins: tpl.durationMins,
    imageUrl: gallery[idx % gallery.length],
    active: true,
    approvalStatus: 'approved',
    createdAt: now,
    updatedAt: now,
  }));
}

export const DEMO_PROVIDERS_SEED: ProviderPublic[] = CATEGORY_SPECS.flatMap((spec) =>
  spec.pros.map((pro, idx) => {
    const uid = pro.uid || `pro-demo-${spec.categoryId}-${idx + 1}`;
    const ratingAvg = Number(Math.min(4.9, Math.max(4.2, pro.rating)).toFixed(1));
    const fiveStar = Math.max(1, Math.round(pro.reviews * (ratingAvg >= 4.7 ? 0.8 : 0.65)));
    const fourStar = Math.max(1, Math.round(pro.reviews * 0.25));
    const threeStar = Math.max(0, pro.reviews - fiveStar - fourStar);
    return {
      uid,
      fullName: pro.name,
      gender: pro.gender,
      isDemo: true,
      businessType: spec.businessType,
      photoUrl: pro.photo,
      categories: [spec.categoryId],
      skills: pro.skills,
      bio: pro.bio,
      languages: pro.langs,
      availability: pro.avail,
      distanceKm: pro.dist,
      workGallery: [...spec.gallery],
      ratingBreakdown: { 5: fiveStar, 4: fourStar, 3: threeStar, 2: 0, 1: 0 },
      experienceYears: pro.exp,
      pricePerVisit: pro.price,
      cities: ALL_DEMO_CITIES,
      areas: [
        DEMO_AREAS_POOL[idx % DEMO_AREAS_POOL.length],
        DEMO_AREAS_POOL[(idx + 2) % DEMO_AREAS_POOL.length],
        DEMO_AREAS_POOL[(idx + 5) % DEMO_AREAS_POOL.length],
      ],
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      workingHours: '08:00 AM - 08:30 PM',
      holidays: [],
      customServices: buildCustomServices(uid, spec.categoryId, pro.price, spec.gallery, spec.serviceTemplates),
      whatsappPhone: String(spec.phoneBase + idx),
      ratingAvg,
      reviewCount: pro.reviews,
      status: 'approved',
      createdAt: '2026-01-05T08:00:00.000Z',
      updatedAt: '2026-01-05T08:00:00.000Z',
    } satisfies ProviderPublic;
  })
);

export const DEMO_REVIEWS_SEED: Review[] = CATEGORY_SPECS.flatMap((spec) =>
  spec.pros.flatMap((pro, proIdx) => {
    const providerId = pro.uid || `pro-demo-${spec.categoryId}-${proIdx + 1}`;
    const reviewCountForPro = proIdx % 2 === 0 ? 4 : 3;
    return Array.from({ length: reviewCountForPro }).map((_, revIdx) => {
      const reviewer = REVIEWER_NAMES[(proIdx * 3 + revIdx + spec.categoryId.length) % REVIEWER_NAMES.length];
      const area = DEMO_AREAS_POOL[(proIdx + revIdx) % DEMO_AREAS_POOL.length];
      const day = String(10 + ((proIdx * 4 + revIdx * 3) % 18)).padStart(2, '0');
      const month = revIdx === 0 ? '12' : '11';
      return {
        id: `rev-demo-${providerId}-${revIdx + 1}`,
        bookingId: `seed-bk-${providerId}-${revIdx + 1}`,
        providerId,
        customerId: `cust-demo-${((proIdx + revIdx) % 5) + 1}`,
        customerName: `${reviewer} · ${area}`,
        rating: revIdx === 2 && pro.rating < 4.7 ? 4 : 5,
        comment: spec.reviewSnippets[(proIdx + revIdx) % spec.reviewSnippets.length],
        isDemo: true,
        createdAt: `2026-${month}-${day}T10:30:00.000Z`,
      } satisfies Review;
    });
  })
);
